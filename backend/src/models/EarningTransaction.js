/**
 * EarningTransaction model — every ₹ credit or debit event for female users.
 *
 * type:
 *   call_credit  — earnings from a completed call
 *   withdrawal   — payout to bank
 *   tds_deduction— TDS deducted at withdrawal
 *   bonus        — admin bonus
 *   refund       — admin adjustment
 */

const mongoose = require('mongoose');

const earningTransactionSchema = new mongoose.Schema({

  user:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type:   {
    type:  String,
    enum:  ['call_credit', 'withdrawal', 'tds_deduction', 'bonus', 'refund'],
    required: true,
  },

  // ── Amount (₹) ───────────────────────────────────────────────────────────
  amount:        { type: Number, required: true },   // positive = credit, negative = debit
  balanceBefore: { type: Number, required: true },
  balanceAfter:  { type: Number, required: true },

  // ── Call reference (call_credit) ──────────────────────────────────────────
  callId:         { type: mongoose.Schema.Types.ObjectId, ref: 'Call' },
  callType:       { type: String, enum: ['audio', 'video'] },
  callMinutes:    { type: Number },
  ratePerMin:     { type: Number },

  // ── Withdrawal reference ──────────────────────────────────────────────────
  withdrawalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Withdrawal' },

  // ── Meta ──────────────────────────────────────────────────────────────────
  note:     { type: String },
  adminRef: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

}, { timestamps: true });

earningTransactionSchema.index({ user: 1, createdAt: -1 });
earningTransactionSchema.index({ callId: 1 });

module.exports = mongoose.model('EarningTransaction', earningTransactionSchema);
