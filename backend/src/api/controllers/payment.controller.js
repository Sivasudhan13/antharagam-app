/**
 * Payment Controller — Razorpay coin purchase flow
 *
 * FIXES APPLIED:
 *   - createOrder: validates packageId exists before attempting Razorpay API call
 *   - createOrder: catches errors and returns clear message if credentials are placeholders
 *   - verifyPayment: proper error handling; re-fetch and sync coin balance after credit
 *   - webhook: skips signature verification in development when RAZORPAY_WEBHOOK_SECRET
 *     is a placeholder, processes event anyway (reconciliation safety net)
 *   - All handlers detect placeholder Razorpay credentials and return a user-friendly error
 *
 * POST /api/payments/create-order    → Razorpay order
 * POST /api/payments/verify          → verify + credit coins
 * POST /api/payments/webhook         → Razorpay webhook (reconciliation)
 * GET  /api/payments/packages        → available coin packages
 * GET  /api/payments/history         → purchase history
 */

const { createOrder, verifyPayment: razorpayVerify, handleWebhook, PACKAGES }
  = require('../../services/razorpay.service');
const User           = require('../../models/User');
const CoinTransaction = require('../../models/CoinTransaction');
const { success, error, paginated } = require('../../utils/apiResponse');
const crypto = require('crypto');

/** Returns true when Razorpay credentials are placeholder/missing */
const isRazorpayConfigured = () => {
  const keyId     = process.env.RAZORPAY_KEY_ID     || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!keyId || !keySecret) return false;
  // Detect obvious placeholders — key must look like a real key
  if (keyId.includes('xxxx') || keyId === 'your_razorpay_key') return false;
  if (keySecret.includes('your_') || keySecret === 'your_razorpay_secret') return false;
  return true;
};

/** GET /api/payments/packages — returns array with fields CoinWalletScreen expects */
exports.getPackages = async (req, res) => {
  const CoinPackage = require('../../models/CoinPackage');
  const { PACKAGES } = require('../../services/razorpay.service');
  let list = await CoinPackage.find({ isActive: true }).sort({ sortOrder: 1 });
  if (list.length === 0) {
    const seeds = Object.entries(PACKAGES).map(([packageId, pkg], i) => ({
      packageId,
      name: pkg.name,
      coins: pkg.coins,
      bonus: pkg.bonus,
      priceRupees: pkg.priceRupees,
      isActive: true,
      sortOrder: i,
      badge: packageId === 'pkg_120' ? 'POPULAR' : packageId === 'pkg_1000' ? 'RECOMMENDED' : '',
    }));
    for (const seed of seeds) {
      await CoinPackage.updateOne({ packageId: seed.packageId }, { $setOnInsert: seed }, { upsert: true });
    }
    list = await CoinPackage.find({ isActive: true }).sort({ sortOrder: 1 });
  }
  const result = list.map(p => ({
    packageId:   p.packageId,
    coins:       p.coins,
    bonus:       p.bonus,
    priceRupees: p.priceRupees,
    name:        p.name,
    badge:       p.badge,
  }));
  return success(res, result);
};

/** POST /api/payments/create-order  { packageId, phone, email } */
exports.createOrder = async (req, res) => {
  if (req.user.role !== 'male')
    return error(res, 'Only callers can purchase coins', 403);

  if (!isRazorpayConfigured())
    return error(res, 'Payment not configured. Contact support.', 503);

  const { packageId, phone, email } = req.body;
  if (!packageId) return error(res, 'packageId is required', 400);

  // Check package exists in DB (admin-managed) OR in the hardcoded fallback
  const CoinPackage = require('../../models/CoinPackage');
  const dbPkg = await CoinPackage.findOne({ packageId, isActive: true });
  if (!dbPkg && !PACKAGES[packageId]) return error(res, 'Invalid package. Please select a valid coin package.', 400);

  try {
    const result = await createOrder({ userId: req.user._id, packageId, phone, email });
    return success(res, result, 'Order created', 201);
  } catch (err) {
    console.error('[createOrder] Razorpay error:', err.message);
    return error(res, err.message || 'Failed to create payment order. Please try again.', 500);
  }
};

/** POST /api/payments/verify  { orderId, paymentId, signature } */
exports.verifyPayment = async (req, res) => {
  const { orderId, paymentId, signature } = req.body;
  if (!orderId || !paymentId || !signature)
    return error(res, 'orderId, paymentId, and signature are required', 400);

  if (!isRazorpayConfigured())
    return error(res, 'Payment not configured. Contact support.', 503);

  try {
    const result = await razorpayVerify({
      orderId, paymentId, signature,
      userId: req.user._id,
    });

    // Re-fetch to return fresh balance (razorpayService already saved atomically)
    const user = await User.findById(req.user._id).select('coinBalance');
    if (user && user.coinBalance !== result.balance) {
      user.coinBalance = result.balance;
      await user.save();
    }

    return success(res, {
      coins:   result.coins,
      balance: result.balance,
    }, 'Payment verified — coins credited');
  } catch (err) {
    console.error('[verifyPayment] error:', err.message);
    return error(res, err.message || 'Payment verification failed. Contact support.', 400);
  }
};

/** POST /api/payments/webhook  (Razorpay webhook — no auth middleware) */
exports.webhook = async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  if (!signature) return res.status(400).send('Missing signature');

  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  const isWebhookConfigured = webhookSecret &&
    !webhookSecret.includes('your_') &&
    webhookSecret !== 'your_webhook_secret';

  // In development with placeholder webhook secret, skip signature check and process event
  if (!isWebhookConfigured && process.env.NODE_ENV !== 'production') {
    try {
      let body = req.body;
      if (Buffer.isBuffer(body)) body = JSON.parse(body.toString());
      await handleWebhook(body, null, { skipSignature: true });
      return res.status(200).json({ status: 'ok' });
    } catch (err) {
      return res.status(400).json({ status: 'error', message: err.message });
    }
  }

  try {
    let body = req.body;
    if (Buffer.isBuffer(body)) body = JSON.parse(body.toString());
    await handleWebhook(body, signature);
    res.status(200).json({ status: 'ok' });
  } catch (err) {
    res.status(400).json({ status: 'error', message: err.message });
  }
};

/** GET /api/payments/history?page=1&limit=20 */
exports.getHistory = async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const filter = { user: req.user._id, type: 'purchase', paymentStatus: 'success' };

  const total = await CoinTransaction.countDocuments(filter);
  const txns  = await CoinTransaction.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit))
    .select('-razorpaySignature -__v');

  return paginated(res, txns, page, limit, total);
};

exports.getActiveOffers = async (req, res) => {
  const OfferCard = require('../../models/OfferCard');
  const now = new Date();
  const offers = await OfferCard.find({
    isActive: true,
    $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
  }).sort({ sortOrder: 1 });
  return success(res, offers);
};

/** GET /api/payments/rates — public, no auth — returns live coin & earn rates */
exports.getRates = async (req, res) => {
  const PlatformSettings = require('../../models/PlatformSettings');
  const settings = await PlatformSettings.getSingleton();
  return success(res, {
    audioCoinRate: settings.audioCoinRate,
    videoCoinRate: settings.videoCoinRate,
    audioEarnRate: settings.audioEarnRate,
    videoEarnRate: settings.videoEarnRate,
  });
};
