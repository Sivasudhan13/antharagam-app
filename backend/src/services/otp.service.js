/**
 * OTP Service — Twilio SMS
 *
 * Credentials:
 *   TWILIO_ACCOUNT_SID = <TWILIO_ACCOUNT_SID>  (Account SID, starts AC)
 *   TWILIO_AUTH_TOKEN  = <TWILIO_AUTH_TOKEN>   (Primary Auth Token)
 *   TWILIO_PHONE_NUMBER= <TWILIO_PHONE_NUMBER> (Sender — must be Twilio number)
 *
 * NODE_ENV=development → OTP returned in API response (no SMS)
 * NODE_ENV=production  → real SMS sent via Twilio
 */

const twilio = require('twilio');
const OTP    = require('../models/OTP');
const logger = require('../utils/logger');

let _client = null;
const getClient = () => {
  if (!_client) {
    _client = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );
  }
  return _client;
};

const generate6Digit = () =>
  String(Math.floor(100000 + Math.random() * 900000));

/** Send OTP. DEV: returns OTP in response. PROD: sends real SMS. */
const sendOTP = async (phone) => {
  const otp = generate6Digit();

  await OTP.findOneAndUpdate(
    { phone },
    { otp, attempts: 0, createdAt: new Date() },
    { upsert: true, new: true }
  );

  // ── Development: skip SMS ─────────────────────────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    logger.info(`[DEV OTP] +91${phone} → ${otp}`);
    return { sent: true, dev_otp: otp };
  }

  // ── Production: send via Twilio ───────────────────────────────────────────
  const toNumber = phone.startsWith('+') ? phone : `+91${phone}`;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  try {
    const msg = await getClient().messages.create({
      body: `Your ANTHARANGAM OTP is: ${otp}\nValid for ${process.env.OTP_EXPIRY_MINUTES || 5} minutes. Do not share.`,
      from: fromNumber,
      to:   toNumber,
    });
    logger.info(`SMS sent → ${toNumber} | SID: ${msg.sid} | Status: ${msg.status}`);
    return { sent: true, sid: msg.sid };
  } catch (err) {
    logger.error(`Twilio error for ${toNumber}: [${err.code}] ${err.message}`);

    // Return specific actionable errors
    if (err.code === 21608) throw new Error('The number +91' + phone + ' is not verified on your Twilio trial account. Verify it at console.twilio.com → Verified Caller IDs, or upgrade your Twilio plan.');
    if (err.code === 21211) throw new Error('Invalid phone number format.');
    if (err.code === 21606) throw new Error('Twilio sender number is not enabled for SMS to India.');
    if (err.code === 20003) throw new Error('Twilio authentication failed. Check TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN in .env');
    throw new Error(`SMS failed: ${err.message}`);
  }
};

/** Verify OTP. Returns { valid, reason }. */
const verifyOTP = async (phone, otp) => {
  const record = await OTP.findOne({ phone });
  if (!record)           return { valid: false, reason: 'OTP expired or not sent. Request a new one.' };
  if (record.attempts >= 5) {
    await OTP.deleteOne({ phone });
    return { valid: false, reason: 'Too many failed attempts. Request a new OTP.' };
  }
  if (record.otp !== String(otp)) {
    await OTP.updateOne({ phone }, { $inc: { attempts: 1 } });
    return { valid: false, reason: `Incorrect OTP. ${5 - record.attempts - 1} attempts left.` };
  }
  await OTP.deleteOne({ phone });
  return { valid: true };
};

module.exports = { sendOTP, verifyOTP };
