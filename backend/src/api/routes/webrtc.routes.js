'use strict';
const express = require('express');
const router = express.Router();

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

// Coin/earn rates from env — same as Agora calls
const COIN_RATES = {
  audio: parseInt(process.env.AUDIO_COIN_RATE || '3', 10),
  video: parseInt(process.env.VIDEO_COIN_RATE || '8', 10),
};
const EARN_RATES = {
  audio: parseInt(process.env.AUDIO_EARN_RATE || '3', 10),
  video: parseInt(process.env.VIDEO_EARN_RATE || '8', 10),
};

// In-memory store: sessionId -> { offer, answer, iceCandidates, targetUserId, callType, coinRate, earnRate, createdAt }
const sessions = new Map();

// POST /api/webrtc/session
router.post('/session', (req, res) => {
  const { callType = 'video', targetUserId, initiatorUserId } = req.body;
  const sessionId = `webrtc_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const coinRate = COIN_RATES[callType] || COIN_RATES.video;
  const earnRate = EARN_RATES[callType] || EARN_RATES.video;
  sessions.set(sessionId, {
    sessionId, callType, targetUserId, initiatorUserId,
    coinRate, earnRate,
    offer: null, answer: null, iceCandidates: [],
    createdAt: Date.now(),
  });
  res.json({ success: true, data: { sessionId, iceServers: ICE_SERVERS, coinRate, earnRate } });
});

// POST /api/webrtc/offer
router.post('/offer', (req, res) => {
  const { sessionId, sdp } = req.body;
  if (!sessionId || !sdp) return res.status(400).json({ success: false, message: 'sessionId and sdp required' });
  const session = sessions.get(sessionId);
  if (!session) return res.status(404).json({ success: false, message: 'Session not found' });
  session.offer = sdp;
  res.json({ success: true });
});

// POST /api/webrtc/answer
router.post('/answer', (req, res) => {
  const { sessionId, sdp } = req.body;
  if (!sessionId || !sdp) return res.status(400).json({ success: false, message: 'sessionId and sdp required' });
  const session = sessions.get(sessionId);
  if (!session) return res.status(404).json({ success: false, message: 'Session not found' });
  session.answer = sdp;
  res.json({ success: true });
});

// POST /api/webrtc/ice
router.post('/ice', (req, res) => {
  const { sessionId, candidate } = req.body;
  if (!sessionId || !candidate) return res.status(400).json({ success: false, message: 'sessionId and candidate required' });
  const session = sessions.get(sessionId);
  if (!session) return res.status(404).json({ success: false, message: 'Session not found' });
  session.iceCandidates.push(candidate);
  res.json({ success: true });
});

// POST /api/webrtc/end — caller signals call ended so receiver can detect termination
router.post('/end', (req, res) => {
  const { sessionId } = req.body;
  if (!sessionId) return res.status(400).json({ success: false, message: 'sessionId required' });
  const session = sessions.get(sessionId);
  if (session) {
    session.ended = true;
    session.endedAt = Date.now();
  }
  res.json({ success: true });
});

// GET /api/webrtc/poll/incoming/:userId — MUST be before /poll/:sessionId
router.get('/poll/incoming/:userId', (req, res) => {
  const { userId } = req.params;
  for (const [, session] of sessions) {
    if (session.targetUserId === userId && session.offer && !session.answer) {
      return res.json({
        success: true,
        data: {
          sessionId:  session.sessionId,
          callType:   session.callType,
          offer:      session.offer,
          iceServers: ICE_SERVERS,
          coinRate:   session.coinRate,
          earnRate:   session.earnRate,
        },
      });
    }
  }
  res.json({ success: true, data: null });
});

// GET /api/webrtc/poll/:sessionId
router.get('/poll/:sessionId', (req, res) => {
  const session = sessions.get(req.params.sessionId);
  if (!session) return res.status(404).json({ success: false, message: 'Session not found' });
  res.json({
    success: true,
    data: {
      offer:         session.offer,
      answer:        session.answer,
      iceCandidates: session.iceCandidates,
      callType:      session.callType,
      coinRate:      session.coinRate,
      earnRate:      session.earnRate,
      ended:         session.ended ?? false,
    },
  });
});

module.exports = router;
