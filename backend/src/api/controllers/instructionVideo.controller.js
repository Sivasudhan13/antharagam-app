/**
 * Instruction Video Controller
 * (replaces Advertisement controller)
 *
 * Admin routes (require protect + authorize('admin')):
 *   POST   /api/instruction-videos/upload          upload new video (multipart/form-data)
 *   GET    /api/instruction-videos/admin           list all (admin view, with analytics)
 *   PUT    /api/instruction-videos/:id             update metadata (title, targeting, etc.)
 *   PUT    /api/instruction-videos/:id/replace     replace the actual video file
 *   DELETE /api/instruction-videos/:id             delete video + S3 object
 *
 * Public / user routes (require protect):
 *   GET    /api/instruction-videos/active          get active videos for current user role
 *   POST   /api/instruction-videos/:id/event       record analytics event
 */

const multer    = require('multer');
const InstructionVideo = require('../../models/InstructionVideo');
const {
  uploadInstructionVideo,
  getInstructionVideoSignedUrl,
  deleteInstructionVideo,
} = require('../../services/s3.service');
const { success, error } = require('../../utils/apiResponse');
const logger = require('../../utils/logger');

// ── Multer: memory storage, 500 MB limit ─────────────────────────────────────
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const allowed = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Only MP4, WebM, MOV, and AVI video files are accepted'));
  },
}).single('video');

/** Wrap multer in a promise so we can use async/await */
function parseUpload(req, res) {
  return new Promise((resolve, reject) => {
    upload(req, res, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

/** Attach a fresh signed URL to a video document */
async function withSignedUrl(doc) {
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  obj.videoUrl = await getInstructionVideoSignedUrl(obj.videoKey);
  return obj;
}

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN: Upload new instruction video
// POST /api/instruction-videos/upload   (multipart/form-data)
// Fields:  video (file, required)
//          title, description, targetAudience, priority,
//          displayFrequencyMinutes, maxViewsPerUser,
//          startDate, expiryDate, isActive
// ─────────────────────────────────────────────────────────────────────────────
exports.uploadVideo = async (req, res) => {
  try {
    await parseUpload(req, res);
  } catch (err) {
    return error(res, err.message || 'File upload failed', 400);
  }

  if (!req.file) return error(res, 'Video file is required', 400);
  if (!req.body.title || !req.body.title.trim())
    return error(res, 'Title is required', 400);

  // Create a placeholder doc first to get the MongoDB _id for the S3 key
  const placeholderDoc = new InstructionVideo({
    title:        req.body.title.trim(),
    description:  req.body.description || '',
    videoKey:     'pending',   // replaced immediately below
    videoMimeType: req.file.mimetype,
    videoSizeBytes: req.file.size,
    thumbnailUrl: req.body.thumbnailUrl || '',
    targetAudience: req.body.targetAudience || 'all',
    priority:     Number(req.body.priority ?? 0),
    displayFrequencyMinutes: Number(req.body.displayFrequencyMinutes ?? 30),
    maxViewsPerUser: Number(req.body.maxViewsPerUser ?? 5),
    startDate:    req.body.startDate  || null,
    expiryDate:   req.body.expiryDate || null,
    isActive:     req.body.isActive !== undefined
                    ? req.body.isActive === 'true' || req.body.isActive === true
                    : true,
  });

  try {
    const { key, signedUrl } = await uploadInstructionVideo(
      placeholderDoc._id.toString(),
      req.file.buffer,
      req.file.mimetype,
      req.file.size,
    );
    placeholderDoc.videoKey = key;
    await placeholderDoc.save();

    logger.info(`[InstructionVideo] uploaded: id=${placeholderDoc._id} key=${key} size=${req.file.size}`);

    const result = placeholderDoc.toObject();
    result.videoUrl = signedUrl;
    return success(res, result, 'Instruction video uploaded', 201);
  } catch (err) {
    logger.error(`[InstructionVideo] S3 upload failed: ${err.message}`);
    return error(res, 'Failed to upload video to storage. Please try again.', 500);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN: List all instruction videos with fresh signed URLs
// GET /api/instruction-videos/admin
// ─────────────────────────────────────────────────────────────────────────────
exports.listAll = async (req, res) => {
  const videos = await InstructionVideo.find().sort({ priority: -1, createdAt: -1 });
  const withUrls = await Promise.all(videos.map(withSignedUrl));
  return success(res, withUrls);
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN: Update metadata (title, targeting, scheduling, active flag)
// PUT /api/instruction-videos/:id
// Does NOT replace the video file. Use /replace for that.
// ─────────────────────────────────────────────────────────────────────────────
exports.updateMetadata = async (req, res) => {
  const allowed = [
    'title', 'description', 'thumbnailUrl', 'targetAudience',
    'priority', 'displayFrequencyMinutes', 'maxViewsPerUser',
    'startDate', 'expiryDate', 'isActive',
  ];
  const updates = {};
  allowed.forEach(f => {
    if (req.body[f] !== undefined) updates[f] = req.body[f];
  });
  if (updates.priority !== undefined) updates.priority = Number(updates.priority);
  if (updates.displayFrequencyMinutes !== undefined) updates.displayFrequencyMinutes = Number(updates.displayFrequencyMinutes);
  if (updates.maxViewsPerUser !== undefined) updates.maxViewsPerUser = Number(updates.maxViewsPerUser);

  const doc = await InstructionVideo.findByIdAndUpdate(
    req.params.id, updates, { new: true, runValidators: true }
  );
  if (!doc) return error(res, 'Instruction video not found', 404);
  return success(res, await withSignedUrl(doc), 'Updated');
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN: Replace the video file (keeps same document / analytics)
// PUT /api/instruction-videos/:id/replace   (multipart/form-data)
// ─────────────────────────────────────────────────────────────────────────────
exports.replaceVideoFile = async (req, res) => {
  try {
    await parseUpload(req, res);
  } catch (err) {
    return error(res, err.message || 'File upload failed', 400);
  }
  if (!req.file) return error(res, 'Video file is required', 400);

  const doc = await InstructionVideo.findById(req.params.id);
  if (!doc) return error(res, 'Instruction video not found', 404);

  // Delete old S3 object
  if (doc.videoKey && doc.videoKey !== 'pending') {
    await deleteInstructionVideo(doc.videoKey).catch(err =>
      logger.warn(`[InstructionVideo] old S3 delete failed: ${err.message}`)
    );
  }

  // Upload new file
  try {
    const { key, signedUrl } = await uploadInstructionVideo(
      doc._id.toString(),
      req.file.buffer,
      req.file.mimetype,
      req.file.size,
    );
    doc.videoKey       = key;
    doc.videoMimeType  = req.file.mimetype;
    doc.videoSizeBytes = req.file.size;
    await doc.save();

    const result = doc.toObject();
    result.videoUrl = signedUrl;
    logger.info(`[InstructionVideo] replaced: id=${doc._id} newKey=${key}`);
    return success(res, result, 'Video file replaced');
  } catch (err) {
    logger.error(`[InstructionVideo] replace S3 upload failed: ${err.message}`);
    return error(res, 'Failed to upload replacement video. Please try again.', 500);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN: Delete instruction video + S3 object
// DELETE /api/instruction-videos/:id
// ─────────────────────────────────────────────────────────────────────────────
exports.deleteVideo = async (req, res) => {
  const doc = await InstructionVideo.findById(req.params.id);
  if (!doc) return error(res, 'Instruction video not found', 404);

  if (doc.videoKey && doc.videoKey !== 'pending') {
    await deleteInstructionVideo(doc.videoKey).catch(err =>
      logger.warn(`[InstructionVideo] S3 delete failed: ${err.message}`)
    );
  }
  await InstructionVideo.findByIdAndDelete(req.params.id);
  logger.info(`[InstructionVideo] deleted: id=${req.params.id}`);
  return success(res, {}, 'Deleted');
};

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC: Get active instruction videos for the current user's role
// GET /api/instruction-videos/active?role=male|female
// ─────────────────────────────────────────────────────────────────────────────
exports.getActive = async (req, res) => {
  const role = req.query.role || (req.user && req.user.role) || 'all';
  const now  = new Date();
  const filter = {
    isActive: true,
    $and: [
      { $or: [{ startDate: { $exists: false } }, { startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ expiryDate: { $exists: false } }, { expiryDate: null }, { expiryDate: { $gt: now } }] },
    ],
  };
  if (role && role !== 'admin') {
    filter.targetAudience = { $in: ['all', role] };
  }
  const videos = await InstructionVideo.find(filter)
    .sort({ priority: -1 })
    .select('-uniqueViewers');

  // Attach fresh signed URLs for each video
  const withUrls = await Promise.all(videos.map(withSignedUrl));
  return success(res, withUrls);
};

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC: Record analytics event
// POST /api/instruction-videos/:id/event   { event: 'impression'|'start'|'complete'|'click'|'dismiss' }
// ─────────────────────────────────────────────────────────────────────────────
exports.recordEvent = async (req, res) => {
  const { event } = req.body;
  const validEvents = ['impression', 'start', 'complete', 'click', 'dismiss'];
  if (!validEvents.includes(event)) return error(res, 'Invalid event', 400);

  const inc = {};
  if (event === 'impression') inc.impressions      = 1;
  if (event === 'start')      inc.videoStarts       = 1;
  if (event === 'complete')   inc.videoCompletions  = 1;
  if (event === 'click')     inc.clicks            = 1;
  if (event === 'dismiss')   inc.dismissals        = 1;

  const updateOp = { $inc: inc };
  // Use the authenticated user (from JWT), not a client-supplied userId
  if (event === 'impression' && req.user?._id) {
    updateOp.$addToSet = { uniqueViewers: req.user._id };
  }
  await InstructionVideo.findByIdAndUpdate(req.params.id, updateOp);
  return success(res, {});
};
