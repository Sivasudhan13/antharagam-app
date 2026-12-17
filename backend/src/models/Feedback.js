const mongoose = require('mongoose');
const feedbackSchema = new mongoose.Schema({
  user:      { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  category:  { type: String, enum: ['bug','suggestion','account_issue','other'], default: 'other' },
  subject:   { type: String, required: true, maxlength: 120 },
  message:   { type: String, required: true, maxlength: 1000 },
  status:    { type: String, enum: ['open','in_review','resolved','closed'], default: 'open' },
  adminNote: { type: String },
}, { timestamps: true });
module.exports = mongoose.model('Feedback', feedbackSchema);
