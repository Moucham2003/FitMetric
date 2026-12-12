const Reading = require('../models/reading');

function present({ _id, time, cm, kg }) {
  return { id: String(_id), time, cm, kg, bmi: kg / (cm / 100) ** 2 };
}

const filter = req => ({ owner: req.owner, _id: req.params.id });

exports.list = async (req, res) => {
  const rows = await Reading.find({ owner: req.owner }).sort({ time: -1, _id: -1 }).lean();
  res.json(rows.map(present));
};

exports.create = async (req, res) => {
  const row = await Reading.create({ owner: req.owner, ...req.measurements });
  res.status(201).json(present(row));
};

exports.replace = async (req, res) => {
  const row = await Reading.findOneAndUpdate(filter(req), { $set: req.measurements },
    { returnDocument: 'after', runValidators: true });
  if (!row) return res.status(404).json({ error: 'Reading not found.' });
  res.json(present(row));
};

exports.remove = async (req, res) => {
  const row = await Reading.findOneAndDelete(filter(req));
  if (!row) return res.status(404).json({ error: 'Reading not found.' });
  res.status(204).end();
};
