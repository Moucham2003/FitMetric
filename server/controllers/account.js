const { randomBytes, timingSafeEqual, createHash, scrypt } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const { Account, Session } = require('../models/account');

const lifetime = 7 * 24 * 3600 * 1000;
const cookieName = 'fitmetric_session';
const cookieOptions = req => ({
  httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/api/account'
});
const hash = value => createHash('sha256').update(value).digest('hex');
const passwordKey = (password, salt) => derive(password, salt, 64,
  { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });

function profile({ id, name, email, units, goal }) {
  return { id, name, email, units, goal: goal || null };
}

async function revoke(req) {
  const token = req.cookies[cookieName];
  if (typeof token === 'string') await Session.deleteOne({ _id: hash(token) });
}

async function signIn(req, res, user, status) {
  await revoke(req);
  const token = randomBytes(32).toString('hex');
  await Session.create({ _id: hash(token), user: user._id, expiresAt: Date.now() + lifetime });
  res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: lifetime });
  res.status(status).json(profile(user));
}

exports.register = async (req, res) => {
  const { name, email, password } = req.body;
  const salt = randomBytes(16).toString('hex');
  const passwordHash = (await passwordKey(password, salt)).toString('hex');
  try {
    const user = await Account.create({ name, email, salt, passwordHash });
    await signIn(req, res, user, 201);
  } catch (error) {
    if (error.code !== 11000) throw error;
    res.status(409).json({error:'Unable to register this email. Try signing in.'});
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  const user = await Account.findOne({ email }).select('+salt +passwordHash');
  const key = await passwordKey(password, user?.salt || '0'.repeat(32));
  if (!user || !timingSafeEqual(key, Buffer.from(user.passwordHash, 'hex'))) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  await signIn(req, res, user, 200);
};

exports.logout = async (req, res) => {
  await revoke(req);
  res.clearCookie(cookieName, cookieOptions(req));
  res.status(204).end();
};

exports.identify = async (req, res, next) => {
  const token = req.cookies[cookieName];
  if (typeof token === 'string') {
    const session = await Session.findOne({ _id: hash(token), expiresAt: { $gt: new Date() } });
    if (session) req.account = await Account.findById(session.user);
  }
  next();
};

exports.current = (req, res) => res.json(req.account ? profile(req.account) : null);

exports.requireAccount = (req, res, next) => {
  // A stale tab must never submit measurements for the next person to sign in.
  if (!req.account || req.get('X-FitMetric-Account') !== req.account.id) {
    return res.status(401).json({ error: 'Session changed. Reload and sign in again.' });
  }
  req.owner = 'account:' + req.account.id;
  next();
};

exports.update = async (req, res) => {
  const user = await Account.findByIdAndUpdate(req.account._id, { $set: req.body },
    { runValidators: true, returnDocument: 'after' });
  res.json(profile(user));
};
