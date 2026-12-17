/**
 * Withdrawal model — female payout requests.
 *
 * Status flow:
 *   requested → under_review → processing → paid
 *                           → rejected
 */

const mongoose = require('mongoose');

const withdrawalSchema = new mongoose.Schema({

  user:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

  // ── Amount ────────────────────────────────────────────────────────────────
  requestedAmount: { type: Number, required: true, min: 100 },
  tdsAmount:       { type: Number, default: 0 },
  netAmount:       { type: Number },   // requestedAmount - tdsAmount

  // ── Bank snapshot at request time (never mutate after creation) ────────────
  bankSnapshot: {
    accountHolderName: String,
    bankName:          String,
    maskedAccount:     String,   // last 4 digits only
    ifscCode:          String,
    upiId:             String,
  },

  // ── Status ────────────────────────────────────────────────────────────────
  status: {
    type:    String,
    enum:    ['requested', 'under_review', 'processing', 'paid', 'rejected'],
    default: 'requested',
    index:   true,
  },

  // ── Timestamps per status ─────────────────────────────────────────────────
  requestedAt:   { type: Date, default: Date.now },
  reviewedAt:    { type: Date },
  processedAt:   { type: Date },
  paidAt:        { type: Date },
  rejectedAt:    { type: Date },

  // ── Admin actions ─────────────────────────────────────────────────────────
  reviewedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  adminNote:     { type: String },
  rejectionReason:{ type: String },

  // ── Payment provider reference ────────────────────────────────────────────
  payoutReference: { type: String },   // UTR / IMPS reference number
  payoutMethod:    { type: String, enum: ['imps', 'neft', 'upi'], default: 'imps' },

  // ── Reference ID shown to user ────────────────────────────────────────────
  refId: { type: String, unique: true },   // e.g. WDR-892410

}, { timestamps: true });

withdrawalSchema.index({ user: 1, createdAt: -1 });
withdrawalSchema.index({ status: 1, createdAt: -1 });

// Auto-generate refId before save
withdrawalSchema.pre('save', function (next) {
  if (!this.refId) {
    this.refId = `WDR-${Math.floor(100000 + Math.random() * 900000)}`;
  }
  if (this.netAmount === undefined) {
    this.netAmount = this.requestedAmount - this.tdsAmount;
  }
  next();
});

module.exports = mongoose.model('Withdrawal', withdrawalSchema);
