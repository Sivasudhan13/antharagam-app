/**
 * CoinTransaction model — every coin credit or debit event for male users.
 *
 * type:
 *   purchase   — Razorpay payment succeeded, coins credited
 *   call_debit — coins deducted at call end
 *   refund     — admin manual refund
 *   bonus      — promotional bonus
 */

const mongoose = require('mongoose');

const coinTransactionSchema = new mongoose.Schema({

  user:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type:    { type: String, enum: ['purchase', 'call_debit', 'refund', 'bonus'], required: true },

  // ── Amount ────────────────────────────────────────────────────────────────
  coins:        { type: Number, required: true },   // positive = credit, negative = debit
  bonusCoins:   { type: Number, default: 0 },       // bonus coins in purchase packages
  balanceBefore:{ type: Number, required: true },
  balanceAfter: { type: Number, required: true },

  // ── Payment (purchase only) ───────────────────────────────────────────────
  razorpayOrderId:   { type: String },
  razorpayPaymentId: { type: String },
  razorpaySignature: { type: String },
  amountPaid:        { type: Number },   // ₹ in paise → stored as rupees
  packageId:         { type: String },   // e.g. 'pkg_250'
  packageName:       { type: String },   // e.g. '250 Coins'
  paymentStatus:     { type: String, enum: ['pending', 'success', 'failed'], default: 'pending' },
  phone:             { type: String },
  email:             { type: String },

  // ── Call debit ────────────────────────────────────────────────────────────
  callId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Call' },

  // ── Meta ─────────────────────────────────────────────────────────────────
  note:     { type: String },
  adminRef: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },   // who gave refund

}, { timestamps: true });

coinTransactionSchema.index({ user: 1, createdAt: -1 });
coinTransactionSchema.index({ razorpayOrderId: 1 });

module.exports = mongoose.model('CoinTransaction', coinTransactionSchema);
