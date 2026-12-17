/**
 * User Controller — profile, availability, block/unblock, notifications
 */

const User   = require('../../models/User');
const { success, error, paginated } = require('../../utils/apiResponse');
const {
  deleteAccount: permanentlyDeleteAccount,
  AccountDeletionError,
} = require('../../services/accountDeletion.service');

/** GET /api/users/me */
exports.getMe = async (req, res) => {
  const CoinTransaction = require('../../models/CoinTransaction');
  const user = await User.findById(req.user._id)
    .select('-notifications -blockedUsers -__v');

  // Check if this user has ever made a successful coin purchase
  // Used by the frontend to decide whether to show First Recharge offer
  const purchaseCount = req.user.role === 'male'
    ? await CoinTransaction.countDocuments({ user: req.user._id, type: 'purchase', paymentStatus: 'success' })
    : 0;

  const userData = user.toObject();
  userData.hasMadePurchase = purchaseCount > 0;

  return success(res, userData);
};

/** PUT /api/users/me */
exports.updateProfile = async (req, res) => {
  const allowed = ['name', 'language', 'avatar', 'bio', 'age'];
  const updates = {};
  allowed.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });

  // Server-side age validation if age is being updated
  if (updates.age !== undefined) {
    const ageNum = parseInt(updates.age, 10);
    if (isNaN(ageNum) || ageNum < 18)
      return error(res, 'You must be 18 or older', 400);
    if (ageNum > 99)
      return error(res, 'Please enter a valid age', 400);
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true, runValidators: true,
  }).select('-notifications -__v');

  return success(res, user, 'Profile updated');
};

/** PUT /api/users/me/availability  — female only */
exports.updateAvailability = async (req, res) => {
  if (req.user.role !== 'female')
    return error(res, 'Only female users can update availability', 403);

  const { audioEnabled, videoEnabled } = req.body;
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { 'availability.audioEnabled': audioEnabled, 'availability.videoEnabled': videoEnabled },
    { new: true }
  ).select('availability');

  return success(res, user.availability, 'Availability updated');
};

/** GET /api/users/creators  — male: browse available female hosts */
exports.getCreators = async (req, res) => {
  const { language, page = 1, limit = 20, sort = 'popular' } = req.query;

  const filter = {
    role:               'female',
    status:             'active',
    verificationStatus: 'approved',
    isBanned:           false,          // exclude soft-deleted / banned accounts
    _id:                { $nin: req.user.blockedUsers },
  };
  if (language) filter.language = language;

  let sortObj = {};
  if (sort === 'popular') sortObj = { totalCalls: -1, rating: -1 };
  if (sort === 'new')     sortObj = { totalCalls: 1, createdAt: -1 };
  if (sort === 'online')  { filter.isOnline = true; sortObj = { lastSeenAt: -1 }; }

  const total = await User.countDocuments(filter);
  const users = await User.find(filter)
    .select('name avatar language availability rating ratingCount totalCalls isOnline onCall callStatus lastSeenAt')
    .sort(sortObj)
    .skip((page - 1) * limit)
    .limit(Number(limit));

  // Correct stale callStatus: if user is online but DB still says 'offline', derive from onCall
  const corrected = users.map(u => {
    const obj = u.toObject();
    if (obj.isOnline && obj.callStatus === 'offline') {
      obj.callStatus = obj.onCall ? 'on_call' : 'available';
    }
    return obj;
  });

  return paginated(res, corrected, page, limit, total);
};

/** POST /api/users/block/:targetId */
exports.blockUser = async (req, res) => {
  const { targetId } = req.params;
  if (targetId === req.user._id.toString())
    return error(res, 'Cannot block yourself', 400);

  await User.findByIdAndUpdate(req.user._id, { $addToSet: { blockedUsers: targetId } });
  return success(res, {}, 'User blocked');
};

/** DELETE /api/users/block/:targetId */
exports.unblockUser = async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $pull: { blockedUsers: req.params.targetId } });
  return success(res, {}, 'User unblocked');
};

/** POST /api/users/favourite/:targetId */
exports.addFavourite = async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $addToSet: { favourites: req.params.targetId } });
  return success(res, {}, 'Added to favourites');
};

/** DELETE /api/users/favourite/:targetId */
exports.removeFavourite = async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $pull: { favourites: req.params.targetId } });
  return success(res, {}, 'Removed from favourites');
};

/** GET /api/users/notifications */
exports.getNotifications = async (req, res) => {
  const user = await User.findById(req.user._id).select('notifications unreadNotifCount');
  return success(res, { notifications: user.notifications, unreadCount: user.unreadNotifCount });
};

/** PUT /api/users/notifications/read-all */
exports.markAllNotificationsRead = async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, {
    $set: { 'notifications.$[].isRead': true, unreadNotifCount: 0 },
  });
  return success(res, {}, 'All notifications marked read');
};

/** PUT /api/users/me/device — capture device ID */
exports.updateDevice = async (req, res) => {
  const { deviceId } = req.body;
  const updates = {};
  if (deviceId) updates.deviceId = deviceId;
  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true })
    .select('deviceId');
  return success(res, user, 'Device info updated');
};

/** PUT /api/users/me/fcm-token — register device for push notifications */
exports.updateFCMToken = async (req, res) => {
  const { fcmToken } = req.body;
  // Allow null/empty to clear the token on logout
  await User.findByIdAndUpdate(req.user._id, { fcmToken: fcmToken || null });
  return success(res, {}, 'FCM token updated');
};

/** DELETE /api/users/me — account deletion */
exports.deleteAccount = async (req, res) => {
  const { confirm } = req.body;
  if (confirm !== 'DELETE') return error(res, 'Type DELETE to confirm', 400);

  try {
    await permanentlyDeleteAccount(req.user);
  } catch (err) {
    if (err instanceof AccountDeletionError) {
      return error(res, err.message, err.statusCode);
    }
    throw err;
  }

  return success(res, {}, 'Account and app-stored personal data deleted');
};

/** POST /api/users/report/:userId */
exports.reportUser = async (req, res) => {
  const CallReport = require('../../models/CallReport');
  const { reason, description } = req.body;
  const reported = await User.findById(req.params.userId);
  if (!reported) return error(res, 'User not found', 404);
  const reasonMap = {
    'fake profile':              'fake_profile',
    'inappropriate behavior':    'inappropriate_content',
    'harassment':                'harassment',
    'scam':                      'scam',
    'other':                     'other',
  };
  const normalizedReason = reasonMap[(reason || '').toLowerCase()] || 'other';
  try {
    await CallReport.create({
      user: req.user._id,
      reportedUser: req.params.userId,
      call: null,
      reason: normalizedReason,
      description: description || '',
    });
  } catch (dbErr) {
    return error(res, 'Failed to submit report. Please try again.', 500);
  }
  return success(res, {}, 'Report submitted', 201);
};
