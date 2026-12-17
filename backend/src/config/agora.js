/**
 * Agora configuration constants.
 */
const APP_ID   = process.env.AGORA_APP_ID;
const APP_CERT = process.env.AGORA_APP_CERTIFICATE;
const EXPIRY   = parseInt(process.env.AGORA_TOKEN_EXPIRY_SECONDS || '3600', 10);

module.exports = { APP_ID, APP_CERT, EXPIRY };
