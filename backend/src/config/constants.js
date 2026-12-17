/**
 * Shared rate constants — imported from env with defaults.
 * Import from here instead of defining inline in controllers.
 */
const COIN_RATES = {
  audio: parseInt(process.env.AUDIO_COIN_RATE || '3', 10),
  video: parseInt(process.env.VIDEO_COIN_RATE || '8', 10),
};
const EARN_RATES = {
  audio: parseInt(process.env.AUDIO_EARN_RATE || '3', 10),
  video: parseInt(process.env.VIDEO_EARN_RATE || '8', 10),
};
const MIN_WITHDRAWAL = parseFloat(process.env.MIN_WITHDRAWAL || '100');
const TDS_RATE       = parseFloat(process.env.TDS_RATE      || '0.10');

module.exports = { COIN_RATES, EARN_RATES, MIN_WITHDRAWAL, TDS_RATE };
