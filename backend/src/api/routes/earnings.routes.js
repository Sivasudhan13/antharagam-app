const router = require('express').Router();
const ctrl   = require('../controllers/earnings.controller');
const { protect, authorize, requireVerified } = require('../middleware/auth');

router.use(protect, authorize('female'));

router.get('/overview',           ctrl.getOverview);
router.get('/history',            ctrl.getHistory);
router.post('/withdraw',          requireVerified, ctrl.requestWithdrawal);
router.get('/withdrawals',        ctrl.getWithdrawals);
router.get('/withdrawals/:id',    ctrl.getWithdrawal);
router.post('/bank-details',      ctrl.saveBankDetails);
router.get('/bank-details',       ctrl.getBankDetails);

module.exports = router;
