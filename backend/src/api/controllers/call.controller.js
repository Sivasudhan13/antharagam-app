/**
 * Call Controller
 *
 * FIXES APPLIED:
 *   - endCall: emits call_ended to BOTH caller.socketId AND receiver.socketId after billing,
 *     with callerBalance and receiverEarnings in the summary
 *   - endCall: also emits call_billed_${callId} to both sides
 *   - endCall: summary includes finalDuration from billing result (server-side)
 *   - getCallHistory: select now includes connectedAt and endedAt fields
 *
 * POST /api/calls/initiate       — male initiates a call
 * POST /api/calls/:callId/accept — female accepts
 * POST /api/calls/:callId/reject — female rejects
 * POST /api/calls/:callId/end    — either party ends
 * GET  /api/calls/history        — paginated call history
 * GET  /api/calls/random         — random match (male)
 * GET  /api/calls/:callId        — call detail
 */

const { v4: uuidv4 }             = require('uuid');
const User                       = require('../../models/User');
const Call                       = require('../../models/Call');
const { generateCallTokens }     = require('../../services/agora.service');
const { billCall }               = require('../../services/billing.service');
const { success, error, paginated } = require('../../utils/apiResponse');
const { getIO }                  = require('../../socket/socketManager');
const { COIN_RATES, EARN_RATES } = require('../../config/constants');
const { notifyUser }             = require('../../services/pushNotification.service');
const GiftType        = require('../../models/GiftType');
const GiftTransaction = require('../../models/GiftTransaction');

/** POST /api/calls/initiate  { receiverId, callType } */
exports.initiateCall = async (req, res) => {
  const { receiverId, callType = 'audio' } = req.body;

  if (req.user.role !== 'male') return error(res, 'Only callers can initiate', 403);
  if (!['audio', 'video'].includes(callType)) return error(res, 'Invalid call type', 400);

  // Verify receiver
  const receiver = await User.findOne({
    _id:                receiverId,
    role:               'female',
    status:             'active',
    verificationStatus: 'approved',
  });
  if (!receiver) return error(res, 'Creator not available', 404);

  // Check availability
  const avail = callType === 'audio'
    ? receiver.availability.audioEnabled
    : receiver.availability.videoEnabled;
  if (!avail) return error(res, `Creator has disabled ${callType} calls`, 409);

  // Check receiver not already on a call
  if (receiver.onCall) return error(res, 'Creator is already on a call', 409);

  if (receiver.callStatus === 'on_call' || receiver.callStatus === 'inactive' || receiver.callStatus === 'offline') {
    return error(res, `Creator is currently ${receiver.callStatus === 'on_call' ? 'on a call' : receiver.callStatus}`, 409);
  }

  // Check caller not blocked
  if (receiver.blockedUsers?.includes(req.user._id))
    return error(res, 'Unable to call this user', 403);

  const PlatformSettings = require('../../models/PlatformSettings');
  const platformSettings = await PlatformSettings.getSingleton();
  const liveCoinRate = callType === 'audio' ? platformSettings.audioCoinRate : platformSettings.videoCoinRate;
  const liveEarnRate = callType === 'audio' ? platformSettings.audioEarnRate : platformSettings.videoEarnRate;

  // Check male coin balance for at least 1 minute
  const minCoinsNeeded = liveCoinRate;
  if (req.user.coinBalance < minCoinsNeeded)
    return error(res, `Insufficient coins. Need at least ${minCoinsNeeded} coins.`, 402);

  // Generate Agora tokens
  const callId  = uuidv4();
  const tokens  = generateCallTokens(callId);

  const call = await Call.create({
    caller:          req.user._id,
    receiver:        receiverId,
    callType,
    callId,
    agoraChannel:       tokens.channelName,
    agoraCallerToken:   tokens.callerToken,
    agoraReceiverToken: tokens.receiverToken,
    agoraCallerUid:     tokens.callerUid,
    agoraReceiverUid:   tokens.receiverUid,
    ringingAt:          new Date(),
    status:             'ringing',
    coinRatePerMin:     liveCoinRate,
    earnRatePerMin:     liveEarnRate,
  });

  // Push socket event to receiver
  const io = getIO();
  await User.findByIdAndUpdate(receiverId, { onCall: true, callStatus: 'on_call' });
  if (receiver.socketId) {
    io.to(receiver.socketId).emit('incoming_call', {
      callId:      call._id,
      agoraCallId: callId,
      callType,
      callerName:  req.user.name,
      callerAvatar:req.user.avatar,
      coinRate:    liveCoinRate,
      earnRate:    liveEarnRate,
      receiverToken: tokens.receiverToken,
      appId:         tokens.appId,
      channelName:   tokens.channelName,
      callerUid:     tokens.callerUid,
      receiverUid:   tokens.receiverUid,
    });
  }

  // In-app + FCM notification to receiver
  setImmediate(() => notifyUser(receiverId, {
    type: 'call',
    title: 'Incoming Call 📞',
    body: `${req.user.name} is calling you`,
    data: { type: 'incoming_call', callId: call._id.toString(), callType, callerName: req.user.name, callerAvatar: req.user.avatar || '' },
  }));

  io.emit('creator_status_changed', { userId: receiverId.toString(), callStatus: 'on_call' });

  return success(res, {
    callId:       call._id,
    agoraCallId:  callId,
    channelName:  tokens.channelName,
    callerToken:  tokens.callerToken,
    receiverToken:tokens.receiverToken,
    appId:        tokens.appId,
    callerUid:    tokens.callerUid,
    receiverUid:  tokens.receiverUid,
    coinRate:     liveCoinRate,
    earnRate:     liveEarnRate,
  }, 'Call initiated', 201);
};

/** POST /api/calls/:callId/accept */
exports.acceptCall = async (req, res) => {
  const call = await Call.findById(req.params.callId);
  if (!call || call.status !== 'ringing')
    return error(res, 'Call no longer available', 404);

  if (call.receiver.toString() !== req.user._id.toString())
    return error(res, 'Not your call', 403);

  call.status      = 'connected';
  call.connectedAt = new Date();
  await call.save();

  await User.findByIdAndUpdate(call.receiver, { onCall: true, callStatus: 'on_call' });

  // Notify caller via socket
  const caller = await User.findById(call.caller).select('socketId');
  const io = getIO();
  if (caller?.socketId) {
    io.to(caller.socketId).emit('call_accepted', {
      callId:      call._id,
      connectedAt: call.connectedAt,
    });
  }
  getIO().emit('creator_status_changed', { userId: call.receiver.toString(), callStatus: 'on_call' });

  return success(res, {
    callId:          call._id,
    channelName:     call.agoraChannel,
    receiverToken:   call.agoraReceiverToken,
    appId:           process.env.AGORA_APP_ID,
    receiverUid:     call.agoraReceiverUid ?? 2,
    callerUid:       call.agoraCallerUid   ?? 1,
    coinRate:        call.coinRatePerMin,
    earnRate:        call.earnRatePerMin,
  }, 'Call accepted');
};

/** POST /api/calls/:callId/reject */
exports.rejectCall = async (req, res) => {
  const call = await Call.findById(req.params.callId);
  if (!call || !['ringing', 'initiated'].includes(call.status))
    return error(res, 'Call not found', 404);

  call.status  = 'rejected';
  call.endedAt = new Date();
  call.endedBy = 'receiver';
  await call.save();

  await User.findByIdAndUpdate(call.receiver, { onCall: false, callStatus: 'available' });

  const caller = await User.findById(call.caller).select('socketId');
  const io = getIO();
  if (caller?.socketId) {
    io.to(caller.socketId).emit('call_rejected', { callId: call._id });
  }
  getIO().emit('creator_status_changed', { userId: call.receiver.toString(), callStatus: 'available' });

  // Missed-call FCM push to the caller
  setImmediate(() => notifyUser(call.caller, {
    type: 'call',
    title: 'Missed Call 📱',
    body: `You missed a ${call.callType} call`,
    data: { type: 'missed_call', callId: call._id.toString() },
  }));

  return success(res, {}, 'Call rejected');
};

/** POST /api/calls/:callId/end  { durationSeconds } */
exports.endCall = async (req, res) => {
  const { durationSeconds = 0 } = req.body;
  const call = await Call.findById(req.params.callId);
  if (!call) return error(res, 'Call not found', 404);

  if (call.isBilled || call.status === 'ended')
    return success(res, {}, 'Call already ended');

  const endedBy = call.caller.toString() === req.user._id.toString() ? 'caller' : 'receiver';

  // Always attempt billing — billCall uses server-side connectedAt timestamp for duration.
  // Do NOT guard on durationSeconds > 0: when the frontend sends 0 (early disconnect),
  // the billing service computes real duration from connectedAt and bills correctly.
  if (call.status === 'connected' || call.status === 'ringing') {
    const billing = await billCall(call._id, durationSeconds, endedBy);

    // Notify both sides via socket
    const io = getIO();
    const [caller, receiver] = await Promise.all([
      User.findById(call.caller).select('socketId'),
      User.findById(call.receiver).select('socketId'),
    ]);
    await Promise.all([
      User.findByIdAndUpdate(call.caller,   { onCall: false, callStatus: 'available' }),
      User.findByIdAndUpdate(call.receiver, { onCall: false, callStatus: 'available' }),
    ]);
    const finalDuration = billing?.durationSeconds ?? durationSeconds;
    const summary = {
      callId:            call._id,
      durationSeconds:   finalDuration,
      coinsDeducted:     billing?.coinsDeducted   ?? 0,
      femaleEarned:      billing?.femaleEarned    ?? 0,
      callerBalance:     billing?.callerBalance   ?? 0,
      receiverEarnings:  billing?.receiverEarnings ?? 0,
      promptInstantVideoPurchase: billing?.promptInstantVideoPurchase ?? false,
    };
    io.emit('creator_status_changed', { userId: call.caller.toString(),   callStatus: 'available' });
    io.emit('creator_status_changed', { userId: call.receiver.toString(), callStatus: 'available' });
    if (caller?.socketId)   io.to(caller.socketId).emit('call_ended', summary);
    if (receiver?.socketId) io.to(receiver.socketId).emit('call_ended', summary);
    // Also emit call_billed_<callId> so both sides can confirm billing
    const billedEvent = `call_billed_${call._id}`;
    if (caller?.socketId)   io.to(caller.socketId).emit(billedEvent, summary);
    if (receiver?.socketId) io.to(receiver.socketId).emit(billedEvent, summary);

    return success(res, billing, 'Call ended and billed');
  }

  // Not connected — just mark ended
  call.status  = 'ended';
  call.endedAt = new Date();
  call.endedBy = endedBy;
  await call.save();
  await Promise.all([
    User.findByIdAndUpdate(call.caller,   { onCall: false, callStatus: 'available' }),
    User.findByIdAndUpdate(call.receiver, { onCall: false, callStatus: 'available' }),
  ]);
  return success(res, {}, 'Call ended');
};

/** GET /api/calls/pending — poll for incoming calls (female) */
exports.getPendingCall = async (req, res) => {
  const call = await Call.findOne({
    receiver: req.user._id,
    status: 'ringing',
  }).populate('caller', 'name avatar language').sort({ createdAt: -1 });

  if (!call) return success(res, null, 'No pending calls');

  return success(res, {
    callId:      call._id,
    agoraCallId: call.callId,
    callType:    call.callType,
    callerName:  call.caller.name,
    callerAvatar:call.caller.avatar,
    coinRate:    call.coinRatePerMin,
    receiverToken: call.agoraReceiverToken,
    appId:       process.env.AGORA_APP_ID,
    channelName: call.agoraChannel,
    callerUid:   call.agoraCallerUid   ?? 1,
    receiverUid: call.agoraReceiverUid ?? 2,
  }, 'Incoming call');
};

/** GET /api/calls/history?page=1&limit=20 */
exports.getCallHistory = async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const userId = req.user._id;

  const filter = {
    $or: [{ caller: userId }, { receiver: userId }],
    status: { $in: ['ended', 'missed', 'rejected', 'cancelled'] },
  };

  const total = await Call.countDocuments(filter);
  const calls = await Call.find(filter)
    .populate('caller',   'name avatar language role')
    .populate('receiver', 'name avatar language role')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit))
    .select('callType durationSeconds coinsDeducted femaleEarned status createdAt coinRatePerMin earnRatePerMin connectedAt endedAt caller receiver');

  return paginated(res, calls, page, limit, total);
};

/** POST /api/calls/:callId/rate  { rating: 1–5 } */
exports.rateCall = async (req, res) => {
  const { rating } = req.body;
  if (!Number.isInteger(Number(rating)) || rating < 1 || rating > 5)
    return error(res, 'Rating must be an integer between 1 and 5', 400);
  const call = await Call.findById(req.params.callId);
  if (!call) return error(res, 'Call not found', 404);
  if (call.caller.toString() !== req.user._id.toString())
    return error(res, 'Only the caller can rate this call', 403);
  if (call.status !== 'ended')
    return error(res, 'Call has not ended yet', 400);
  if (call.callerRating != null)
    return error(res, 'Call already rated', 409);
  call.callerRating = Number(rating);
  await call.save();
  const receiver = await User.findById(call.receiver);
  if (receiver) {
    const currentRating = receiver.rating || 0;
    const currentCount  = receiver.ratingCount || 0;
    const newRating = (currentRating * currentCount + Number(rating)) / (currentCount + 1);
    await User.findByIdAndUpdate(call.receiver, {
      rating:      Math.round(newRating * 100) / 100,
      ratingCount: currentCount + 1,
    });
  }
  return success(res, { callerRating: call.callerRating }, 'Call rated successfully');
};

/** POST /api/calls/:callId/report  { reason, description? } */
exports.reportCall = async (req, res) => {
  const { reason, description } = req.body;
  const validReasons = ['inappropriate_content','harassment','fake_profile','poor_quality','other'];
  if (!validReasons.includes(reason))
    return error(res, 'Invalid report reason', 400);
  const call = await Call.findById(req.params.callId);
  if (!call) return error(res, 'Call not found', 404);
  const CallReport = require('../../models/CallReport');
  await CallReport.create({
    user:         req.user._id,
    reportedUser: call.caller.toString() === req.user._id.toString() ? call.receiver : call.caller,
    call:         call._id,
    reason,
    description:  description ? String(description).slice(0, 500) : undefined,
  });
  return success(res, {}, 'Report submitted', 201);
};

/** GET /api/calls/random  — male random match */
exports.randomMatch = async (req, res) => {
  const { callType = 'audio' } = req.query;

  const availKey = callType === 'audio' ? 'availability.audioEnabled' : 'availability.videoEnabled';
  const receiver = await User.findOne({
    role:               'female',
    status:             'active',
    verificationStatus: 'approved',
    isOnline:           true,
    [availKey]:         true,
    _id:                { $nin: req.user.blockedUsers },
  }).select('_id name avatar language');

  if (!receiver) return error(res, 'No available creators found. Try again soon.', 404);

  // Reuse initiate logic
  req.body = { receiverId: receiver._id, callType };
  return exports.initiateCall(req, res);
};

// Seed default gift types (called once internally)
async function seedGiftTypes() {
  const defaults = [
    { name: 'Rose 🌹',    emoji: '🌹', coinCost: 5,   earnValue: 4,  sortOrder: 1 },
    { name: 'Star ⭐',    emoji: '⭐', coinCost: 10,  earnValue: 8,  sortOrder: 2 },
    { name: 'Heart ❤️',  emoji: '❤️', coinCost: 20,  earnValue: 16, sortOrder: 3 },
    { name: 'Crown 👑',   emoji: '👑', coinCost: 50,  earnValue: 40, sortOrder: 4 },
    { name: 'Diamond 💎', emoji: '💎', coinCost: 100, earnValue: 80, sortOrder: 5 },
  ];
  for (const d of defaults) {
    await GiftType.updateOne({ name: d.name }, { $setOnInsert: d }, { upsert: true });
  }
}

exports.getGiftTypes = async (req, res) => {
  const count = await GiftType.countDocuments();
  if (count === 0) await seedGiftTypes();
  const gifts = await GiftType.find({ isActive: true }).sort({ sortOrder: 1 });
  return success(res, gifts);
};

exports.sendGift = async (req, res) => {
  const { giftTypeId } = req.body;
  if (!giftTypeId) return error(res, 'giftTypeId is required', 400);
  if (req.user.role !== 'male') return error(res, 'Only callers can send gifts', 403);

  const call = await Call.findById(req.params.callId).populate('receiver', 'socketId earningsBalance totalEarned');
  if (!call || call.status !== 'connected') return error(res, 'No active call', 404);
  if (call.caller.toString() !== req.user._id.toString()) return error(res, 'Not your call', 403);

  const giftType = await GiftType.findOne({ _id: giftTypeId, isActive: true });
  if (!giftType) return error(res, 'Gift not available', 404);

  const caller = await User.findById(req.user._id);
  if (caller.coinBalance < giftType.coinCost) return error(res, `Need ${giftType.coinCost} coins`, 402);

  // Deduct coins from sender
  const senderBefore = caller.coinBalance;
  caller.coinBalance -= giftType.coinCost;
  await caller.save();

  // Credit earn value to receiver
  const receiver = call.receiver;
  const receiverFull = await User.findById(receiver._id);
  const receiverBefore = receiverFull.earningsBalance;
  receiverFull.earningsBalance += giftType.earnValue;
  receiverFull.totalEarned = (receiverFull.totalEarned || 0) + giftType.earnValue;
  await receiverFull.save();

  const txn = await GiftTransaction.create({
    call:     call._id,
    sender:   caller._id,
    receiver: receiverFull._id,
    giftType: giftType._id,
    coinCost:  giftType.coinCost,
    earnValue: giftType.earnValue,
    senderBalanceBefore:  senderBefore,
    senderBalanceAfter:   caller.coinBalance,
    receiverEarnBefore:   receiverBefore,
    receiverEarnAfter:    receiverFull.earningsBalance,
  });

  // Socket broadcast to both parties
  const io = getIO();
  const giftPayload = {
    giftName:   giftType.name,
    giftEmoji:  giftType.emoji,
    coinCost:   giftType.coinCost,
    earnValue:  giftType.earnValue,
    senderName: caller.name,
    callId:     call._id,
  };
  if (caller.socketId)        io.to(caller.socketId).emit('gift_sent', giftPayload);
  if (receiverFull.socketId)  io.to(receiverFull.socketId).emit('gift_sent', giftPayload);

  return success(res, { txn, newBalance: caller.coinBalance }, 'Gift sent', 201);
};

/** POST /api/calls/instant/free — male gets one free 10-sec video call per day */
exports.initiateInstantFreeCall = async (req, res) => {
  if (req.user.role !== 'male') return error(res, 'Only callers can initiate', 403);

  // Check if free call already used today (UTC)
  const user = await User.findById(req.user._id);
  if (user.freeInstantCallUsedAt) {
    const lastUsed = new Date(user.freeInstantCallUsedAt);
    const nowUTC   = new Date();
    const sameDay  =
      lastUsed.getUTCFullYear() === nowUTC.getUTCFullYear() &&
      lastUsed.getUTCMonth()    === nowUTC.getUTCMonth()    &&
      lastUsed.getUTCDate()     === nowUTC.getUTCDate();
    if (sameDay) {
      const nextFreeAt = new Date(Date.UTC(
        nowUTC.getUTCFullYear(),
        nowUTC.getUTCMonth(),
        nowUTC.getUTCDate() + 1,
      ));
      return res.status(409).json({ message: 'Free instant call already used today', nextFreeAt });
    }
  }

  // Find a random available female video host
  const hosts = await User.find({
    role:                        'female',
    status:                      'active',
    verificationStatus:          'approved',
    isOnline:                    true,
    onCall:                      false,
    callStatus:                  'available',
    'availability.videoEnabled': true,
    _id:                         { $nin: user.blockedUsers || [] },
  }).select('_id socketId name avatar');

  if (!hosts.length)
    return res.status(404).json({ message: 'No available hosts for free instant call. Try again soon.' });

  const receiver = hosts[Math.floor(Math.random() * hosts.length)];

  const PlatformSettings = require('../../models/PlatformSettings');
  const platformSettings = await PlatformSettings.getSingleton();
  const liveCoinRate = platformSettings.videoCoinRate;
  const liveEarnRate = platformSettings.videoEarnRate;

  const callId = uuidv4();
  const tokens = generateCallTokens(callId);

  const call = await Call.create({
    caller:                  user._id,
    receiver:                receiver._id,
    callType:                'video',
    callId,
    agoraChannel:            tokens.channelName,
    agoraCallerToken:        tokens.callerToken,
    agoraReceiverToken:      tokens.receiverToken,
    agoraCallerUid:          tokens.callerUid,
    agoraReceiverUid:        tokens.receiverUid,
    ringingAt:               new Date(),
    status:                  'ringing',
    coinRatePerMin:          liveCoinRate,
    earnRatePerMin:          liveEarnRate,
    isFreeInstantCall:       true,
    freeCallDurationSeconds: 10,
  });

  // Record that the user has used their free call today
  user.freeInstantCallUsedAt = new Date();
  await user.save();

  await User.findByIdAndUpdate(receiver._id, { onCall: true, callStatus: 'on_call' });

  const io = getIO();
  if (receiver.socketId) {
    io.to(receiver.socketId).emit('incoming_call', {
      callId:        call._id,
      agoraCallId:   callId,
      callType:      'video',
      callerName:    user.name,
      callerAvatar:  user.avatar,
      coinRate:      liveCoinRate,
      earnRate:      liveEarnRate,
      receiverToken: tokens.receiverToken,
      appId:         tokens.appId,
      channelName:   tokens.channelName,
      callerUid:     tokens.callerUid,
      receiverUid:   tokens.receiverUid,
    });
  }
  io.emit('creator_status_changed', { userId: receiver._id.toString(), callStatus: 'on_call' });

  // Auto-terminate after 10 seconds if the call is still connected
  setTimeout(async () => {
    try {
      const liveCall = await Call.findById(call._id);
      if (liveCall && liveCall.status === 'connected') {
        const billing = await billCall(call._id, 10, 'system');
        const [callerDoc, receiverDoc] = await Promise.all([
          User.findById(call.caller).select('socketId'),
          User.findById(call.receiver).select('socketId'),
        ]);
        await Promise.all([
          User.findByIdAndUpdate(call.caller,   { onCall: false, callStatus: 'available' }),
          User.findByIdAndUpdate(call.receiver, { onCall: false, callStatus: 'available' }),
        ]);
        const summary = {
          callId:                     call._id,
          durationSeconds:            billing?.durationSeconds ?? 10,
          coinsDeducted:              0,
          femaleEarned:               billing?.femaleEarned    ?? 0,
          callerBalance:              billing?.callerBalance   ?? 0,
          receiverEarnings:           billing?.receiverEarnings ?? 0,
          promptInstantVideoPurchase: true,
        };
        const ioInner = getIO();
        if (callerDoc?.socketId)   ioInner.to(callerDoc.socketId).emit('call_ended', summary);
        if (receiverDoc?.socketId) ioInner.to(receiverDoc.socketId).emit('call_ended', summary);
        ioInner.emit('creator_status_changed', { userId: call.caller.toString(),   callStatus: 'available' });
        ioInner.emit('creator_status_changed', { userId: call.receiver.toString(), callStatus: 'available' });
      }
    } catch (e) {
      console.error('Free instant call auto-termination error:', e.message);
    }
  }, 10 * 1000);

  return success(res, {
    callId:                  call._id,
    agoraCallId:             callId,
    channelName:             tokens.channelName,
    callerToken:             tokens.callerToken,
    receiverToken:           tokens.receiverToken,
    appId:                   tokens.appId,
    callerUid:               tokens.callerUid,
    receiverUid:             tokens.receiverUid,
    coinRate:                liveCoinRate,
    earnRate:                liveEarnRate,
    isFreeInstantCall:       true,
    freeCallDurationSeconds: 10,
  }, 'Free instant call initiated', 201);
};

/** POST /api/calls/instant/paid — male pays 60 coins for an instant video call */
exports.initiateInstantPaidCall = async (req, res) => {
  if (req.user.role !== 'male') return error(res, 'Only callers can initiate', 403);

  const INSTANT_PAID_COINS = 60;
  const user = await User.findById(req.user._id);
  if (user.coinBalance < INSTANT_PAID_COINS)
    return res.status(402).json({ message: `Insufficient coins. Need ${INSTANT_PAID_COINS} coins for an instant video call.` });

  // Find a random available female video host
  const hosts = await User.find({
    role:                        'female',
    status:                      'active',
    verificationStatus:          'approved',
    isOnline:                    true,
    onCall:                      false,
    callStatus:                  'available',
    'availability.videoEnabled': true,
    _id:                         { $nin: user.blockedUsers || [] },
  }).select('_id socketId name avatar');

  if (!hosts.length)
    return res.status(404).json({ message: 'No available hosts for instant video call. Try again soon.' });

  const receiver = hosts[Math.floor(Math.random() * hosts.length)];

  const PlatformSettings = require('../../models/PlatformSettings');
  const platformSettings = await PlatformSettings.getSingleton();
  const liveCoinRate = platformSettings.videoCoinRate;
  const liveEarnRate = platformSettings.videoEarnRate;

  // Deduct 60 coins upfront before creating the call
  user.coinBalance -= INSTANT_PAID_COINS;
  await user.save();

  const callId = uuidv4();
  const tokens = generateCallTokens(callId);

  const call = await Call.create({
    caller:                  user._id,
    receiver:                receiver._id,
    callType:                'video',
    callId,
    agoraChannel:            tokens.channelName,
    agoraCallerToken:        tokens.callerToken,
    agoraReceiverToken:      tokens.receiverToken,
    agoraCallerUid:          tokens.callerUid,
    agoraReceiverUid:        tokens.receiverUid,
    ringingAt:               new Date(),
    status:                  'ringing',
    coinRatePerMin:          liveCoinRate,
    earnRatePerMin:          liveEarnRate,
    isFreeInstantCall:       false,
    instantCallPrepaid:      true,
    instantCallPrepaidCoins: INSTANT_PAID_COINS,
  });

  await User.findByIdAndUpdate(receiver._id, { onCall: true, callStatus: 'on_call' });

  const io = getIO();
  if (receiver.socketId) {
    io.to(receiver.socketId).emit('incoming_call', {
      callId:        call._id,
      agoraCallId:   callId,
      callType:      'video',
      callerName:    user.name,
      callerAvatar:  user.avatar,
      coinRate:      liveCoinRate,
      earnRate:      liveEarnRate,
      receiverToken: tokens.receiverToken,
      appId:         tokens.appId,
      channelName:   tokens.channelName,
      callerUid:     tokens.callerUid,
      receiverUid:   tokens.receiverUid,
    });
  }
  io.emit('creator_status_changed', { userId: receiver._id.toString(), callStatus: 'on_call' });

  return success(res, {
    callId:                  call._id,
    agoraCallId:             callId,
    channelName:             tokens.channelName,
    callerToken:             tokens.callerToken,
    receiverToken:           tokens.receiverToken,
    appId:                   tokens.appId,
    callerUid:               tokens.callerUid,
    receiverUid:             tokens.receiverUid,
    coinRate:                liveCoinRate,
    earnRate:                liveEarnRate,
    instantCallPrepaid:      true,
    prepaidCoins:            INSTANT_PAID_COINS,
  }, 'Instant paid call initiated', 201);
};
