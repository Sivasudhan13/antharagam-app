/**
 * Razorpay Service
 *
 * Coin packages (updated pricing):
 *   pkg_trial    →   40 coins    ₹19  (orig ₹69)
 *   pkg_mini     →  120 coins    ₹49  (orig ₹179)
 *   pkg_starter  →  270 coins    ₹99  (orig ₹340)
 *   pkg_super    →  700 coins   ₹199  (orig ₹500)
 *   pkg_mega     → 1500 coins   ₹399  (orig ₹1299)
 *   pkg_premium  → 2400 coins   ₹699  (orig ₹1799)
 *   pkg_saver    → 4500 coins  ₹1199  (orig ₹2399)
 *   pkg_ultimate →11500 coins  ₹2999  (orig ₹4999)
 *
 * Flow:
 *   1. createOrder   → returns orderId, amount
 *   2. client pays via Razorpay Checkout
 *   3. verifyPayment → validates signature → credits coins atomically
 */

const Razorpay  = require('razorpay');
const crypto    = require('crypto');
const mongoose  = require('mongoose');
const User      = require('../models/User');
const CoinTransaction = require('../models/CoinTransaction');
const logger    = require('../utils/logger');

const razorpay = new Razorpay({
  key_id:     process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const PACKAGES = {
  pkg_trial:    { coins: 40,    bonus: 0, priceRupees: 19,   originalPrice: 69,   name: 'Trial Pack' },
  pkg_mini:     { coins: 120,   bonus: 0, priceRupees: 49,   originalPrice: 179,  name: 'Mini Pack' },
  pkg_starter:  { coins: 270,   bonus: 0, priceRupees: 99,   originalPrice: 340,  name: 'Starter Pack' },
  pkg_super:    { coins: 700,   bonus: 0, priceRupees: 199,  originalPrice: 500,  name: 'Super Special' },
  pkg_mega:     { coins: 1500,  bonus: 0, priceRupees: 399,  originalPrice: 1299, name: 'Mega Coin Offer' },
  pkg_premium:  { coins: 2400,  bonus: 0, priceRupees: 699,  originalPrice: 1799, name: 'Premium' },
  pkg_saver:    { coins: 4500,  bonus: 0, priceRupees: 1199, originalPrice: 2399, name: 'Super Saver' },
  pkg_ultimate: { coins: 11500, bonus: 0, priceRupees: 2999, originalPrice: 4999, name: 'Ultimate' },
};

/** Step 1: Create Razorpay order */
const createOrder = async ({ userId, packageId, phone, email }) => {
  const CoinPackage = require('../models/CoinPackage');
  let pkg = await CoinPackage.findOne({ packageId, isActive: true });
  if (!pkg) {
    pkg = PACKAGES[packageId];
  }
  if (!pkg) throw new Error('Invalid package');

  const order = await razorpay.orders.create({
    amount:   pkg.priceRupees * 100,   // paise
    currency: 'INR',
    receipt:  `rcpt_${userId}_${Date.now()}`,
    notes:    { userId, packageId, phone, email },
  });

  // Create a pending transaction record
  await CoinTransaction.create({
    user:            userId,
    type:            'purchase',
    coins:           pkg.coins + pkg.bonus,
    bonusCoins:      pkg.bonus,
    balanceBefore:   -1,   // will be filled on verify
    balanceAfter:    -1,
    razorpayOrderId: order.id,
    amountPaid:      pkg.priceRupees,
    packageId,
    packageName:     pkg.name,
    paymentStatus:   'pending',
    phone,
    email,
  });

  return { orderId: order.id, amount: order.amount, currency: order.currency, package: pkg };
};

/** Step 2: Verify signature + credit coins atomically */
const verifyPayment = async ({ orderId, paymentId, signature, userId }) => {
  // 1. Validate Razorpay signature
  const expectedSig = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  if (expectedSig !== signature) {
    throw new Error('Payment signature verification failed');
  }

  // 2. Find the pending transaction — use findOneAndUpdate to atomically claim it
  // (prevents double-credit without requiring a Mongoose session/replica set)
  const txn = await CoinTransaction.findOneAndUpdate(
    { razorpayOrderId: orderId, paymentStatus: 'pending' },
    { $set: { paymentStatus: 'processing' } },
    { new: true }
  );
  if (!txn) throw new Error('Order not found or already processed');

  try {
    // 3. Credit coins — no session needed (findOneAndUpdate above is the atomic guard)
    const user = await User.findById(userId);
    if (!user) throw new Error('User not found');

    const before = user.coinBalance;
    user.coinBalance += txn.coins;

    txn.balanceBefore     = before;
    txn.balanceAfter      = user.coinBalance;
    txn.razorpayPaymentId = paymentId;
    txn.razorpaySignature = signature;
    txn.paymentStatus     = 'success';

    await user.save();
    await txn.save();

    // In-app notification (best-effort)
    user.pushNotification({
      type:  'payment',
      title: 'Coins Credited! 🪙',
      body:  `${txn.coins} coins added to your wallet. Balance: ${user.coinBalance}`,
      data:  { packageId: txn.packageId, coins: txn.coins },
    }).catch(() => {});

    logger.info(`Coins credited: user=${userId} coins=${txn.coins} orderId=${orderId}`);
    return { coins: txn.coins, balance: user.coinBalance, transactionId: txn._id };
  } catch (err) {
    // Mark failed so user can retry
    await CoinTransaction.findOneAndUpdate(
      { razorpayOrderId: orderId },
      { $set: { paymentStatus: 'failed' } }
    );
    throw err;
  }
};

/** Webhook handler — reconciliation fallback */
const handleWebhook = async (body, signature, options = {}) => {
  if (!options.skipSignature) {
    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(JSON.stringify(body))
      .digest('hex');

    if (expectedSig !== signature) {
      throw new Error('Invalid webhook signature');
    }
  }

  if (body.event === 'payment.captured') {
    const { order_id, id: payment_id } = body.payload.payment.entity;
    // Check if already processed
    const txn = await CoinTransaction.findOne({ razorpayOrderId: order_id });
    if (txn && txn.paymentStatus === 'pending') {
      logger.warn(`Webhook reconciliation needed for orderId=${order_id}`);
      // Webhook-based credit if client never called verifyPayment
      const user = await User.findById(txn.user);
      if (user) {
        user.coinBalance += txn.coins;
        txn.balanceBefore    = user.coinBalance - txn.coins;
        txn.balanceAfter     = user.coinBalance;
        txn.razorpayPaymentId= payment_id;
        txn.paymentStatus    = 'success';
        await user.save();
        await txn.save();
        logger.info(`Webhook credited coins for orderId=${order_id}`);
      }
    }
  }
};

module.exports = { createOrder, verifyPayment, handleWebhook, PACKAGES };
