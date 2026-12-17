const router = require('express').Router();
const ctrl   = require('../controllers/ad.controller');
const { protect } = require('../middleware/auth');
router.get('/active', ctrl.getActiveAds);
router.post('/:id/event', protect, ctrl.recordEvent);
module.exports = router;
