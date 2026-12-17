const router = require('express').Router();
const ctrl   = require('../controllers/user.controller');
const { protect } = require('../middleware/auth');

router.use(protect);

router.get('/me',                    ctrl.getMe);
router.put('/me',                    ctrl.updateProfile);
router.delete('/me',                 ctrl.deleteAccount);
router.put('/me/availability',       ctrl.updateAvailability);
router.put('/me/device',             ctrl.updateDevice);
router.put('/me/fcm-token',          ctrl.updateFCMToken);
router.get('/creators',              ctrl.getCreators);
router.post('/block/:targetId',      ctrl.blockUser);
router.delete('/block/:targetId',    ctrl.unblockUser);
router.post('/favourite/:targetId',  ctrl.addFavourite);
router.delete('/favourite/:targetId',ctrl.removeFavourite);
router.get('/notifications',         ctrl.getNotifications);
router.put('/notifications/read-all',ctrl.markAllNotificationsRead);
router.post('/report/:userId',       ctrl.reportUser);

module.exports = router;
