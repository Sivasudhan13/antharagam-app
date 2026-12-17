/**
 * Earnings & Withdrawal Controller — female only
 *
 * GET  /api/earnings/overview
 * GET  /api/earnings/history
 * POST /api/earnings/withdraw
 * GET  /api/earnings/withdrawals
 * GET  /api/earnings/withdrawals/:id
 * POST /api/earnings/bank-details
 * GET  /api/earnings/bank-details
 */

const User                = require('../../models/User');
const EarningTransaction  = require('../../models/EarningTransaction');
const Withdrawal          = require('../../models/Withdrawal');
const { success, error, paginated } = require('../../utils/apiResponse');
const { TDS_RATE, MIN_WITHDRAWAL } = require('../../config/constants');

/** GET /api/earnings/overview */
exports.getOverview = async (req, res) => {
  const u = req.user;
  // Read live rates from PlatformSettings (falls back to env)
  const PlatformSettings = require('../../models/PlatformSettings');
  const settings = await PlatformSettings.getSingleton();
  return success(res, {
    totalEarned:      u.totalEarned,
    earningsBalance:  u.earningsBalance,
    pendingBalance:   u.pendingBalance,
    totalAudioEarned: u.totalAudioEarned,
    totalVideoEarned: u.totalVideoEarned,
    totalCalls:       u.totalCalls,
    totalCallMinutes: u.totalCallMinutes,
    audioRate:        settings.audioEarnRate,
    videoRate:        settings.videoEarnRate,
    audioCoinRate:    settings.audioCoinRate,
    videoCoinRate:    settings.videoCoinRate,
    availability:     u.availability,
  });
};

/** GET /api/earnings/history?page=1&limit=20&type=all */
exports.getHistory = async (req, res) => {
  const { page = 1, limit = 20, type } = req.query;
  const filter = { user: req.user._id };
  if (type && type !== 'all') filter.type = type;

  const total = await EarningTransaction.countDocuments(filter);
  const txns  = await EarningTransaction.find(filter)
    .populate('callId', 'callType durationSeconds')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return paginated(res, txns, page, limit, total);
};

/** POST /api/earnings/withdraw  { amount } */
exports.requestWithdrawal = async (req, res) => {
  const { amount } = req.body;
  const amountNum  = parseFloat(amount);

  if (isNaN(amountNum) || amountNum < MIN_WITHDRAWAL)
    return error(res, `Minimum withdrawal is ₹${MIN_WITHDRAWAL}`, 400);

  const user = await User.findById(req.user._id);
  if (amountNum > user.earningsBalance)
    return error(res, 'Amount exceeds available balance', 400);

  if (!user.bankDetails?.accountHolderName)
    return error(res, 'Please add bank details before withdrawing', 400);

  // Check no pending withdrawal
  const pending = await Withdrawal.findOne({ user: user._id, status: { $in: ['requested', 'under_review', 'processing'] } });
  if (pending) return error(res, 'You already have a pending withdrawal request', 409);

  const tdsAmount = parseFloat((amountNum * TDS_RATE).toFixed(2));
  const netAmount = parseFloat((amountNum - tdsAmount).toFixed(2));

  // Atomically deduct balance — guard prevents over-withdrawal and concurrent requests
  const updatedUser = await User.findOneAndUpdate(
    { _id: req.user._id, earningsBalance: { $gte: amountNum } },
    { $inc: { earningsBalance: -amountNum, pendingBalance: amountNum } },
    { new: true }
  );
  if (!updatedUser) return error(res, 'Insufficient balance or concurrent request detected', 400);

  try {
    const withdrawal = await Withdrawal.create({
      user:            updatedUser._id,
      requestedAmount: amountNum,
      tdsAmount,
      netAmount,
      bankSnapshot: {
        accountHolderName: updatedUser.bankDetails.accountHolderName,
        bankName:          updatedUser.bankDetails.bankName,
        maskedAccount:     updatedUser.bankDetails.accountNumber?.slice(-4).padStart(updatedUser.bankDetails.accountNumber.length, '•'),
        ifscCode:          updatedUser.bankDetails.ifscCode,
        upiId:             updatedUser.bankDetails.upiId,
      },
    });

    // Earning transaction
    const earnTxn = new EarningTransaction({
      user:          updatedUser._id,
      type:          'withdrawal',
      amount:        -amountNum,
      balanceBefore: updatedUser.earningsBalance + amountNum,
      balanceAfter:  updatedUser.earningsBalance,
      withdrawalId:  withdrawal._id,
      note:          `Withdrawal request #${withdrawal.refId}`,
    });
    await earnTxn.save();

    // Notification
    setImmediate(() =>
      updatedUser.pushNotification({
        type:  'withdrawal',
        title: 'Withdrawal Request Submitted 🏦',
        body:  `₹${netAmount} (after TDS) will be processed within 24 hours.`,
        data:  { withdrawalId: withdrawal._id.toString(), refId: withdrawal.refId },
      })
    );

    return success(res, {
      withdrawal,
      newBalance: updatedUser.earningsBalance,
    }, 'Withdrawal request submitted', 201);

  } catch (err) {
    // Roll back the balance deduction if document creation failed
    await User.findByIdAndUpdate(updatedUser._id, {
      $inc: { earningsBalance: amountNum, pendingBalance: -amountNum },
    }).catch(() => {});
    throw err;
  }
};

/** GET /api/earnings/withdrawals */
exports.getWithdrawals = async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const filter = { user: req.user._id };

  const total = await Withdrawal.countDocuments(filter);
  const list  = await Withdrawal.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return paginated(res, list, page, limit, total);
};

/** GET /api/earnings/withdrawals/:id */
exports.getWithdrawal = async (req, res) => {
  const w = await Withdrawal.findOne({ _id: req.params.id, user: req.user._id });
  if (!w) return error(res, 'Withdrawal not found', 404);
  return success(res, w);
};

/** POST /api/earnings/bank-details */
exports.saveBankDetails = async (req, res) => {
  const {
    accountHolderName, bankName, accountNumber, ifscCode,
    branchName, branchLocation, accountType, panNumber, upiId,
  } = req.body;

  const user = await User.findByIdAndUpdate(
    req.user._id,
    {
      bankDetails: {
        accountHolderName, bankName, accountNumber, ifscCode,
        branchName, branchLocation, accountType, panNumber, upiId,
        isVerified: false,
      },
    },
    { new: true, runValidators: true }
  ).select('bankDetails');

  return success(res, user.bankDetails, 'Bank details saved');
};

/** GET /api/earnings/bank-details */
exports.getBankDetails = async (req, res) => {
  const user = await User.findById(req.user._id).select('bankDetails');
  if (!user.bankDetails) return error(res, 'No bank details found', 404);
  // Mask account number
  const bd = user.bankDetails.toObject();
  if (bd.accountNumber) {
    bd.accountNumber = bd.accountNumber.slice(-4).padStart(bd.accountNumber.length, '•');
  }
  return success(res, bd);
};
