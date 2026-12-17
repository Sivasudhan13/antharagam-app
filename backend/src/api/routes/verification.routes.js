const router  = require('express').Router();
const ctrl    = require('../controllers/verification.controller');
const { protect, authorize } = require('../middleware/auth');
const express = require('express');

// Both voice (audio/*) and video requests arrive as base64-encoded text/plain.
// express.text() must be before express.json() (handled in app.js globally).
// Here we also raise the per-route limit for video (up to 50 MB base64 ≈ 37 MB raw).
const rawText      = express.text({ type: 'text/plain', limit: '15mb' });
const rawTextVideo = express.text({ type: 'text/plain', limit: '60mb' });

router.use(protect, authorize('female'));

router.post('/submit',        rawText,      ctrl.submitVerification);
router.post('/submit-video',  rawTextVideo, ctrl.submitVideo);
router.get('/status',                       ctrl.getStatus);
router.post('/resubmit',      rawTextVideo, ctrl.resubmit);

module.exports = router;
