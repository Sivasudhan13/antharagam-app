const mongoose = require('mongoose');
const s = new mongoose.Schema({
  name:      { type: String, required: true, unique: true },
  emoji:     { type: String, default: '🎁' },
  coinCost:  { type: Number, required: true, min: 1 },
  earnValue: { type: Number, required: true, min: 0 },
  isActive:  { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
}, { timestamps: true });
module.exports = mongoose.model('GiftType', s);
