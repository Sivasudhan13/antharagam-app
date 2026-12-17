const router = require('express').Router();
const ctrl   = require('../controllers/admin.controller');
const { protect, authorize } = require('../middleware/auth');

router.use(protect, authorize('admin'));

router.get('/dashboard',                       ctrl.getDashboard);

// Users
router.get('/users',                           ctrl.getUsers);
router.get('/users/:id/calls',                 ctrl.getUserCalls);
router.get('/users/:id/bank',                  ctrl.getUserBankDetails);
router.put('/users/:id/bank-approve',          ctrl.approveBankDetails);
router.put('/users/:id/verify',                ctrl.verifyUser);
router.put('/users/:id/unverify',              ctrl.unverifyUser);
router.get('/users/:userId/voice-clip',         ctrl.getVoiceClipUrl);
router.get('/users/:userId/verification-video', ctrl.getVerificationVideoUrl);
router.get('/users/:id',                       ctrl.getUserById);
router.put('/users/:id/suspend',               ctrl.suspendUser);
router.put('/users/:id/ban',                   ctrl.banUser);
router.put('/users/:id/unban',                 ctrl.unbanUser);

// Verification
router.get('/verifications',                   ctrl.getPendingVerifications);
router.put('/verifications/:userId/approve',   ctrl.approveVerification);
router.put('/verifications/:userId/reject',    ctrl.rejectVerification);

// Withdrawals
router.get('/withdrawals',                     ctrl.getWithdrawals);
router.put('/withdrawals/:id/approve',         ctrl.approveWithdrawal);
router.put('/withdrawals/:id/review',          ctrl.reviewWithdrawal);
router.put('/withdrawals/:id/reject',          ctrl.rejectWithdrawal);

// Calls & Transactions
router.get('/calls',                           ctrl.getCalls);
router.get('/call-analytics',                  ctrl.getCallAnalytics);
router.get('/transactions',                    ctrl.getTransactions);

// Reports
router.get('/reports',                         ctrl.getReports);

// Push notifications
router.post('/notify/broadcast',               ctrl.broadcastNotification);

// Feedback
router.get('/feedback',                        ctrl.getFeedbacks);
router.put('/feedback/:id/status',             ctrl.updateFeedbackStatus);

// Coin Packages
router.get('/coin-packages',        ctrl.getCoinPackages);
router.post('/coin-packages',       ctrl.createCoinPackage);
router.put('/coin-packages/:id',    ctrl.updateCoinPackage);
router.delete('/coin-packages/:id', ctrl.deleteCoinPackage);

// Offer Cards
router.get('/offer-cards',        ctrl.getOfferCards);
router.post('/offer-cards',       ctrl.createOfferCard);
router.put('/offer-cards/:id',    ctrl.updateOfferCard);
router.delete('/offer-cards/:id', ctrl.deleteOfferCard);

// Platform Settings
router.get('/settings', ctrl.getSettings);
router.put('/settings', ctrl.updateSettings);

// Gift Types
router.get('/gift-types',          ctrl.getGiftTypes);
router.post('/gift-types',         ctrl.createGiftType);
router.put('/gift-types/:id',      ctrl.updateGiftType);
router.delete('/gift-types/:id',   ctrl.deleteGiftType);
router.get('/gift-analytics',      ctrl.getGiftAnalytics);

// Instruction Videos (renamed from Advertisements)
router.get('/instruction-videos',          ctrl.getInstructionVideos);
router.put('/instruction-videos/:id',      ctrl.updateInstructionVideoMeta);
router.delete('/instruction-videos/:id',   ctrl.deleteInstructionVideo);

// Legacy advertisement routes — kept for backward compat, delegate to same handlers
router.get('/advertisements',          ctrl.getInstructionVideos);
router.put('/advertisements/:id',      ctrl.updateInstructionVideoMeta);
router.delete('/advertisements/:id',   ctrl.deleteInstructionVideo);

module.exports = router;
