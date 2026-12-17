/**
 * socketManager.js — Socket.IO real-time layer
 *
 * Events handled:
 *   Client → Server:
 *     user_online          { userId }         — register socket, mark online
 *     user_offline         {}                 — mark offline on disconnect
 *     call_ringing         { callId }         — caller pings (heartbeat while ringing)
 *     call_connected       { callId }         — both sides in Agora channel
 *     call_ended           { callId, durationSeconds } — either side ends
 *     typing               { to }             — future chat
 *
 *   Server → Client:
 *     incoming_call        { callId, callType, callerName, tokens, ... }
 *     call_accepted        { callId, connectedAt }
 *     call_rejected        { callId }
 *     call_ended           { callId, duration, coinsDeducted, femaleEarned }
 *     notification         { type, title, body, data }
 */

const { Server } = require('socket.io');
const User       = require('../models/User');
const { billCall } = require('../services/billing.service');
const logger     = require('../utils/logger');

let io = null;

const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin:      process.env.CORS_ORIGIN || '*',
      methods:     ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket) => {
    logger.info(`Socket connected: ${socket.id}`);

    // ── User comes online ──────────────────────────────────────────────────
    socket.on('user_online', async ({ userId }) => {
      try {
        // First fetch current user to know onCall state and online status
        const existing = await User.findById(userId).select('role onCall isOnline');
        const wasAlreadyOnline = existing?.isOnline === true;
        const newCallStatus = existing?.onCall ? 'on_call' : 'available';

        // Single atomic update — set isOnline + callStatus together
        const updatedUser = await User.findByIdAndUpdate(
          userId,
          {
            isOnline:   true,
            lastSeenAt: new Date(),
            socketId:   socket.id,
            // For female users set callStatus; for males leave unchanged
            ...(existing?.role === 'female' ? { callStatus: newCallStatus } : {}),
          },
          { new: true }
        );
        socket.userId = userId;
        if (updatedUser && updatedUser.role === 'female') {
          io.emit('creator_status_changed', { userId: userId.toString(), callStatus: newCallStatus });
        }

        // Language-match notification: female just came online
        if (!wasAlreadyOnline && updatedUser && updatedUser.role === 'female' && updatedUser.status === 'active') {
          const { sendPushNotification } = require('../services/pushNotification.service');
          const males = await User.find({
            role: 'male',
            language: updatedUser.language,
            status: 'active',
            isBanned: false,
            fcmToken: { $exists: true, $ne: null },
            _id: { $ne: updatedUser._id },
          }).select('fcmToken').limit(500);
          if (males.length > 0) {
            const lang = updatedUser.language
              ? updatedUser.language.charAt(0).toUpperCase() + updatedUser.language.slice(1)
              : 'Your';
            const title = '🟢 Creator Online!';
            const body  = `A ${lang}-speaking host is now available`;
            setImmediate(async () => {
              const BATCH = 50;
              for (let i = 0; i < males.length; i += BATCH) {
                const batch = males.slice(i, i + BATCH);
                await Promise.allSettled(batch.map(m => sendPushNotification(m.fcmToken, {
                  title,
                  body,
                  data: { type: 'creator_online', language: updatedUser.language || '' },
                })));
              }
            });
          }
        }

        logger.info(`User online: ${userId}`);
      } catch (e) {
        logger.error(`user_online error: ${e.message}`);
      }
    });

    // ── Call ended by either party ────────────────────────────────────────
    // HTTP POST /calls/:id/end is the canonical billing path.
    // The socket call_ended event is received but billing is NOT triggered here
    // to prevent the double-billing race with the HTTP path.
    socket.on('call_ended', async ({ callId }) => {
      try {
        if (!callId) return;
        logger.info(`[socket] call_ended received for ${callId} — billing handled by HTTP endCall`);
        // No billCall here — just log. HTTP handler emits call_ended to both sides.
      } catch (e) {
        logger.error(`call_ended socket error: ${e.message}`);
      }
    });

    // ── Female sets her own status (available / inactive) ─────────────
    socket.on('set_status', async ({ status }) => {
      try {
        if (!socket.userId) return;
        if (!['available', 'inactive'].includes(status)) return;
        const user = await User.findById(socket.userId);
        if (!user || user.role !== 'female') return;
        // Cannot override on_call status via this event
        if (user.onCall) return;
        await User.findByIdAndUpdate(socket.userId, { callStatus: status });
        io.emit('creator_status_changed', { userId: socket.userId.toString(), callStatus: status });
        logger.info(`User ${socket.userId} set status to ${status}`);
      } catch (e) {
        logger.error(`set_status error: ${e.message}`);
      }
    });

    // ── User goes offline ──────────────────────────────────────────────────
    socket.on('disconnect', async () => {
      if (socket.userId) {
        try {
          const disconnectedUser = await User.findByIdAndUpdate(
            socket.userId,
            { isOnline: false, lastSeenAt: new Date(), socketId: null, onCall: false, callStatus: 'offline' },
            { new: true }
          );
          if (disconnectedUser) {
            io.emit('creator_status_changed', { userId: socket.userId.toString(), callStatus: 'offline' });
          }
          logger.info(`User offline: ${socket.userId}`);
        } catch (e) {
          logger.error(`disconnect update error: ${e.message}`);
        }
      }
      logger.info(`Socket disconnected: ${socket.id}`);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) throw new Error('Socket.IO not initialised');
  return io;
};

const disconnectUser = (userId) => {
  if (!io) return;
  const targetId = userId.toString();
  for (const socket of io.sockets.sockets.values()) {
    if (socket.userId?.toString() === targetId) socket.disconnect(true);
  }
};

module.exports = { initSocket, getIO, disconnectUser };
