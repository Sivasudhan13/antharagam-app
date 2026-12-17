/**
 * User model — single collection for both Male (caller) and Female (host) roles.
 *
 * role = 'male'   → coinBalance, purchaseHistory
 * role = 'female' → earningsBalance, verificationStatus, bankDetails
 *
 * Common: phone, name, language, avatar, status, blockedUsers, notifications
 */

const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');

/* ── Sub-schemas ──────────────────────────────────────────────────────────── */

const bankDetailsSchema = new mongoose.Schema({
  accountHolderName: { type: String, trim: true },
  bankName:          { type: String, trim: true },
  accountNumber:     { type: String, trim: true },   // stored encrypted / masked
  ifscCode:          { type: String, trim: true, uppercase: true },
  branchName:        { type: String, trim: true },
  branchLocation:    { type: String, trim: true },
  accountType:       { type: String, enum: ['savings', 'current'], default: 'savings' },
  panNumber:         { type: String, trim: true, uppercase: true },
  panCardUrl:        { type: String },               // DigitalOcean Spaces URL
  upiId:             { type: String, trim: true },
  isVerified:        { type: Boolean, default: false },
  verifiedAt:        { type: Date },
}, { _id: false });

const availabilitySchema = new mongoose.Schema({
  audioEnabled: { type: Boolean, default: true },
  videoEnabled: { type: Boolean, default: true },
}, { _id: false });

const notificationSchema = new mongoose.Schema({
  type:      { type: String, enum: ['call', 'payment', 'withdrawal', 'verification', 'system'], required: true },
  title:     { type: String, required: true },
  body:      { type: String, required: true },
  data:      { type: mongoose.Schema.Types.Mixed, default: {} },
  isRead:    { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

/* ── Main schema ──────────────────────────────────────────────────────────── */

const userSchema = new mongoose.Schema({

  // ── Identity ────────────────────────────────────────────────────────────────
  phone:    { type: String, required: true, unique: true, trim: true, index: true },
  name:     { type: String, required: true, trim: true, minlength: 2, maxlength: 40 },
  role:     { type: String, enum: ['male', 'female', 'admin'], required: true, index: true },
  language: { type: String, enum: ['tamil', 'english', 'hindi', 'malayalam'], required: true },
  age:      { type: Number, min: 18, max: 99 },
  avatar:   { type: String, default: '🧑' },   // emoji or image URL
  bio:      { type: String, maxlength: 200 },

  // ── Auth ─────────────────────────────────────────────────────────────────────
  // male/female users are OTP-only (no password); JWT is issued after OTP verify.
  // Admin accounts authenticate with email + password (password is select:false).
  googleId: { type: String, sparse: true, index: true },   // Firebase UID for Google Sign-In
  email:    { type: String, trim: true, lowercase: true, sparse: true, index: true },
  password: { type: String, select: false },               // admin email/password login only

  // ── Account status ───────────────────────────────────────────────────────────
  status: {
    type:    String,
    enum:    ['active', 'suspended', 'banned', 'pending_verification'],
    default: 'active',
    index:   true,
  },
  isBanned:      { type: Boolean, default: false },
  bannedAt:      { type: Date },
  banReason:     { type: String },
  unbanRequested:{ type: Boolean, default: false },
  unbanReason:   { type: String },

  // ── Male-specific ─────────────────────────────────────────────────────────
  coinBalance:    { type: Number, default: 0, min: 0 },   // current coins
  totalCoinsSpent:{ type: Number, default: 0 },

  // ── Female-specific ───────────────────────────────────────────────────────
  verificationStatus: {
    type:    String,
    enum:    ['none', 'pending', 'approved', 'rejected'],
    default: 'none',
    index:   true,
  },
  voiceClipUrl:         { type: String },             // legacy audio clip (S3 key)
  verificationVideoUrl: { type: String },             // S3 key for 10-sec face video
  voiceConsentAt:  { type: Date },
  rejectionReason: { type: String },
  resubmitAllowed: { type: Boolean, default: false },

  earningsBalance: { type: Number, default: 0, min: 0 }, // available for payout (₹)
  pendingBalance:  { type: Number, default: 0, min: 0 }, // in-transit / reserved
  totalEarned:     { type: Number, default: 0 },         // lifetime ₹ earned
  totalAudioEarned:{ type: Number, default: 0 },
  totalVideoEarned:{ type: Number, default: 0 },

  availability: { type: availabilitySchema, default: () => ({}) },
  bankDetails:  { type: bankDetailsSchema },

  // ── Stats (both roles) ─────────────────────────────────────────────────────
  totalCalls:         { type: Number, default: 0 },
  totalCallMinutes:   { type: Number, default: 0 },
  totalAudioCalls:    { type: Number, default: 0 },
  totalVideoCalls:    { type: Number, default: 0 },
  rating:             { type: Number, default: 0, min: 0, max: 5 },
  ratingCount:        { type: Number, default: 0 },

  // ── Social ─────────────────────────────────────────────────────────────────
  blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  favourites:   [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],

  // ── Notifications (in-app) ─────────────────────────────────────────────────
  notifications:      [notificationSchema],
  unreadNotifCount:   { type: Number, default: 0 },

  // ── Last activity ──────────────────────────────────────────────────────────
  isOnline:   { type: Boolean, default: false, index: true },
  onCall:     { type: Boolean, default: false, index: true },
  callStatus: {
    type: String,
    enum: ['available', 'on_call', 'inactive', 'offline'],
    default: 'offline',
    index: true,
  },
  lastSeenAt: { type: Date },
  socketId:   { type: String },     // current socket connection

  // ── Device tracking ──────────────────────────────────────────────────────
  deviceId:   { type: String },
  fcmToken:   { type: String, sparse: true },

  // ── Admin verification ────────────────────────────────────────────────────
  adminVerified:   { type: Boolean, default: false },
  adminVerifiedAt: { type: Date },
  adminVerifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

  // ── 3-day verification window ─────────────────────────────────────────────
  verificationDeadline: { type: Date },

  // ── Free instant call tracking ────────────────────────────────────────────
  freeInstantCallUsedAt: { type: Date },   // timestamp of last free instant call; null = never used

  // ── Timestamps ─────────────────────────────────────────────────────────────
  isGuest:    { type: Boolean, default: false },   // guest login flag
}, { timestamps: true });

/* ── Indexes ──────────────────────────────────────────────────────────────── */
userSchema.index({ role: 1, verificationStatus: 1, isOnline: 1, onCall: 1, callStatus: 1, language: 1 });
userSchema.index({ role: 1, status: 1 });

/* ── Virtual: masked phone ────────────────────────────────────────────────── */
userSchema.virtual('maskedPhone').get(function () {
  return this.phone.replace(/(\d{2})\d{6}(\d{2})/, '$1xxxxxx$2');
});

/* ── Virtual: verification days left ─────────────────────────────────────── */
userSchema.virtual('verificationDaysLeft').get(function () {
  if (!this.verificationDeadline) return 0;
  const diff = Math.ceil((this.verificationDeadline - Date.now()) / 86400000);
  return diff > 0 ? diff : 0;
});

/* ── Method: push notification ───────────────────────────────────────────── */
userSchema.methods.pushNotification = async function ({ type, title, body, data = {} }) {
  this.notifications.unshift({ type, title, body, data });
  if (this.notifications.length > 50) this.notifications = this.notifications.slice(0, 50);
  this.unreadNotifCount += 1;
  await this.save();
};

/* ── Hook: hash password before save ────────────────────────────────────── */
userSchema.pre('save', async function () {
  if (this.isModified('password') && this.password) {
    this.password = await bcrypt.hash(this.password, 10);
  }
});

/* ── Method: compare password (admin login) ─────────────────────────────── */
userSchema.methods.comparePassword = function (plain) {
  if (!this.password) return false;
  return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model('User', userSchema);
