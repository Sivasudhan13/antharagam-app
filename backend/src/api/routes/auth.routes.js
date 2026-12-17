const router = require('express').Router();
const ctrl   = require('../controllers/auth.controller');
const { protect }    = require('../middleware/auth');
const { otpLimiter, authLimiter } = require('../middleware/rateLimiter');

router.post('/send-otp',      otpLimiter,  ctrl.sendOtp);
router.post('/verify-otp',    authLimiter, ctrl.verifyOtp);
router.post('/register',      authLimiter, ctrl.register);
router.post('/google',        authLimiter, ctrl.googleLogin);
router.post('/guest-login',   authLimiter, ctrl.guestLogin);
router.post('/guest-check',   authLimiter, ctrl.guestCheck);
router.post('/admin-login',   authLimiter, ctrl.adminLogin);
router.post('/test-otp',      ctrl.testOtp);          // DEV only
router.post('/refresh-token', protect,     ctrl.refreshToken);

module.exports = router;
