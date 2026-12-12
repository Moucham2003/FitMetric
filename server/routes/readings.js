const express = require('express');
const { scope, validate } = require('../middleware/api');
const readings = require('../controllers/readings');

const router = express.Router();
router.use(scope, express.json({ limit: '2kb' }));
router.param('id', (req, res, next, id) => {
  if (!/^[a-f0-9]{24}$/.test(id)) return res.status(400).json({ error: 'Invalid reading ID.' });
  next();
});
router.get('/', readings.list);
router.post('/', validate, readings.create);
router.put('/:id', validate, readings.replace);
router.delete('/:id', readings.remove);
module.exports = router;
