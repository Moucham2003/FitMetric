const { createHash } = require('node:crypto');
const Joi = require('joi');

const measurements = Joi.object({
  cm: Joi.number().min(90).max(250).required(),
  kg: Joi.number().min(20).max(350).required()
}).required();

function scope(req, res, next) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(req.get('authorization') || '');
  if (!match) return res.status(401).json({ error: 'Browser history key required.' });
  req.owner = createHash('sha256').update(match[1]).digest('hex');
  next();
}

function validate(req, res, next) {
  if (!req.is('application/json')) return res.status(415).json({ error: 'Send JSON.' });
  const { error, value } = measurements.validate(req.body, { convert: false });
  if (error) return res.status(400).json({ error: 'Supply only numeric cm (90–250) and kg (20–350).' });
  req.measurements = value;
  next();
}

function errors(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' });
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Invalid request.' });
  console.error('FitMetric request failed:', err.name);
  res.status(503).json({ error: 'History unavailable. Please retry.' });
}

module.exports = { scope, validate, errors };
