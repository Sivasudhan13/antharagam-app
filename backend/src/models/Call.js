/**
 * Call model — one document per call attempt.
 *
 * Lifecycle:
 *   initiated → ringing → connected → ended
 *   initiated → ringing → missed   (female did not answer)
 *   initiated → ringing → rejected  (female declined)
 *   initiated → cancelled            (male cancelled before answer)
 *
 * Billing:
 *   - coinsDeducted  : from male wallet (atomic, server-side only)
 *   - femaleEarned   : credited to female earningsBalance
 *   - platformFee    : always 0 for now
 */

const mongoose = require('mongoose');

const callSchema = new mongoose.Schema({

  // ── Participants ────────────────────────────────────────────────────────────
  caller:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

  // ── Call metadata ──────────────────────────────────────────────────────────
  callType: { type: String, enum: ['audio', 'video'], required: true },
  callId:   { type: String, unique: true, required: true },  // UUID, also Agora channel name

  // ── Agora ─────────────────────────────────────────────────────────────────
  agoraChannel:        { type: String },
  agoraCallerToken:    { type: String },
  agoraReceiverToken:  { type: String },
  agoraCallerUid:      { type: Number, default: 1 },
  agoraReceiverUid:    { type: Number, default: 2 },

  // ── Lifecycle timestamps ───────────────────────────────────────────────────
  initiatedAt:  { type: Date, default: Date.now },
  ringingAt:    { type: Date },
  connectedAt:  { type: Date },
  endedAt:      { type: Date },

  // ── Status ────────────────────────────────────────────────────────────────
  status: {
    type:    String,
    enum:    ['initiated', 'ringing', 'connected', 'ended', 'missed', 'rejected', 'cancelled', 'failed'],
    default: 'initiated',
    index:   true,
  },

  // ── Duration & billing ────────────────────────────────────────────────────
  durationSeconds:  { type: Number, default: 0 },   // actual connected seconds
  billableMinutes:  { type: Number, default: 0 },   // ceil(durationSeconds / 60), subject to MIN_CALL_BILL_SECONDS
  coinRatePerMin:   { type: Number },               // snapshot at call time
  earnRatePerMin:   { type: Number },               // ₹ per min snapshot
  coinsDeducted:    { type: Number, default: 0 },
  femaleEarned:     { type: Number, default: 0 },   // ₹
  platformFee:      { type: Number, default: 0 },

  // ── End reason ────────────────────────────────────────────────────────────
  endedBy:    { type: String, enum: ['caller', 'receiver', 'system', null], default: null },
  endReason:  { type: String },   // 'low_coins', 'network_error', etc.

  // ── Rating ────────────────────────────────────────────────────────────────
  callerRating:    { type: Number, min: 1, max: 5 },   // 1–5 stars from the caller

  // ── Flags ────────────────────────────────────────────────────────────────
  isBilled:        { type: Boolean, default: false },  // prevent double-billing
  isRandom:        { type: Boolean, default: false },  // random match call

  // ── Instant-call flags ────────────────────────────────────────────────────
  isFreeInstantCall:      { type: Boolean, default: false },  // daily free 10-sec call
  freeCallDurationSeconds:{ type: Number, default: 0 },       // planned auto-end duration
  instantCallPrepaid:     { type: Boolean, default: false },  // 60-coin prepaid instant call
  instantCallPrepaidCoins:{ type: Number, default: 0 },       // coins prepaid upfront

}, { timestamps: true });

/* ── Indexes ─────────────────────────────────────────────────────────────── */
callSchema.index({ caller: 1, createdAt: -1 });
callSchema.index({ receiver: 1, createdAt: -1 });
callSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Call', callSchema);
