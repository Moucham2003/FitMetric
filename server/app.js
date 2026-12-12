const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const routes = require('./routes/readings');
const { errors, scope } = require('./middleware/api');

const app = express();
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace('<!-- server-mode -->', '<meta name="fitmetric-api" content="/api/readings"><script defer src="account.js"></script>');

const production = process.env.NODE_ENV === 'production';
app.disable('x-powered-by');
if (production) app.set('trust proxy', 1); // Single ingress proxy on Render
app.get('/healthz', (req,res) => {
  const ready = require('mongoose').connection.readyState === 1;
  res.set('Cache-Control','no-store').status(ready ? 200 : 503).json({ready});
});
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (production) {
    if (!req.secure) return res.status(400).json({ error: 'HTTPS required.' });
    res.set('Strict-Transport-Security', 'max-age=31536000');
  }
  res.set('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
  next();
});
app.get(['/', '/index.html'], (req, res) => res.type('html').send(html));
for (const file of ['script.js', 'account.js', 'analytics.js', 'style.css']) {
  app.get('/'+file, (req, res) => res.sendFile(path.join(root, file)));
}
if (production) {
  const { rateLimit } = require('express-rate-limit');
  app.use('/api', rateLimit({ windowMs: 60000, limit: 120,
    message: { error: 'Please wait a minute before trying again.' } }));
}
app.use('/api/readings', scope, routes);
app.use('/api/account', require('./routes/account'));
app.use((req, res) => res.status(404).json({ error: 'Not found.' }));
app.use(errors);
module.exports = app;
