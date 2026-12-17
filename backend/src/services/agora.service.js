/**
 * Agora RTC Token Service
 *
 * Uses: agora-token (replacement for deprecated agora-access-token)
 *
 * Credentials are loaded from environment variables:
 *   AGORA_APP_ID          (from https://console.agora.io)
 *   AGORA_APP_CERTIFICATE (from https://console.agora.io)
 */

const agoraToken = require('agora-token');
const logger     = require('../utils/logger');
const { APP_ID, APP_CERT, EXPIRY } = require('../config/agora');

// Console-generated temp tokens for demo-channel testing (UIDs 1001/1002)
// Generated from Agora Console → Manage credentials → Generate Temp Token
const DEMO_TOKENS = {
  channelName:   'demo-channel',
  callerToken:   'dev_placeholder_token',
  receiverToken: 'dev_placeholder_token',
  callerUid:     1001,
  receiverUid:   1002,
  appId:         'YOUR_AGORA_APP_ID',
};

/**
 * Generate a publisher RTC token for a uid in a channel.
 * @param {string} channelName  - unique call UUID (Agora channel)
 * @param {number} uid          - numeric Agora UID
 * @returns {string}            - signed RTC token
 */
const generateToken = (channelName, uid) => {
  if (!APP_ID || !APP_CERT) {
    logger.warn('Agora credentials not configured — returning dev placeholder token');
    return `dev_token_${channelName}_${uid}`;
  }

  try {
    const expirationTs = Math.floor(Date.now() / 1000) + EXPIRY;

    // agora-token API
    const token = agoraToken.RtcTokenBuilder.buildTokenWithUid(
      APP_ID,
      APP_CERT,
      channelName,
      uid,
      agoraToken.RtcRole.PUBLISHER,
      expirationTs,
      expirationTs
    );

    return token;
  } catch (err) {
    logger.error(`Agora token generation failed: ${err.message}`);
    throw new Error('Failed to generate call token');
  }
};

/**
 * Generate both caller and receiver tokens for a call.
 * - For 'demo-channel': uses console temp tokens (UIDs 1001/1002)
 * - For all other channels: generates tokens with UIDs 1/2
 */
const generateCallTokens = (channelName) => {
  // Use console temp tokens for demo-channel testing
  if (channelName === DEMO_TOKENS.channelName) {
    logger.info(`[Agora] Using console temp tokens for demo-channel`);
    return {
      callerToken:   DEMO_TOKENS.callerToken,
      receiverToken: DEMO_TOKENS.receiverToken,
      appId:         DEMO_TOKENS.appId,
      channelName,
      callerUid:     DEMO_TOKENS.callerUid,
      receiverUid:   DEMO_TOKENS.receiverUid,
    };
  }

  // Default: generate tokens with UIDs 1 and 2
  return {
    callerToken:   generateToken(channelName, 1),
    receiverToken: generateToken(channelName, 2),
    appId:         APP_ID,
    channelName,
    callerUid:     1,
    receiverUid:   2,
  };
};

module.exports = { generateToken, generateCallTokens };
