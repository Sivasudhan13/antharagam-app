/**
 * OTP model — stores pending OTPs with TTL auto-expiry.
 * One document per phone number; upserted on each send.
 */

const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  phone:     { type: String, required: true, unique: true, index: true },
  otp:       { type: String, required: true },
  attempts:  { type: Number, default: 0 },     // wrong-attempt counter (max 5)
  createdAt: { type: Date, default: Date.now, expires: 300 },  // TTL: 5 minutes
});

module.exports = mongoose.model('OTP', otpSchema);
