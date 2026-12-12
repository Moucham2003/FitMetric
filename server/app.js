const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const routes = require('./routes/readings');
const { errors, scope } = require('./middleware/api');

const app = express();
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace('<!-- server-mode -->', '<meta name="fitmetric-api" content="/api/readings"><script defer src="account.js"></script>');

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
  next();
});
app.get(['/', '/index.html'], (req, res) => res.type('html').send(html));
for (const file of ['script.js', 'account.js', 'analytics.js', 'style.css']) {
  app.get('/'+file, (req, res) => res.sendFile(path.join(root, file)));
}
app.use('/api/readings', scope, routes);
app.use('/api/account', require('./routes/account'));
app.use((req, res) => res.status(404).json({ error: 'Not found.' }));
app.use(errors);
module.exports = app;
