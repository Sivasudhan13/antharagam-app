const mongoose = require('mongoose');
const callReportSchema = new mongoose.Schema({
  user:         { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reportedUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  call:         { type: mongoose.Schema.Types.ObjectId, ref: 'Call' },
  reason:       { type: String, enum: ['inappropriate_content','harassment','fake_profile','poor_quality','scam','other'], required: true },
  description:  { type: String, maxlength: 500 },
  createdAt:    { type: Date, default: Date.now },
}, { timestamps: false });
module.exports = mongoose.model('CallReport', callReportSchema);
