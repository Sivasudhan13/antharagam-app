const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const { submitFeedback, getMyFeedbacks } = require('../controllers/feedback.controller');
const { getFeedbacks, updateFeedbackStatus } = require('../controllers/admin.controller');

router.post('/', protect, submitFeedback);
router.get('/my', protect, getMyFeedbacks);
router.get('/', protect, authorize('admin'), getFeedbacks);
router.put('/:id/status', protect, authorize('admin'), updateFeedbackStatus);

module.exports = router;
