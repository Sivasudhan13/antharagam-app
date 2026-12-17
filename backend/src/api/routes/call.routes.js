const router = require('express').Router();
const ctrl   = require('../controllers/call.controller');
const { protect, requireVerified } = require('../middleware/auth');

router.get('/gift-types', ctrl.getGiftTypes);

router.use(protect);

router.post('/instant/free', ctrl.initiateInstantFreeCall);
router.post('/instant/paid', ctrl.initiateInstantPaidCall);
router.post('/initiate',          ctrl.initiateCall);
router.get('/random',             ctrl.randomMatch);
router.get('/pending',            ctrl.getPendingCall);
router.get('/history',            ctrl.getCallHistory);
router.post('/:callId/accept',    requireVerified, ctrl.acceptCall);
router.post('/:callId/reject',    ctrl.rejectCall);
router.post('/:callId/end',       ctrl.endCall);
router.post('/:callId/rate',      ctrl.rateCall);
router.post('/:callId/report',    ctrl.reportCall);
router.post('/:callId/gift',      ctrl.sendGift);

module.exports = router;
