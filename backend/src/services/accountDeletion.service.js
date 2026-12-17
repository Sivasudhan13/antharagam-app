const mongoose = require('mongoose');
const User = require('../models/User');
const Call = require('../models/Call');
const CallReport = require('../models/CallReport');
const CoinTransaction = require('../models/CoinTransaction');
const EarningTransaction = require('../models/EarningTransaction');
const Feedback = require('../models/Feedback');
const GiftTransaction = require('../models/GiftTransaction');
const OTP = require('../models/OTP');
const Withdrawal = require('../models/Withdrawal');
const Advertisement = require('../models/Advertisement');
const InstructionVideo = require('../models/InstructionVideo');
const googleAuth = require('./googleAuth.service');
const s3Service = require('./s3.service');
const { disconnectUser } = require('../socket/socketManager');
const logger = require('../utils/logger');

class AccountDeletionError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = 'AccountDeletionError';
    this.statusCode = statusCode;
  }
}

async function deleteAccount(user) {
  const userId = user._id;
  const activeCall = await Call.exists({
    $or: [{ caller: userId }, { receiver: userId }],
    status: { $in: ['initiated', 'ringing', 'connected'] },
  });
  if (activeCall) {
    throw new AccountDeletionError(
      'End your active call before deleting your account.',
      409,
    );
  }

  const pendingWithdrawal = await Withdrawal.exists({
    user: userId,
    status: { $in: ['requested', 'under_review', 'processing'] },
  });
  if (pendingWithdrawal) {
    throw new AccountDeletionError(
      'A withdrawal is still being processed. Contact support to complete or cancel it before deleting your account.',
      409,
    );
  }

  let fileKeys;
  try {
    fileKeys = s3Service.getUserFileKeys(user);
  } catch {
    logger.error('Account deletion blocked because stored media paths could not be verified');
    throw new AccountDeletionError(
      'Some uploaded account media could not be safely located for deletion. Contact support before retrying.',
      503,
    );
  }

  try {
    await googleAuth.deleteFirebaseUser(user.googleId);
  } catch {
    logger.error('Account deletion could not remove the linked Firebase identity');
    throw new AccountDeletionError(
      'The linked sign-in account could not be removed. Your account data was not deleted; contact support or retry later.',
      503,
    );
  }

  try {
    await s3Service.deleteUserFiles(fileKeys);
  } catch {
    logger.error('Account deletion could not remove all user media from object storage');
    throw new AccountDeletionError(
      'Uploaded account media could not be deleted. Your account data was not deleted; contact support or retry later.',
      503,
    );
  }

  const anonymousId = new mongoose.Types.ObjectId();

  await OTP.deleteOne({ phone: user.phone });
  await Call.deleteMany({
    $or: [{ caller: userId }, { receiver: userId }],
  });
  await CallReport.updateMany(
    { user: userId },
    { $set: { user: anonymousId, description: '', call: null } },
  );
  await CallReport.updateMany(
    { reportedUser: userId },
    { $set: { reportedUser: anonymousId, description: '', call: null } },
  );
  await Feedback.deleteMany({ user: userId });
  await CoinTransaction.updateMany(
    { user: userId },
    {
      $set: { user: anonymousId },
      $unset: { phone: 1, email: 1, note: 1, callId: 1 },
    },
  );
  await CoinTransaction.updateMany(
    { adminRef: userId },
    { $set: { adminRef: anonymousId } },
  );
  await EarningTransaction.updateMany(
    { user: userId },
    { $set: { user: anonymousId }, $unset: { note: 1, callId: 1 } },
  );
  await EarningTransaction.updateMany(
    { adminRef: userId },
    { $set: { adminRef: anonymousId } },
  );
  await Withdrawal.updateMany(
    { user: userId },
    {
      $set: { user: anonymousId },
      $unset: { bankSnapshot: 1, adminNote: 1, rejectionReason: 1 },
    },
  );
  await Withdrawal.updateMany(
    { reviewedBy: userId },
    { $set: { reviewedBy: anonymousId } },
  );
  await GiftTransaction.updateMany(
    { sender: userId },
    { $set: { sender: anonymousId }, $unset: { call: 1 } },
  );
  await GiftTransaction.updateMany(
    { receiver: userId },
    { $set: { receiver: anonymousId }, $unset: { call: 1 } },
  );
  await Advertisement.updateMany(
    { uniqueViewers: userId },
    { $pull: { uniqueViewers: userId } },
  );
  await InstructionVideo.updateMany(
    { uniqueViewers: userId },
    { $pull: { uniqueViewers: userId } },
  );
  await User.updateMany(
    { _id: { $ne: userId }, $or: [{ blockedUsers: userId }, { favourites: userId }] },
    { $pull: { blockedUsers: userId, favourites: userId } },
  );
  await User.updateMany(
    { _id: { $ne: userId }, adminVerifiedBy: userId },
    { $unset: { adminVerifiedBy: 1 } },
  );

  disconnectUser(userId);
  const result = await User.deleteOne({ _id: userId });
  if (result.deletedCount !== 1) {
    throw new Error('Account deletion did not remove the user record');
  }
}

module.exports = { deleteAccount, AccountDeletionError };
