const mongoose = require('mongoose');
const s = new mongoose.Schema({
  title:          { type: String, required: true },
  description:    { type: String, default: '' },
  videoUrl:       { type: String, required: true },
  videoProvider:  { type: String, enum: ['youtube','mp4','hls','vimeo'], required: true },
  videoId:        { type: String },
  thumbnailUrl:   { type: String },
  destinationLink:{ type: String },
  targetAudience: { type: String, enum: ['all','male','female'], default: 'all' },
  priority:       { type: Number, default: 0 },
  displayFrequencyMinutes: { type: Number, default: 30 },
  maxViewsPerUser:{ type: Number, default: 5 },
  startDate:      { type: Date },
  expiryDate:     { type: Date },
  isActive:       { type: Boolean, default: true },
  impressions:    { type: Number, default: 0 },
  uniqueViewers:  [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  videoStarts:    { type: Number, default: 0 },
  videoCompletions: { type: Number, default: 0 },
  clicks:         { type: Number, default: 0 },
  dismissals:     { type: Number, default: 0 },
}, { timestamps: true });
module.exports = mongoose.model('Advertisement', s);
