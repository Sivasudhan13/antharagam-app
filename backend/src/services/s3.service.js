const { S3Client, DeleteObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { Upload } = require('@aws-sdk/lib-storage');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

/**
 * S3 client configured for Tigris (t3.storage.dev).
 *
 * Key settings for Tigris compatibility:
 *  - requestChecksumCalculation: 'WHEN_REQUIRED' — prevents the SDK from
 *    adding x-amz-checksum-* headers on every request (Tigris returns 403
 *    when these appear on presigned GET URLs).
 *  - responseChecksumValidation: 'WHEN_REQUIRED' — same, on responses.
 */
const s3 = new S3Client({
  region:   process.env.AWS_REGION || 'auto',
  endpoint: process.env.AWS_ENDPOINT_URL_S3,
  credentials: {
    accessKeyId:     process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
  forcePathStyle: true,
  requestChecksumCalculation:  'WHEN_REQUIRED',
  responseChecksumValidation:  'WHEN_REQUIRED',
});

const BUCKET = process.env.AWS_S3_BUCKET || 'atharangam';

/** Build a GetObjectCommand with checksum validation disabled (Tigris compat) */
function getCmd(key) {
  return new GetObjectCommand({
    Bucket: BUCKET,
    Key:    key,
    // Do NOT pass ChecksumMode — Tigris rejects presigned URLs that include
    // x-amz-checksum-mode as a signed header.
  });
}

/** Shared presign options — 2-hour expiry, no checksum headers */
const PRESIGN_OPTS = {
  expiresIn:          7200,
  unhoistableHeaders: new Set(['x-amz-checksum-mode']),
};

/** Short-lived presign (voice clips) */
const PRESIGN_SHORT = {
  expiresIn:          3600,
  unhoistableHeaders: new Set(['x-amz-checksum-mode']),
};

// ── Upload helpers ────────────────────────────────────────────────────────────

async function uploadVoiceClip(userId, buffer, mimeType = 'audio/wav') {
  const ext = mimeType.includes('webm') ? 'webm' : mimeType.includes('mp4') ? 'mp4' : 'wav';
  const key = `voice-clips/${userId}_${Date.now()}.${ext}`;
  await new Upload({ client: s3, params: { Bucket: BUCKET, Key: key, Body: buffer, ContentType: mimeType } }).done();
  const url = await getSignedUrl(s3, getCmd(key), PRESIGN_SHORT);
  return { key, signedUrl: url };
}

async function getVoiceClipSignedUrl(key) {
  if (!key) return null;
  try { return await getSignedUrl(s3, getCmd(key), PRESIGN_SHORT); }
  catch { return null; }
}

async function uploadVerificationVideo(userId, buffer, mimeType = 'video/mp4') {
  const ext = mimeType.includes('webm') ? 'webm' : mimeType.includes('quicktime') ? 'mov' : 'mp4';
  const key = `verification-videos/${userId}_${Date.now()}.${ext}`;
  await new Upload({ client: s3, params: { Bucket: BUCKET, Key: key, Body: buffer, ContentType: mimeType } }).done();
  const url = await getSignedUrl(s3, getCmd(key), PRESIGN_OPTS);
  return { key, signedUrl: url };
}

async function getVideoSignedUrl(key) {
  if (!key) return null;
  try { return await getSignedUrl(s3, getCmd(key), PRESIGN_OPTS); }
  catch { return null; }
}

/**
 * Upload an instruction video to S3.
 */
async function uploadInstructionVideo(videoId, buffer, mimeType = 'video/mp4') {
  const ext = mimeType.includes('webm') ? 'webm' : mimeType.includes('quicktime') ? 'mov' : 'mp4';
  const key = `instruction-videos/${videoId}_${Date.now()}.${ext}`;
  await new Upload({ client: s3, params: { Bucket: BUCKET, Key: key, Body: buffer, ContentType: mimeType } }).done();
  const signedUrl = await getSignedUrl(s3, getCmd(key), PRESIGN_OPTS);
  return { key, signedUrl };
}

/**
 * Generate a fresh signed URL for an instruction video key (called on every read).
 */
async function getInstructionVideoSignedUrl(key) {
  if (!key) return null;
  try { return await getSignedUrl(s3, getCmd(key), PRESIGN_OPTS); }
  catch { return null; }
}

async function deleteInstructionVideo(key) {
  if (!key) return;
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

// ── User file key helpers (account deletion) ─────────────────────────────────

function getUserFileKeys(user) {
  const userId = user._id.toString();
  const files = [
    { value: user.voiceClipUrl,            prefixes: ['voice-clips'] },
    { value: user.verificationVideoUrl,    prefixes: ['verification-videos'] },
    { value: user.bankDetails?.panCardUrl, prefixes: ['pan-cards', 'bank-documents'] },
  ];
  return files.flatMap(({ value, prefixes }) => {
    if (!value) return [];
    let key = value;
    if (/^https?:\/\//i.test(value)) {
      const url = new URL(value);
      key = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      if (key.startsWith(`${BUCKET}/`)) key = key.slice(BUCKET.length + 1);
    }
    const isOwnedKey = prefixes.some(prefix => key.startsWith(`${prefix}/${userId}_`));
    if (!isOwnedKey) throw new Error('Stored user media is not in a recognized user-owned storage path');
    return [key];
  });
}

async function deleteUserFiles(keys) {
  for (const key of keys) {
    await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
  }
}

module.exports = {
  uploadVoiceClip,
  getVoiceClipSignedUrl,
  uploadVerificationVideo,
  getVideoSignedUrl,
  getUserFileKeys,
  deleteUserFiles,
  uploadInstructionVideo,
  getInstructionVideoSignedUrl,
  deleteInstructionVideo,
};
