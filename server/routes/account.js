const express = require('express');
const Joi = require('joi');
const { rateLimit } = require('express-rate-limit');
const account = require('../controllers/account');
const readings = require('./readings');

const router = express.Router();
const limit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, skipSuccessfulRequests: true,
  message: { error: 'Too many attempts. Please try again in 15 minutes.' }
});
const credentials = {
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).max(254).required(),
  password: Joi.string().min(12).max(128).pattern(/\S/).required()
};
const name = Joi.string().trim().min(1).max(50);
const kg = Joi.number().strict().min(20).max(350).required();
const changes = {
  name, units: Joi.string().valid('metric', 'imperial'),
  goal: Joi.object({ start: kg, target: kg.invalid(Joi.ref('start')) }).allow(null)
};

function validate(fields) {
  const schema = Joi.object(fields).min(1).required();
  return (req, res, next) => {
    const { value, error } = schema.validate(req.body);
    if (error) return res.status(400).json({ error: 'Check your account details and try again.' });
    req.body = value;
    next();
  };
}

router.use((req,res,next) => {
  if (req.get('X-FitMetric') !== 'dashboard' || req.get('Sec-Fetch-Site') === 'cross-site' ||
      (req.get('Origin') && req.get('Origin') !== req.protocol + '://' + req.get('host'))) {
    return res.status(403).json({ error: 'Use the FitMetric dashboard.' });
  }
  next();
});
router.use(require('cookie-parser')(), express.json({limit:'4kb'}));
router.post('/register', limit, validate({ ...credentials, name: name.required() }), account.register);
router.post('/login', limit, validate(credentials), account.login);
router.use(account.identify);
router.get('/', account.current);
router.use(account.requireAccount);
router.post('/logout', account.logout);
router.patch('/', validate(changes), account.update);
router.use('/readings', readings);
module.exports = router;
