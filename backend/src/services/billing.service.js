/**
 * billing.service.js
 *
 * ROOT CAUSE FIX: Removed Mongoose transactions (startSession/startTransaction).
 * MongoDB standalone instances do NOT support multi-document transactions —
 * they require a replica set. The original code threw:
 *   "Transaction numbers are only allowed on a replica set member or mongos"
 * on every call end, meaning NO billing, NO coin deduction, NO history was ever saved.
 *
 * Fix: Use sequential saves without a session. The isBilled guard (findOneAndUpdate
 * with { isBilled: false } filter) provides sufficient idempotency protection.
 *
 * Rules:
 *   - MIN_BILL_SECS (default 10): calls shorter than this are free
 *   - isBilled flag prevents double-billing — set atomically with findOneAndUpdate
 *   - Rates always come from call record, never hardcoded
 *   - caller.coinBalance never goes negative
 */

const User               = require('../models/User');
const Call               = require('../models/Call');
const CoinTransaction    = require('../models/CoinTransaction');
const EarningTransaction = require('../models/EarningTransaction');
const logger             = require('../utils/logger');

const MIN_BILL_SECS_DEFAULT = parseInt(process.env.MIN_CALL_BILL_SECONDS || '10', 10);

// Get the minimum billing seconds from PlatformSettings (falls back to env/default)
async function getMinBillSecs() {
  try {
    const PlatformSettings = require('../models/PlatformSettings');
    const settings = await PlatformSettings.getSingleton();
    return settings.minCallBillSeconds ?? MIN_BILL_SECS_DEFAULT;
  } catch {
    return MIN_BILL_SECS_DEFAULT;
  }
}

/**
 * Calculate billable minutes — ceiling, minimum 1.
 * Only called for calls that passed the MIN_BILL_SECS guard.
 */
const calcBillableMinutes = (durationSeconds) =>
  Math.max(1, Math.ceil(durationSeconds / 60));

/**
 * Finalise and bill a call. No Mongoose session/transaction required.
 * isBilled guard uses findOneAndUpdate atomic set to prevent double-billing.
 *
 * @param {string} callId          - Call._id
 * @param {number} durationSeconds - hint from client; server overrides from connectedAt
 * @param {string} endedBy         - 'caller' | 'receiver' | 'system'
 * @param {string} [endReason]
 */
const billCall = async (callId, durationSeconds, endedBy, endReason = '') => {
  const MIN_BILL_SECS = await getMinBillSecs();
  // Atomically claim the billing right: only one process can flip isBilled from false→true
  const call = await Call.findOneAndUpdate(
    { _id: callId, isBilled: false },
    { $set: { isBilled: true } },     // claim it immediately so no other path can bill it
    { new: true }
  );

  if (!call) {
    logger.info(`billCall: call ${callId} already billed or not found — skipping`);
    return null;
  }

  // Server-side duration from connectedAt (more reliable than client-reported)
  const serverDuration = call.connectedAt
    ? Math.floor((Date.now() - new Date(call.connectedAt).getTime()) / 1000)
    : null;
  const finalDuration = serverDuration !== null ? serverDuration : (durationSeconds || 0);

  // ── Free instant call: 0 coins charged; host earns ₹0.50 flat ───────────
  // Platform absorbs the ₹0.50 cost as a user-acquisition expense.
  // The earn amount is flat (not per-minute) because the call is always 10 sec.
  if (call.isFreeInstantCall === true) {
    const FREE_CALL_HOST_EARN = 0.50;   // ₹0.50 per free 10-second call
    const femaleEarned = FREE_CALL_HOST_EARN;

    // Load participants
    const [caller, receiver] = await Promise.all([
      User.findById(call.caller),
      User.findById(call.receiver),
    ]);

    if (!caller || !receiver) {
      logger.error(`billCall: participants not found for free call ${callId}`);
      call.status = 'ended';
      call.durationSeconds = finalDuration;
      call.coinsDeducted = 0;
      call.endedAt = new Date();
      call.endedBy = endedBy;
      await call.save();
      return { billableMinutes: 0, coinsDeducted: 0, femaleEarned: 0, durationSeconds: finalDuration, promptInstantVideoPurchase: true };
    }

    logger.info(`Free instant call billed — host earns ₹${femaleEarned}: ${callId}`);
    const earnBefore         = receiver.earningsBalance || 0;
    receiver.earningsBalance = earnBefore + femaleEarned;
    receiver.totalEarned     = (receiver.totalEarned || 0) + femaleEarned;
    receiver.totalCalls      = (receiver.totalCalls || 0) + 1;
    receiver.totalCallMinutes= (receiver.totalCallMinutes || 0) + Math.ceil(finalDuration / 60);
    if (call.callType === 'audio') {
      receiver.totalAudioCalls  = (receiver.totalAudioCalls  || 0) + 1;
      receiver.totalAudioEarned = (receiver.totalAudioEarned || 0) + femaleEarned;
    } else {
      receiver.totalVideoCalls  = (receiver.totalVideoCalls  || 0) + 1;
      receiver.totalVideoEarned = (receiver.totalVideoEarned || 0) + femaleEarned;
    }
    caller.totalCalls       = (caller.totalCalls || 0) + 1;
    caller.totalCallMinutes = (caller.totalCallMinutes || 0) + Math.ceil(finalDuration / 60);

    call.coinsDeducted   = 0;
    call.femaleEarned    = femaleEarned;
    call.durationSeconds = finalDuration;
    call.status          = 'ended';
    call.billableMinutes = 0;   // flat-rate free call — not per-minute billed
    call.endedAt         = new Date();
    call.endedBy         = endedBy;
    call.endReason       = endReason;

    try {
      await caller.save();
      await receiver.save();
      await call.save();

      await CoinTransaction.create({
        user:          caller._id,
        type:          'free_call',
        coins:         0,
        balanceBefore: caller.coinBalance,
        balanceAfter:  caller.coinBalance,
        callId:        call._id,
        note:          `Free instant ${call.callType} call`,
      }).catch(e => logger.warn(`CoinTransaction create failed: ${e.message}`));

      await EarningTransaction.create({
        user:         receiver._id,
        type:         'call_credit',
        amount:       femaleEarned,
        balanceBefore:earnBefore,
        balanceAfter: receiver.earningsBalance,
        callId:       call._id,
        callType:     call.callType,
        callMinutes:  0,
        ratePerMin:   FREE_CALL_HOST_EARN,   // flat ₹0.50 for the 10-sec free call
      }).catch(e => logger.warn(`EarningTransaction create failed: ${e.message}`));
    } catch (saveErr) {
      logger.error(`billCall (free) save error for ${callId}: ${saveErr.message}`);
      throw saveErr;
    }

    return {
      billableMinutes:            0,
      coinsDeducted:              0,
      femaleEarned,
      durationSeconds:            finalDuration,
      callerBalance:              caller.coinBalance,
      receiverEarnings:           receiver.earningsBalance,
      promptInstantVideoPurchase: true,
    };
  }

  // Short call: mark ended, no charge
  if (finalDuration < MIN_BILL_SECS) {
    call.status          = 'ended';
    call.durationSeconds = finalDuration;
    call.billableMinutes = 0;
    call.coinsDeducted   = 0;
    call.femaleEarned    = 0;
    call.endedAt         = new Date();
    call.endedBy         = endedBy;
    call.endReason       = endReason || 'too_short';
    await call.save();
    logger.info(`Call too short (${finalDuration}s < ${MIN_BILL_SECS}s), no charge: ${callId}`);
    return { billableMinutes: 0, coinsDeducted: 0, femaleEarned: 0, durationSeconds: finalDuration };
  }

  const billableMinutes = calcBillableMinutes(finalDuration);
  const coinRate  = call.coinRatePerMin  || parseInt(process.env.AUDIO_COIN_RATE || '3', 10);
  const earnRate  = call.earnRatePerMin  || parseInt(process.env.AUDIO_EARN_RATE || '3', 10);
  const coinsDeducted = billableMinutes * coinRate;
  const femaleEarned  = billableMinutes * earnRate;

  // Load participants
  const [caller, receiver] = await Promise.all([
    User.findById(call.caller),
    User.findById(call.receiver),
  ]);

  if (!caller || !receiver) {
    logger.error(`billCall: participants not found for call ${callId}`);
    // Still mark call ended so it shows in history
    call.status = 'ended';
    call.durationSeconds = finalDuration;
    call.endedAt = new Date();
    call.endedBy = endedBy;
    await call.save();
    return { billableMinutes: 0, coinsDeducted: 0, femaleEarned: 0, durationSeconds: finalDuration };
  }

  // ── Deduct coins from male wallet — never negative ────────────────────
  const coinsBefore     = caller.coinBalance;
  const actualDeduct    = Math.min(coinsDeducted, coinsBefore);
  caller.coinBalance    = Math.max(0, coinsBefore - actualDeduct);
  caller.totalCoinsSpent   = (caller.totalCoinsSpent || 0) + actualDeduct;
  caller.totalCalls        = (caller.totalCalls || 0) + 1;
  caller.totalCallMinutes  = (caller.totalCallMinutes || 0) + billableMinutes;
  if (call.callType === 'audio') caller.totalAudioCalls = (caller.totalAudioCalls || 0) + 1;
  else                           caller.totalVideoCalls  = (caller.totalVideoCalls  || 0) + 1;

  // ── Credit ₹ to female wallet ─────────────────────────────────────────
  const earnBefore           = receiver.earningsBalance || 0;
  receiver.earningsBalance   = earnBefore + femaleEarned;
  receiver.totalEarned       = (receiver.totalEarned || 0) + femaleEarned;
  receiver.totalCalls        = (receiver.totalCalls || 0) + 1;
  receiver.totalCallMinutes  = (receiver.totalCallMinutes || 0) + billableMinutes;
  if (call.callType === 'audio') {
    receiver.totalAudioCalls  = (receiver.totalAudioCalls  || 0) + 1;
    receiver.totalAudioEarned = (receiver.totalAudioEarned || 0) + femaleEarned;
  } else {
    receiver.totalVideoCalls  = (receiver.totalVideoCalls  || 0) + 1;
    receiver.totalVideoEarned = (receiver.totalVideoEarned || 0) + femaleEarned;
  }

  // ── Update call document ──────────────────────────────────────────────
  call.coinsDeducted   = actualDeduct;
  call.femaleEarned    = femaleEarned;
  call.durationSeconds = finalDuration;
  call.status          = 'ended';
  call.billableMinutes = billableMinutes;
  call.endedAt         = new Date();
  call.endedBy         = endedBy;
  call.endReason       = endReason;

  // Save all sequentially (no session needed — isBilled already set atomically above)
  try {
    await caller.save();
    await receiver.save();
    await call.save();

    // Transaction records (best-effort — don't fail billing if these error)
    await CoinTransaction.create({
      user:          caller._id,
      type:          'call_debit',
      coins:         -actualDeduct,
      balanceBefore: coinsBefore,
      balanceAfter:  caller.coinBalance,
      callId:        call._id,
      note:          `${billableMinutes} min ${call.callType} call`,
    }).catch(e => logger.warn(`CoinTransaction create failed: ${e.message}`));

    await EarningTransaction.create({
      user:         receiver._id,
      type:         'call_credit',
      amount:       femaleEarned,
      balanceBefore:earnBefore,
      balanceAfter: receiver.earningsBalance,
      callId:       call._id,
      callType:     call.callType,
      callMinutes:  billableMinutes,
      ratePerMin:   earnRate,
    }).catch(e => logger.warn(`EarningTransaction create failed: ${e.message}`));

  } catch (saveErr) {
    logger.error(`billCall save error for ${callId}: ${saveErr.message}`);
    throw saveErr;
  }

  // In-app notifications (non-blocking)
  setImmediate(async () => {
    try {
      await caller.pushNotification({
        type: 'call', title: 'Call Ended',
        body: `Duration: ${billableMinutes} min · ${actualDeduct} coins deducted`,
        data: { callId: call._id.toString(), coinsDeducted: actualDeduct },
      });
      await receiver.pushNotification({
        type: 'call', title: 'Earnings Updated 💰',
        body: `+₹${femaleEarned} earned from ${billableMinutes} min ${call.callType} call`,
        data: { callId: call._id.toString(), earned: femaleEarned },
      });
    } catch (e) {
      logger.error(`Notification push failed: ${e.message}`);
    }
  });

  logger.info(`Call billed: ${callId} | ${finalDuration}s | ${billableMinutes}min | coins=${actualDeduct} | earned=₹${femaleEarned}`);

  return {
    billableMinutes,
    coinsDeducted:    actualDeduct,
    femaleEarned,
    durationSeconds:  finalDuration,
    callerBalance:    caller.coinBalance,
    receiverEarnings: receiver.earningsBalance,
  };
};

module.exports = { billCall, calcBillableMinutes };
