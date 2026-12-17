const Feedback = require('../../models/Feedback');
const { success } = require('../../utils/apiResponse');

exports.submitFeedback = async (req, res) => {
  const { category, subject, message } = req.body;
  const fb = await Feedback.create({
    user: req.user._id,
    category,
    subject,
    message,
  });
  return success(res, fb, 'Feedback submitted', 201);
};

exports.getMyFeedbacks = async (req, res) => {
  const list = await Feedback.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(20);
  return success(res, list);
};
