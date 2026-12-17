const mongoose = require('mongoose');
const offerCardSchema = new mongoose.Schema({
  title:           { type: String, required: true },
  description:     { type: String, required: true },
  badgeText:       { type: String, default: '' },
  bgColor:         { type: String, default: '#7C3AED' },
  textColor:       { type: String, default: '#FFFFFF' },
  targetPackageId: { type: String },
  isActive:        { type: Boolean, default: true },
  expiresAt:       { type: Date },
  sortOrder:       { type: Number, default: 0 },
}, { timestamps: true });
module.exports = mongoose.model('OfferCard', offerCardSchema);
