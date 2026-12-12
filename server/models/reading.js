const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  owner: { type: String, required: true, select: false, immutable: true },
  cm: { type: Number, required: true, min: 90, max: 250 },
  kg: { type: Number, required: true, min: 20, max: 350 },
  time: { type: Number, default: Date.now, immutable: true }
}, { versionKey: false, bufferCommands: false });

schema.index({ owner: 1, time: -1, _id: -1 });
module.exports = mongoose.model('Reading', schema);
