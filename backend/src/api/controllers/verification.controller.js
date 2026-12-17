/**
 * Verification Controller
 *
 * POST /api/verification/submit-video   — face verification video (base64 text/plain)
 * POST /api/verification/submit         — legacy voice clip (base64 text/plain)
 * GET  /api/verification/status         — check status
 * POST /api/verification/resubmit       — resubmit video after rejection
 */

const User   = require('../../models/User');
const { success, error } = require('../../utils/apiResponse');
const { uploadVoiceClip, uploadVerificationVideo } = require('../../services/s3.service');

/** Decode base64 body → Buffer */
function parseBase64Body(req) {
  if (Buffer.isBuffer(req.body) && req.body.length > 0) return req.body;
  if (typeof req.body === 'string' && req.body.length > 0) {
    const enc = (req.headers['x-video-encoding'] || req.headers['x-audio-encoding'] || '').toLowerCase();
    if (enc === 'base64') return Buffer.from(req.body, 'base64');
    return Buffer.from(req.body, 'binary');
  }
  return null;
}

/** POST /api/verification/submit-video — 10-sec face video */
exports.submitVideo = async (req, res) => {
  try {
    if (req.user.role !== 'female')
      return error(res, 'Only female users submit verification', 403);

    if (req.user.verificationStatus === 'approved')
      return error(res, 'Already approved', 400);

    const rawBuffer = parseBase64Body(req);
    if (!rawBuffer || rawBuffer.length === 0) {
      console.error('[Verification/video] empty body. headers:', JSON.stringify(req.headers));
      return error(res, 'Video is required', 400);
    }

    const mimeType = req.headers['x-video-mime'] || 'video/mp4';
    console.log(`[Verification/video] userId=${req.user._id} rawLen=${rawBuffer.length} mime=${mimeType}`);

    // Upload directly — no server-side compression (10s phone video is already small ~2-5 MB)
    const { key } = await uploadVerificationVideo(
      req.user._id.toString(),
      rawBuffer,
      mimeType,
    );

    await User.findByIdAndUpdate(req.user._id, {
      verificationVideoUrl: key,
      voiceConsentAt:       new Date(),
      verificationStatus:   'pending',
      status:               'active',
    });

    console.log(`[Verification/video] uploaded OK: key=${key}`);
    return success(res, { status: 'pending' }, 'Video submitted. Under review by admin.');
  } catch (err) {
    console.error('[Verification/video] error:', err);
    return error(res, 'Failed to upload verification video. Please try again.', 500);
  }
};

/** POST /api/verification/submit — legacy voice clip */
exports.submitVerification = async (req, res) => {
  try {
    if (req.user.role !== 'female')
      return error(res, 'Only female users submit verification', 403);

    if (req.user.verificationStatus === 'approved')
      return error(res, 'Already verified', 400);

    const audioBuffer = parseBase64Body(req);
    if (!audioBuffer || audioBuffer.length === 0) {
      console.error('[Verification] submit: empty body. headers:', req.headers);
      return error(res, 'Voice clip is required', 400);
    }

    const mimeType = req.headers['x-audio-mime'] || 'audio/wav';
    const { key } = await uploadVoiceClip(req.user._id.toString(), audioBuffer, mimeType);

    await User.findByIdAndUpdate(req.user._id, {
      voiceClipUrl:       key,
      voiceConsentAt:     new Date(),
      verificationStatus: 'pending',
      status:             'active',
    });

    return success(res, { status: 'pending' }, 'Voice clip submitted. Under review.');
  } catch (err) {
    console.error('[Verification] submit error:', err);
    return error(res, 'Failed to upload voice clip. Please try again.', 500);
  }
};

/** GET /api/verification/status */
exports.getStatus = async (req, res) => {
  const user = await User.findById(req.user._id)
    .select('verificationStatus rejectionReason resubmitAllowed verificationVideoUrl voiceClipUrl');

  return success(res, {
    status:          user.verificationStatus,
    rejectionReason: user.rejectionReason,
    resubmitAllowed: user.resubmitAllowed,
    hasVideo:        !!user.verificationVideoUrl,
    hasVoice:        !!user.voiceClipUrl,
  });
};

/** POST /api/verification/resubmit — after rejection */
exports.resubmit = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (user.verificationStatus !== 'rejected')
      return error(res, 'Resubmission only allowed after rejection', 400);

    if (!user.resubmitAllowed)
      return error(res, 'Resubmission not permitted. Contact support.', 403);

    const rawBuffer = parseBase64Body(req);
    if (!rawBuffer || rawBuffer.length === 0)
      return error(res, 'New video is required', 400);

    const mimeType = req.headers['x-video-mime'] || 'video/mp4';

    const { key } = await uploadVerificationVideo(req.user._id.toString(), rawBuffer, mimeType);

    await User.findByIdAndUpdate(req.user._id, {
      verificationVideoUrl: key,
      voiceConsentAt:       new Date(),
      verificationStatus:   'pending',
      rejectionReason:      null,
      resubmitAllowed:      false,
      status:               'active',
    });

    return success(res, { status: 'pending' }, 'Resubmitted for review.');
  } catch (err) {
    console.error('[Verification] resubmit error:', err);
    return error(res, 'Failed to upload. Please try again.', 500);
  }
};
