const rateLimit = require('express-rate-limit');

exports.otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 min
  max: 3,
  message: { success: false, message: 'Too many OTP requests, try again after 10 minutes' },
  standardHeaders: true,
  legacyHeaders: false,
});

exports.authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: 'Too many requests, please slow down' },
});

exports.apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 60,
  message: { success: false, message: 'Rate limit exceeded' },
});
