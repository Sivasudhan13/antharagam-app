/**
 * Admin Controller
 * All routes protected by: protect + authorize('admin')
 *
 * Users:        GET /api/admin/users, GET /api/admin/users/:id
 *               PUT /api/admin/users/:id/suspend
 *               PUT /api/admin/users/:id/ban
 *               PUT /api/admin/users/:id/unban
 * Verification: GET /api/admin/verifications
 *               PUT /api/admin/verifications/:userId/approve
 *               PUT /api/admin/verifications/:userId/reject
 * Withdrawals:  GET /api/admin/withdrawals
 *               PUT /api/admin/withdrawals/:id/approve
 *               PUT /api/admin/withdrawals/:id/reject
 * Calls:        GET /api/admin/calls
 * Transactions: GET /api/admin/transactions
 * Settings:     GET /api/admin/settings, PUT /api/admin/settings
 * Dashboard:    GET /api/admin/dashboard
 */

const User              = require('../../models/User');
const Call              = require('../../models/Call');
const CoinTransaction   = require('../../models/CoinTransaction');
const EarningTransaction= require('../../models/EarningTransaction');
const Withdrawal        = require('../../models/Withdrawal');
const Feedback          = require('../../models/Feedback');
const CoinPackage       = require('../../models/CoinPackage');
const OfferCard         = require('../../models/OfferCard');
const PlatformSettings  = require('../../models/PlatformSettings');
const { success, error, paginated } = require('../../utils/apiResponse');
const { notifyUser }    = require('../../services/pushNotification.service');
const GiftType        = require('../../models/GiftType');
const GiftTransaction = require('../../models/GiftTransaction');
const Advertisement   = require('../../models/Advertisement');
const InstructionVideo = require('../../models/InstructionVideo');
const { parseVideoUrl } = require('../../utils/videoUrlParser');
const {
  getInstructionVideoSignedUrl,
  deleteInstructionVideo: deleteInstructionVideoFromS3,
} = require('../../services/s3.service');

/* ── Dashboard analytics ─────────────────────────────────────────────────── */
exports.getDashboard = async (req, res) => {
  const [
    totalUsers, activeMale, activeFemale,
    pendingVerifications, pendingWithdrawals,
    totalCalls, totalRevenue, openFeedbacks,
    femalesPendingAdminVerification, femalesExpiringSoon,
    totalGiftsSent,
  ] = await Promise.all([
    User.countDocuments({ isBanned: false }),
    User.countDocuments({ role: 'male',   status: 'active' }),
    User.countDocuments({ role: 'female', status: 'active', verificationStatus: 'approved' }),
    User.countDocuments({ verificationStatus: 'pending' }),
    Withdrawal.countDocuments({ status: 'requested' }),
    Call.countDocuments({ status: 'ended' }),
    CoinTransaction.aggregate([
      { $match: { type: 'purchase', paymentStatus: 'success' } },
      { $group: { _id: null, total: { $sum: '$amountPaid' } } },
    ]),
    Feedback.countDocuments({ status: 'open' }),
    User.countDocuments({ role: 'female', adminVerified: false, status: 'active' }),
    User.countDocuments({ role: 'female', adminVerified: false, verificationDeadline: { $lte: new Date(Date.now() + 24 * 60 * 60 * 1000) } }),
    GiftTransaction.countDocuments(),
  ]);

  return success(res, {
    totalUsers,
    activeMale,
    activeFemale,
    pendingVerifications,
    pendingWithdrawals,
    totalCalls,
    totalRevenue: totalRevenue[0]?.total || 0,
    openFeedbacks,
    femalesPendingAdminVerification,
    femalesExpiringSoon,
    totalGiftsSent,
  });
};

/* ── Users ──────────────────────────────────────────────────────────────── */
exports.getUsers = async (req, res) => {
  const { page = 1, limit = 20, role, status, q } = req.query;
  const filter = {};
  if (role)   filter.role = role;
  if (status) filter.status = status;
  if (q)      filter.$or = [
    { name:  { $regex: q, $options: 'i' } },
    { phone: { $regex: q, $options: 'i' } },
  ];
  // verificationStatus filter — used by admin verification page tabs
  if (req.query.verificationStatus) filter.verificationStatus = req.query.verificationStatus;
  if (req.query.adminVerified !== undefined) filter.adminVerified = req.query.adminVerified === 'true';
  if (req.query.expiringSoon === 'true') {
    const deadline = new Date(Date.now() + 24 * 60 * 60 * 1000);
    filter.verificationDeadline = { $lte: deadline };
    filter.adminVerified = false;
  }

  const total = await User.countDocuments(filter);
  const users = await User.find(filter)
    .select('-notifications -__v')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return paginated(res, users, page, limit, total);
};

exports.getUserById = async (req, res) => {
  const user = await User.findById(req.params.id).select('-__v');
  if (!user) return error(res, 'User not found', 404);
  return success(res, user);
};

/** GET /api/admin/users/:id/bank — admin views female user bank details */
exports.getUserBankDetails = async (req, res) => {
  const user = await User.findById(req.params.id).select('bankDetails name phone role');
  if (!user) return error(res, 'User not found', 404);
  if (!user.bankDetails) return error(res, 'No bank details found', 404);
  return success(res, { name: user.name, phone: user.phone, bankDetails: user.bankDetails });
};

/** PUT /api/admin/users/:id/bank-approve — admin approves bank details */
exports.approveBankDetails = async (req, res) => {
  const user = await User.findByIdAndUpdate(req.params.id, {
    'bankDetails.isVerified': true,
    'bankDetails.verifiedAt': new Date(),
  }, { new: true }).select('bankDetails');
  if (!user) return error(res, 'User not found', 404);
  // Notify user
  setImmediate(() => notifyUser(req.params.id, {
    type: 'system',
    title: 'Bank Details Approved ✅',
    body: 'Your bank details have been verified. You can now withdraw earnings.',
    data: { type: 'bank_verified' },
  }));
  return success(res, {}, 'Bank details approved');
};

exports.suspendUser = async (req, res) => {
  const user = await User.findByIdAndUpdate(req.params.id, { status: 'suspended' }, { new: true });
  if (!user) return error(res, 'User not found', 404);
  setImmediate(() => notifyUser(req.params.id, {
    type: 'system',
    title: 'Account Suspended ⏸',
    body: 'Your account has been temporarily suspended.',
    data: { type: 'account_suspended' },
  }));
  return success(res, { status: user.status }, 'User suspended');
};

exports.banUser = async (req, res) => {
  const { reason } = req.body;
  const user = await User.findByIdAndUpdate(req.params.id, {
    status: 'banned', isBanned: true, bannedAt: new Date(), banReason: reason,
  }, { new: true });
  if (!user) return error(res, 'User not found', 404);
  setImmediate(() => notifyUser(req.params.id, {
    type: 'system',
    title: 'Account Banned 🚫',
    body: `Your account has been permanently banned. Reason: ${reason || 'violation of terms'}`,
    data: { type: 'account_banned' },
  }));
  return success(res, {}, 'User banned');
};

exports.unbanUser = async (req, res) => {
  const user = await User.findByIdAndUpdate(req.params.id, {
    status: 'active', isBanned: false, bannedAt: null, banReason: null,
  }, { new: true });
  if (!user) return error(res, 'User not found', 404);
  return success(res, {}, 'User unbanned');
};

/* ── Verifications ──────────────────────────────────────────────────────── */
exports.getPendingVerifications = async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const filter = { role: 'female', verificationStatus: 'pending' };
  const total  = await User.countDocuments(filter);
  const users  = await User.find(filter)
    .select('name phone language voiceClipUrl verificationVideoUrl createdAt')
    .sort({ createdAt: 1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));
  return paginated(res, users, page, limit, total);
};

exports.approveVerification = async (req, res) => {
  const user = await User.findByIdAndUpdate(req.params.userId, {
    verificationStatus: 'approved',
    adminVerified:      true,
    adminVerifiedAt:    new Date(),
    adminVerifiedBy:    req.user._id,
    status:             'active',
    rejectionReason:    null,
    // Turn availability on when approved so user can receive calls immediately
    'availability.audioEnabled': true,
    'availability.videoEnabled': true,
  }, { new: true });
  if (!user) return error(res, 'User not found', 404);

  setImmediate(() => notifyUser(req.params.userId, {
    type: 'verification',
    title: 'Account Approved! ✅',
    body: 'You can now receive calls and earn.',
    data: { type: 'verification_approved' },
  }));

  return success(res, {}, 'Verification approved');
};

exports.rejectVerification = async (req, res) => {
  const { reason, allowResubmit = false } = req.body;
  const user = await User.findByIdAndUpdate(req.params.userId, {
    verificationStatus: 'rejected',
    adminVerified:      false,
    rejectionReason:    reason,
    resubmitAllowed:    allowResubmit,
    status:             'pending_verification',
    // Turn availability off on rejection
    'availability.audioEnabled': false,
    'availability.videoEnabled': false,
  }, { new: true });
  if (!user) return error(res, 'User not found', 404);

  setImmediate(() => notifyUser(req.params.userId, {
    type: 'verification',
    title: 'Verification Not Approved',
    body: reason || 'Your submission was not accepted.',
    data: { type: 'verification_rejected', allowResubmit },
  }));

  return success(res, {}, 'Verification rejected');
};

/* ── Withdrawals ────────────────────────────────────────────────────────── */
exports.getWithdrawals = async (req, res) => {
  const { page = 1, limit = 20, status } = req.query;
  const filter = status ? { status } : {};
  const total  = await Withdrawal.countDocuments(filter);
  const list   = await Withdrawal.find(filter)
    .populate('user', 'name phone')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));
  return paginated(res, list, page, limit, total);
};

exports.approveWithdrawal = async (req, res) => {
  const { payoutReference, payoutMethod = 'imps' } = req.body;

  // Allow approve from either 'requested' OR 'under_review' state
  const wd = await Withdrawal.findOneAndUpdate(
    { _id: req.params.id, status: { $in: ['requested', 'under_review'] } },
    { $set: { status: 'paid', paidAt: new Date(), reviewedBy: req.user._id, payoutReference, payoutMethod } },
    { new: true }
  );
  if (!wd) return error(res, 'Withdrawal cannot be approved (already paid or rejected)', 400);

  // Guarded balance decrement (no-op if pendingBalance is insufficient).
  await User.findOneAndUpdate(
    { _id: wd.user, pendingBalance: { $gte: wd.requestedAmount } },
    { $inc: { pendingBalance: -wd.requestedAmount } }
  );

  setImmediate(() => notifyUser(wd.user, {
    type: 'withdrawal',
    title: 'Withdrawal Paid! 💸',
    body: `₹${wd.netAmount} transferred. Ref: ${payoutReference}`,
    data: { refId: wd.refId, amount: wd.netAmount },
  }));

  return success(res, {}, 'Withdrawal approved and paid');
};

exports.reviewWithdrawal = async (req, res) => {
  const wd = await Withdrawal.findOneAndUpdate(
    { _id: req.params.id, status: 'requested' },
    { $set: { status: 'under_review', reviewedAt: new Date(), reviewedBy: req.user._id } },
    { new: true }
  );
  if (!wd) return error(res, 'Withdrawal not in requested state', 400);
  return success(res, {}, 'Withdrawal moved to under review');
};

exports.rejectWithdrawal = async (req, res) => {
  const { reason } = req.body;

  // Atomic claim — reject anything not already paid/rejected.
  const wd = await Withdrawal.findOneAndUpdate(
    { _id: req.params.id, status: { $nin: ['paid', 'rejected'] } },
    { $set: { status: 'rejected', rejectedAt: new Date(), rejectionReason: reason, reviewedBy: req.user._id } },
    { new: true }
  );
  if (!wd) return error(res, 'Cannot reject this withdrawal', 400);

  // Snapshot balance before the guarded refund.
  const beforeUser    = await User.findById(wd.user);
  const balanceBefore = beforeUser ? beforeUser.earningsBalance : 0;

  // Guarded refund: move requested amount back from pending → earnings.
  const updated = await User.findOneAndUpdate(
    { _id: wd.user, pendingBalance: { $gte: wd.requestedAmount } },
    { $inc: { pendingBalance: -wd.requestedAmount, earningsBalance: +wd.requestedAmount } },
    { new: true }
  );
  const balanceAfter = updated ? updated.earningsBalance : (balanceBefore + wd.requestedAmount);

  // Reversal earning transaction (no session needed).
  await EarningTransaction.create({
    user:          wd.user,
    type:          'refund',
    amount:        wd.requestedAmount,
    balanceBefore,
    balanceAfter,
    withdrawalId:  wd._id,
    note:          `Withdrawal rejected: ${reason || ''}`,
  });

  setImmediate(() => notifyUser(wd.user, {
    type: 'withdrawal',
    title: 'Withdrawal Rejected',
    body: reason || 'Your withdrawal was not processed.',
    data: { refId: wd.refId },
  }));

  return success(res, {}, 'Withdrawal rejected and balance refunded');
};

/* ── Calls & Transactions ───────────────────────────────────────────────── */
exports.getCalls = async (req, res) => {
  const { page = 1, limit = 20, status } = req.query;
  const filter = status ? { status } : {};
  const total  = await Call.countDocuments(filter);
  const calls  = await Call.find(filter)
    .populate('caller',   'name phone')
    .populate('receiver', 'name phone')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));
  return paginated(res, calls, page, limit, total);
};

exports.getTransactions = async (req, res) => {
  const { page = 1, limit = 20, type = 'coin' } = req.query;
  const Model  = type === 'coin' ? CoinTransaction : EarningTransaction;
  const total  = await Model.countDocuments();
  const txns   = await Model.find()
    .populate('user', 'name phone role')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));
  return paginated(res, txns, page, limit, total);
};

/* ── Feedback ───────────────────────────────────────────────────────────── */
exports.getFeedbacks = async (req, res) => {
  const { page = 1, limit = 20, status } = req.query;
  const filter = {};
  if (status) filter.status = status;
  const total = await Feedback.countDocuments(filter);
  const items = await Feedback.find(filter)
    .populate('user', 'name phone')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));
  return paginated(res, items, page, limit, total);
};

exports.updateFeedbackStatus = async (req, res) => {
  const { status, adminNote } = req.body;
  const fb = await Feedback.findByIdAndUpdate(
    req.params.id,
    { status, ...(adminNote !== undefined && { adminNote }) },
    { new: true, runValidators: true }
  );
  if (!fb) return error(res, 'Feedback not found', 404);
  return success(res, fb);
};

exports.getCallAnalytics = async (req, res) => {
  const { days = 30 } = req.query;
  const since = new Date(Date.now() - Number(days) * 24 * 60 * 60 * 1000);

  const callStats = await Call.aggregate([
    { $match: { status: 'ended', createdAt: { $gte: since } } },
    {
      $group: {
        _id: '$callType',
        count:             { $sum: 1 },
        totalSeconds:      { $sum: '$durationSeconds' },
        totalCoins:        { $sum: '$coinsDeducted' },
        totalFemaleEarned: { $sum: '$femaleEarned' },
        avgSeconds:        { $avg: '$durationSeconds' },
      }
    }
  ]);

  const revenueResult = await CoinTransaction.aggregate([
    { $match: { type: 'purchase', paymentStatus: 'success', createdAt: { $gte: since } } },
    { $group: { _id: null, totalRevenue: { $sum: '$amountPaid' }, totalCoins: { $sum: '$coinsAmount' } } }
  ]);

  const earningsResult = await EarningTransaction.aggregate([
    { $match: { type: 'call_credit', createdAt: { $gte: since } } },
    { $group: { _id: '$callType', totalEarned: { $sum: '$amount' }, totalMinutes: { $sum: '$callMinutes' } } }
  ]);

  const topEarners = await EarningTransaction.aggregate([
    { $match: { type: 'call_credit', createdAt: { $gte: since } } },
    { $group: { _id: '$user', totalEarned: { $sum: '$amount' }, callCount: { $sum: 1 } } },
    { $sort: { totalEarned: -1 } },
    { $limit: 5 },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
    { $project: { name: '$user.name', phone: '$user.phone', totalEarned: 1, callCount: 1 } }
  ]);

  const dailyCalls = await Call.aggregate([
    { $match: { status: 'ended', createdAt: { $gte: since } } },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          type: '$callType'
        },
        count: { $sum: 1 },
        totalSeconds: { $sum: '$durationSeconds' }
      }
    },
    { $sort: { '_id.date': 1 } }
  ]);

  const revenue = revenueResult[0] || { totalRevenue: 0, totalCoins: 0 };
  const totalFemaleEarned = earningsResult.reduce((s, e) => s + e.totalEarned, 0);
  const platformProfit = revenue.totalRevenue - totalFemaleEarned;

  return success(res, {
    period: `${days} days`,
    callStats,
    earningsResult,
    revenue,
    totalFemaleEarned,
    platformProfit,
    topEarners,
    dailyCalls,
  });
};

/* ── User call history (admin) ───────────────────────────────────────────── */
exports.getUserCalls = async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const userId = req.params.id;
  const mongoose = require('mongoose');
  const objectId = new mongoose.Types.ObjectId(userId);
  const filter = { $or: [{ caller: objectId }, { receiver: objectId }] };
  const total = await Call.countDocuments(filter);
  const calls = await Call.find(filter)
    .populate('caller',   'name phone role')
    .populate('receiver', 'name phone role')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));
  const stats = await Call.aggregate([
    { $match: { $or: [{ caller: objectId }, { receiver: objectId }], status: 'ended' } },
    { $group: { _id: null, totalCalls: { $sum: 1 }, totalSeconds: { $sum: '$durationSeconds' }, totalCoins: { $sum: '$coinsDeducted' } } },
  ]);
  return success(res, {
    calls,
    pagination: { page: Number(page), limit: Number(limit), total, totalPages: Math.ceil(total / Number(limit)) },
    stats: stats[0] || { totalCalls: 0, totalSeconds: 0, totalCoins: 0 },
  });
};

/* ── Reports ────────────────────────────────────────────────────────────── */
exports.getReports = async (req, res) => {
  const CallReport = require('../../models/CallReport');
  const { page = 1, limit = 20 } = req.query;
  const total = await CallReport.countDocuments();
  const reports = await CallReport.find()
    .populate('user', 'name phone')
    .populate('reportedUser', 'name phone')
    .populate('call', 'callType createdAt')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));
  return paginated(res, reports, page, limit, total);
};

/* ── Admin verify / unverify ─────────────────────────────────────────────── */
exports.verifyUser = async (req, res) => {
  const user = await User.findByIdAndUpdate(req.params.id, {
    adminVerified: true, adminVerifiedAt: new Date(), adminVerifiedBy: req.user._id,
    verificationStatus: 'approved', status: 'active',
    verificationDeadline: null,  // clear deadline once verified
  }, { new: true });
  if (!user) return error(res, 'User not found', 404);
  setImmediate(() => notifyUser(req.params.id, {
    type: 'system',
    title: 'Admin Verified ✅',
    body: 'Your account has been verified by the admin team.',
    data: { type: 'admin_verified' },
  }));
  return success(res, {}, 'User verified');
};

exports.unverifyUser = async (req, res) => {
  const user = await User.findByIdAndUpdate(req.params.id, {
    adminVerified: false, adminVerifiedAt: null,
    verificationStatus: 'pending', status: 'pending_verification',
  }, { new: true });
  if (!user) return error(res, 'User not found', 404);
  setImmediate(() => notifyUser(req.params.id, {
    type: 'system',
    title: 'Verification Removed',
    body: 'Your admin verification has been removed.',
    data: { type: 'admin_unverified' },
  }));
  return success(res, {}, 'User unverified');
};

/* ── Coin Packages ───────────────────────────────────────────────────────── */
exports.getCoinPackages = async (req, res) => {
  const packages = await CoinPackage.find().sort({ sortOrder: 1 });
  return success(res, packages);
};
exports.createCoinPackage = async (req, res) => {
  const { packageId, coins, name, bonus, priceRupees, isActive, sortOrder, badge } = req.body;
  const id = packageId || `pkg_${coins}`;
  const pkg = await CoinPackage.create({ packageId: id, name, coins, bonus, priceRupees, isActive, sortOrder, badge });
  return success(res, pkg, 'Package created', 201);
};
exports.updateCoinPackage = async (req, res) => {
  const allowed = ['name', 'coins', 'bonus', 'priceRupees', 'isActive', 'sortOrder', 'badge'];
  const updates = {};
  allowed.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });
  const pkg = await CoinPackage.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
  if (!pkg) return error(res, 'Package not found', 404);
  return success(res, pkg, 'Package updated');
};
exports.deleteCoinPackage = async (req, res) => {
  const pkg = await CoinPackage.findByIdAndDelete(req.params.id);
  if (!pkg) return error(res, 'Package not found', 404);
  return success(res, {}, 'Package deleted');
};

/* ── Offer Cards ─────────────────────────────────────────────────────────── */
exports.getOfferCards = async (req, res) => {
  const offers = await OfferCard.find().sort({ sortOrder: 1 });
  return success(res, offers);
};
exports.createOfferCard = async (req, res) => {
  const offer = await OfferCard.create(req.body);
  return success(res, offer, 'Offer card created', 201);
};
exports.updateOfferCard = async (req, res) => {
  const allowed = ['title', 'description', 'badgeText', 'bgColor', 'textColor', 'targetPackageId', 'isActive', 'expiresAt', 'sortOrder'];
  const updates = {};
  allowed.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });
  const offer = await OfferCard.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
  if (!offer) return error(res, 'Offer not found', 404);
  return success(res, offer, 'Offer updated');
};
exports.deleteOfferCard = async (req, res) => {
  const offer = await OfferCard.findByIdAndDelete(req.params.id);
  if (!offer) return error(res, 'Offer not found', 404);
  return success(res, {}, 'Offer deleted');
};

/* ── Platform Settings ───────────────────────────────────────────────────── */
exports.getSettings = async (req, res) => {
  const settings = await PlatformSettings.getSingleton();
  return success(res, settings);
};
exports.updateSettings = async (req, res) => {
  const allowed = ['audioCoinRate','videoCoinRate','audioEarnRate','videoEarnRate','platformCommission','minWithdrawal','tdsRate','minCallBillSeconds'];
  const updates = {};
  allowed.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });
  const settings = await PlatformSettings.findOneAndUpdate({}, updates, { new: true, upsert: true, runValidators: true });
  return success(res, settings, 'Settings updated');
};

/* ── Broadcast push notification ────────────────────────────────────────── */
exports.broadcastNotification = async (req, res) => {
  const { title, body, target } = req.body;  // target: 'male' | 'female' | 'all'
  if (!title || !body) return error(res, 'title and body are required', 400);
  if (!['male', 'female', 'all'].includes(target)) return error(res, 'target must be male, female, or all', 400);

  const { sendPushNotification } = require('../../services/pushNotification.service');

  // Build filter — only users with an FCM token
  const filter = { fcmToken: { $exists: true, $ne: null }, isBanned: false, status: 'active' };
  if (target !== 'all') filter.role = target;

  const users = await User.find(filter).select('fcmToken name role');
  if (users.length === 0) return success(res, { sent: 0, failed: 0 }, 'No eligible users found');

  let sent = 0;
  let failed = 0;
  // Send in parallel batches of 50
  const BATCH = 50;
  for (let i = 0; i < users.length; i += BATCH) {
    const batch = users.slice(i, i + BATCH);
    const results = await Promise.allSettled(
      batch.map(u => sendPushNotification(u.fcmToken, {
        title,
        body,
        data: { type: 'admin_broadcast', target },
      }))
    );
    results.forEach(r => r.status === 'fulfilled' && r.value ? sent++ : failed++);
  }

  return success(res, { sent, failed, total: users.length }, `Broadcast sent to ${sent} users`);
};

/* ── Gift Types ──────────────────────────────────────────────────────────── */
exports.getGiftTypes    = async (req, res) => { const g = await GiftType.find().sort({ sortOrder: 1 }); return success(res, g); };
exports.createGiftType  = async (req, res) => { const g = await GiftType.create(req.body); return success(res, g, 'Created', 201); };
exports.updateGiftType  = async (req, res) => {
  const allowed = ['name','emoji','coinCost','earnValue','isActive','sortOrder'];
  const u = {}; allowed.forEach(f => { if (req.body[f] !== undefined) u[f] = req.body[f]; });
  const g = await GiftType.findByIdAndUpdate(req.params.id, u, { new: true, runValidators: true });
  if (!g) return error(res, 'Not found', 404);
  return success(res, g, 'Updated');
};
exports.deleteGiftType  = async (req, res) => { await GiftType.findByIdAndDelete(req.params.id); return success(res, {}, 'Deleted'); };
exports.getGiftAnalytics = async (req, res) => {
  const [totalSent, coinsResult] = await Promise.all([
    GiftTransaction.countDocuments(),
    GiftTransaction.aggregate([{ $group: { _id: null, total: { $sum: '$coinCost' }, earned: { $sum: '$earnValue' } } }]),
  ]);
  return success(res, { totalSent, totalCoins: coinsResult[0]?.total || 0, totalEarned: coinsResult[0]?.earned || 0 });
};

/* ── Instruction Videos (renamed from Advertisements) ───────────────────── */
exports.getInstructionVideos = async (req, res) => {
  const videos = await InstructionVideo.find().sort({ priority: -1, createdAt: -1 });
  // Attach fresh signed URLs
  const withUrls = await Promise.all(videos.map(async (doc) => {
    const obj = doc.toObject();
    obj.videoUrl = await getInstructionVideoSignedUrl(obj.videoKey);
    return obj;
  }));
  return success(res, withUrls);
};

exports.updateInstructionVideoMeta = async (req, res) => {
  const allowed = [
    'title', 'description', 'thumbnailUrl', 'targetAudience',
    'priority', 'displayFrequencyMinutes', 'maxViewsPerUser',
    'startDate', 'expiryDate', 'isActive',
  ];
  const u = {};
  allowed.forEach(f => { if (req.body[f] !== undefined) u[f] = req.body[f]; });
  if (u.priority !== undefined) u.priority = Number(u.priority);
  if (u.displayFrequencyMinutes !== undefined) u.displayFrequencyMinutes = Number(u.displayFrequencyMinutes);
  if (u.maxViewsPerUser !== undefined) u.maxViewsPerUser = Number(u.maxViewsPerUser);

  const doc = await InstructionVideo.findByIdAndUpdate(req.params.id, u, { new: true });
  if (!doc) return error(res, 'Not found', 404);
  const obj = doc.toObject();
  obj.videoUrl = await getInstructionVideoSignedUrl(obj.videoKey);
  return success(res, obj, 'Updated');
};

exports.deleteInstructionVideo = async (req, res) => {
  const doc = await InstructionVideo.findById(req.params.id);
  if (!doc) return error(res, 'Not found', 404);
  if (doc.videoKey && doc.videoKey !== 'pending') {
    await deleteInstructionVideoFromS3(doc.videoKey).catch(() => {});
  }
  await InstructionVideo.findByIdAndDelete(req.params.id);
  return success(res, {}, 'Deleted');
};

/* ── Legacy Advertisement handlers (kept for old admin panel builds) ─────── */
exports.getAdvertisements      = exports.getInstructionVideos;
exports.createAdvertisement    = async (req, res) => error(res, 'Use POST /api/instruction-videos/upload to upload a video file', 410);
exports.updateAdvertisement    = exports.updateInstructionVideoMeta;
exports.deleteAdvertisement    = exports.deleteInstructionVideo;

/* ── Voice Clip ──────────────────────────────────────────────────────────── */
exports.getVoiceClipUrl = async (req, res) => {
  const user = await User.findById(req.params.userId).select('voiceClipUrl name');
  if (!user) return error(res, 'User not found', 404);
  if (!user.voiceClipUrl) return error(res, 'No voice clip uploaded', 404);
  const { getVoiceClipSignedUrl } = require('../../services/s3.service');
  const signedUrl = await getVoiceClipSignedUrl(user.voiceClipUrl);
  return success(res, { signedUrl, name: user.name });
};

/* ── Verification Video ──────────────────────────────────────────────────── */
exports.getVerificationVideoUrl = async (req, res) => {
  const user = await User.findById(req.params.userId)
    .select('verificationVideoUrl voiceClipUrl name');
  if (!user) return error(res, 'User not found', 404);
  const { getVideoSignedUrl } = require('../../services/s3.service');
  // Prefer video; fall back to voice clip for older submissions
  const key = user.verificationVideoUrl || user.voiceClipUrl;
  if (!key) return error(res, 'No verification media uploaded', 404);
  const signedUrl = await getVideoSignedUrl(key);
  const isVideo = !!user.verificationVideoUrl;
  return success(res, { signedUrl, name: user.name, isVideo });
};
