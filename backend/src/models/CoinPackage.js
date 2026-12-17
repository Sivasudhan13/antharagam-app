const mongoose = require('mongoose');
const coinPackageSchema = new mongoose.Schema({
  packageId:     { type: String, unique: true, required: true },
  name:          { type: String, required: true },
  coins:         { type: Number, required: true, min: 1 },
  bonus:         { type: Number, default: 0 },
  priceRupees:   { type: Number, required: true, min: 1 },
  originalPrice: { type: Number, default: 0 },   // MRP / strikethrough price
  isActive:      { type: Boolean, default: true },
  sortOrder:     { type: Number, default: 0 },
  badge:         { type: String, enum: ['POPULAR', 'RECOMMENDED', 'NEW', 'BEST VALUE', ''], default: '' },
}, { timestamps: true });
module.exports = mongoose.model('CoinPackage', coinPackageSchema);
