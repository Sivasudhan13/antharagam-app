/**
 * src/api/routes/index.js — central router
 * Imported by src/app.js and mounted at /api
 */
const router = require('express').Router();

router.use('/auth',                 require('./auth.routes'));
router.use('/users',                require('./user.routes'));
router.use('/calls',                require('./call.routes'));
router.use('/payments',             require('./payment.routes'));
router.use('/earnings',             require('./earnings.routes'));
router.use('/verification',         require('./verification.routes'));
router.use('/admin',                require('./admin.routes'));
router.use('/webrtc',               require('./webrtc.routes'));
router.use('/feedback',             require('./feedback.routes'));
router.use('/instruction-videos',   require('./instructionVideo.routes'));

// Legacy alias — keeps the mobile app working without a rebuild
// /api/ads/active  →  /api/instruction-videos/active
router.use('/ads',                  require('./instructionVideo.routes'));

module.exports = router;
