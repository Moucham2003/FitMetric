const mongoose = require('mongoose');
const { Schema } = mongoose;

const account = new Schema({
  email: { type: String, required: true, unique: true },
  name: { type: String, required: true, maxlength: 50 },
  units: { type: String, enum: ['metric', 'imperial'], default: 'metric' },
  salt: { type: String, required: true, select: false },
  passwordHash: { type: String, required: true, select: false },
  goal: { type: new Schema({ start: Number, target: Number }, { _id: false }) }
}, { bufferCommands: false });

const session = new Schema({
  _id: String,
  user: { type: Schema.Types.ObjectId, required: true, ref: 'Account' },
  expiresAt: { type: Date, required: true, expires: 0 }
}, { bufferCommands: false });

exports.Account = mongoose.model('Account', account);
exports.Session = mongoose.model('Session', session);
