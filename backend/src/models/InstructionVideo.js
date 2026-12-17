/**
 * InstructionVideo model
 * (renamed from Advertisement — same analytics fields preserved)
 *
 * Videos are uploaded by admin and stored in S3 under instruction-videos/
 * videoKey  = S3 object key (source of truth)
 * videoUrl  = public/signed playback URL (generated on read, not stored permanently)
 */
const mongoose = require('mongoose');

const instructionVideoSchema = new mongoose.Schema({
  title:          { type: String, required: true, trim: true },
  description:    { type: String, default: '', trim: true },

  // S3 storage
  videoKey:       { type: String, required: true },   // e.g. instruction-videos/<id>_<ts>.mp4
  videoMimeType:  { type: String, default: 'video/mp4' },
  videoSizeBytes: { type: Number, default: 0 },

  // Legacy / convenience — populated on read via signed URL, not stored permanently
  thumbnailUrl:   { type: String, default: '' },

  // Targeting & scheduling
  targetAudience: { type: String, enum: ['all', 'male', 'female'], default: 'all' },
  priority:       { type: Number, default: 0 },
  displayFrequencyMinutes: { type: Number, default: 30 },
  maxViewsPerUser:{ type: Number, default: 5 },
  startDate:      { type: Date },
  expiryDate:     { type: Date },
  isActive:       { type: Boolean, default: true },

  // Analytics
  impressions:      { type: Number, default: 0 },
  uniqueViewers:    [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  videoStarts:      { type: Number, default: 0 },
  videoCompletions: { type: Number, default: 0 },
  clicks:           { type: Number, default: 0 },
  dismissals:       { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('InstructionVideo', instructionVideoSchema);
