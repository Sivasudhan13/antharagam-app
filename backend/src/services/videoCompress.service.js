/**
 * videoCompress.service.js
 * Compress an MP4 buffer using ffmpeg before uploading to S3.
 * Target: ~720p, CRF 28 (good quality / small size ~1-3 MB for 10s).
 */

const ffmpeg   = require('fluent-ffmpeg');
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
const path     = require('path');
const fs       = require('fs');
const os       = require('os');

ffmpeg.setFfmpegPath(ffmpegPath);

/**
 * Compress an MP4 buffer.
 * @param {Buffer} inputBuffer  Raw video bytes from the mobile client
 * @param {string} [mimeType]   Source MIME ('video/mp4', 'video/quicktime', etc.)
 * @returns {Promise<Buffer>}   Compressed MP4 buffer
 */
async function compressVideo(inputBuffer, mimeType = 'video/mp4') {
  const ext = mimeType.includes('quicktime') ? '.mov' : '.mp4';
  const tmpIn  = path.join(os.tmpdir(), `verif_in_${Date.now()}${ext}`);
  const tmpOut = path.join(os.tmpdir(), `verif_out_${Date.now()}.mp4`);

  // Write input buffer to temp file
  fs.writeFileSync(tmpIn, inputBuffer);

  return new Promise((resolve, reject) => {
    ffmpeg(tmpIn)
      .outputOptions([
        '-vf scale=720:-2',    // max 720p, keep aspect ratio
        '-c:v libx264',
        '-crf 28',             // quality: 23=default, 28=smaller file
        '-preset fast',
        '-c:a aac',
        '-b:a 64k',
        '-movflags +faststart',// streaming-friendly
        '-t 12',               // cap at 12 seconds
      ])
      .output(tmpOut)
      .on('end', () => {
        const outBuf = fs.readFileSync(tmpOut);
        fs.unlink(tmpIn,  () => {});
        fs.unlink(tmpOut, () => {});
        resolve(outBuf);
      })
      .on('error', (err) => {
        fs.unlink(tmpIn,  () => {});
        fs.unlink(tmpOut, () => {});
        reject(err);
      })
      .run();
  });
}

module.exports = { compressVideo };
