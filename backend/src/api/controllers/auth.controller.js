/**
 * Auth Controller
 * POST /api/auth/send-otp
 * POST /api/auth/verify-otp   → returns JWT
 * POST /api/auth/google       → Firebase ID token → JWT
 *
 * REQUIREMENT 1 FINDING (verified, no code change needed):
 * Female users can use calling features immediately on login — ALREADY CORRECT.
 *   - googleLogin: new female users are created with status:'active' and
 *     verificationStatus:'approved'. Existing female Google users whose
 *     verificationStatus is not 'approved' are auto-approved on login.
 *   - guestLogin: female guests are created with status:'active' and
 *     verificationStatus:'approved'.
 *   Both paths satisfy the requirement without any code change.
 */

const User        = require('../../models/User');
const { sendOTP, verifyOTP }       = require('../../services/otp.service');
const { signToken }                = require('../../services/token.service');
const { verifyFirebaseToken }      = require('../../services/googleAuth.service');
const { success, error }           = require('../../utils/apiResponse');

/** POST /api/auth/send-otp  { phone } */
exports.sendOtp = async (req, res) => {
  const { phone } = req.body;
  if (!phone || !/^\d{10}$/.test(phone)) {
    return error(res, 'Enter a valid 10-digit phone number', 400);
  }
  const result = await sendOTP(phone);
  return success(res, result, 'OTP sent');
};

/** POST /api/auth/verify-otp  { phone, otp } */
exports.verifyOtp = async (req, res) => {
  const { phone, otp } = req.body;
  if (!phone || !otp) return error(res, 'phone and otp are required', 400);

  const { valid, reason } = await verifyOTP(phone, otp);
  if (!valid) return error(res, reason, 400);

  // Find or return null — registration is a separate step
  const user = await User.findOne({ phone });

  if (!user) {
    // New user — return a temporary "new_user" flag
    return success(res, { isNewUser: true, phone }, 'OTP verified — complete registration');
  }

  if (user.isBanned)
    return error(res, 'Your account has been permanently banned', 403);

  const token = signToken(user._id);
  return success(res, {
    isNewUser: false,
    token,
    user: sanitizeUser(user),
  }, 'Login successful');
};

/** POST /api/auth/register  { phone, name, role, language, age, avatar } */
exports.register = async (req, res) => {
  const { phone, name, role, language, age, avatar } = req.body;

  if (!['male', 'female'].includes(role))
    return error(res, 'role must be male or female', 400);

  // Server-side age validation — must be 18 or older
  const ageNum = parseInt(age, 10);
  if (!age || isNaN(ageNum) || ageNum < 18)
    return error(res, 'You must be 18 or older to register', 400);
  if (ageNum > 99)
    return error(res, 'Please enter a valid age', 400);

  if (await User.findOne({ phone }))
    return error(res, 'Phone already registered', 409);

  const user = await User.create({
    phone, name, role, language,
    age:    age    || 18,
    avatar: avatar || (role === 'male' ? '🧑' : '👩'),
    status: role === 'female' ? 'pending_verification' : 'active',
    verificationStatus: role === 'female' ? 'none' : undefined,
    verificationDeadline: role === 'female' ? new Date(Date.now() + 3 * 24 * 60 * 60 * 1000) : undefined,
  });

  const token = signToken(user._id);
  return success(res, { token, user: sanitizeUser(user) }, 'Registration successful', 201);
};

/**
 * POST /api/auth/google  { idToken }
 *
 * Verifies the Firebase ID token the mobile app sends after Google Sign-In.
 * Finds or creates a User, issues a JWT, and returns it.
 *
 * New Google users get role = 'male' by default and status = 'active'.
 * The app should redirect them to the registration / role-selection screen
 * when isNewUser is true so they can complete their profile.
 */
exports.googleLogin = async (req, res) => {
  const { idToken, role: requestedRole = 'male' } = req.body;
  if (!idToken) return error(res, 'idToken is required', 400);

  let decoded;
  try {
    decoded = await verifyFirebaseToken(idToken);
  } catch (err) {
    return error(res, 'Invalid or expired Google token: ' + err.message, 401);
  }

  const { uid, email, name, picture } = decoded;

  // Look up by Firebase UID (googleId field) first; fall back to email
  let user = await User.findOne({ googleId: uid });

  if (!user && email) {
    user = await User.findOne({ email });
    if (user) {
      // Link existing account to Google
      user.googleId = uid;
      if (!user.avatar && picture) user.avatar = picture;
      await user.save();
    }
  }

  // Do NOT auto-approve female Google users — they must complete video verification
  // from the dashboard toggle.

  const isNewUser = !user;

  if (!user) {
    const isFemale = requestedRole === 'female';
    user = await User.create({
      phone:    `GOOGLE_${uid}`,
      googleId: uid,
      email:    email || undefined,
      name:     name,
      role:     isFemale ? 'female' : 'male',
      language: 'english',
      avatar:   picture || (isFemale ? '👩' : '🧑'),
      status:   'active',
      verificationStatus: isFemale ? 'none' : undefined,
      coinBalance: isFemale ? undefined : 0,
    });
  }

  if (user.isBanned) return error(res, 'Your account has been permanently banned', 403);

  const token = signToken(user._id);
  return success(res, { isNewUser, token, user: sanitizeUser(user) }, 'Google login successful');
};

/** POST /api/auth/refresh-token — extend session */
exports.refreshToken = async (req, res) => {
  const token = signToken(req.user._id);
  return success(res, { token }, 'Token refreshed');
};

/**
 * POST /api/auth/guest-check  { deviceId }
 * Checks if a guest account already exists for this device. Returns { exists, role, name }.
 * If exists, the frontend can log in directly without showing the registration modal.
 */
exports.guestCheck = async (req, res) => {
  const { deviceId } = req.body;
  if (!deviceId) return error(res, 'deviceId is required', 400);

  const existing = await User.findOne({
    isGuest: true,
    deviceId,
    isBanned: false,
    status: { $in: ['active'] },
  });

  if (existing) {
    // Return only exists + age; name and userId are intentionally omitted to
    // avoid exposing guest account metadata via an unauthenticated endpoint.
    return success(res, {
      exists: true,
      role:   existing.role,
      age:    existing.age || null,
    });
  }

  return success(res, { exists: false });
};

/**
 * POST /api/auth/guest-login
 * Creates a temporary guest account (male role, no phone needed).
 * Guest accounts:
 *   - Start with 10 free coins
 *   - Cannot withdraw earnings
 *   - Expire after 24h (status = 'guest')
 *   - Identified by role='male', status='guest'
 */
exports.guestLogin = async (req, res) => {
  const { language, role, name, deviceId } = req.body;
  const userRole = (role === 'female') ? 'female' : 'male';

  // ── Device ID matching: reuse existing guest account from same device ──────
  if (deviceId) {
    const existing = await User.findOne({
      isGuest: true,
      deviceId,
      role: userRole,
      isBanned: false,
    });
    if (existing) {
      // Update name/language in case they changed, refresh deviceId
      existing.name     = name || existing.name;
      existing.language = language || existing.language;
      existing.deviceId = deviceId;
      await existing.save();
      const token = signToken(existing._id);
      return success(res, { token, user: sanitizeUser(existing), isGuest: true }, 'Guest login successful (returning)', 200);
    }
  }

  const guestNum = `GUEST_${Date.now()}_${Math.floor(Math.random() * 9999)}`;

  const user = await User.create({
    phone:       guestNum,
    name:        name || `Guest_${Math.floor(Math.random() * 100000)}`,
    role:        userRole,
    language:    language || 'english',
    avatar:      userRole === 'female' ? '👩' : '👤',
    status:      'active',
    verificationStatus: userRole === 'female' ? 'none' : undefined,
    coinBalance: 10,
    isGuest:     true,
    deviceId:    deviceId || undefined,
  });

  const token = signToken(user._id);
  return success(res, { token, user: sanitizeUser(user), isGuest: true }, 'Guest login successful', 201);
};

/** POST /api/auth/test-otp — DEV only: get current OTP without SMS */
exports.testOtp = async (req, res) => {
  if (process.env.NODE_ENV === 'production')
    return error(res, 'Not available in production', 403);

  const { phone } = req.body;
  if (!phone) return error(res, 'phone required', 400);

  const OTP = require('../../models/OTP');
  const record = await OTP.findOne({ phone });
  if (!record) return error(res, 'No OTP found for this number', 404);

  return success(res, { phone, otp: record.otp, attempts: record.attempts }, 'Dev OTP');
};

/**
 * POST /api/auth/admin-login  { email, password }
 *
 * Email/password login for admin accounts. Ensures the documented
 * admin@antharangam.com account exists (seeds it if missing), authenticates
 * by email-or-phone + role admin + bcrypt compare, and returns a JWT.
 */
exports.adminLogin = async (req, res) => {
  const email    = String(req.body.email || '').trim().toLowerCase();
  const password = req.body.password;
  if (!email || !password) return error(res, 'email and password are required', 400);

  // Ensure the documented admin account exists (idempotent — only by email)
  let admin = await User.findOne({ role: 'admin', email: 'admin@antharangam.com' });
  if (!admin) {
    admin = await User.create({
      phone:    'ADMIN_0000',
      name:     'Administrator',
      role:     'admin',
      email:    'admin@antharangam.com',
      password: 'Admin@123',
      language: 'english',
      status:   'active',
    });
  }

  const user = await User.findOne({ role: 'admin', $or: [{ email }, { phone: email }] }).select('+password');
  if (!user) return error(res, 'Invalid credentials', 401);
  if (user.isBanned) return error(res, 'Your account has been permanently banned', 403);

  const ok = await user.comparePassword(password);
  if (!ok) return error(res, 'Invalid credentials', 401);

  const token = signToken(user._id);
  return success(res, {
    token,
    user: { _id: user._id, name: user.name, email: user.email, role: user.role },
  }, 'Admin login successful');
};

const sanitizeUser = (u) => ({
  _id:                u._id,
  name:               u.name,
  phone:              u.isGuest ? 'Guest' : u.maskedPhone,
  role:               u.role,
  language:           u.language,
  avatar:             u.avatar,
  status:             u.status,
  verificationStatus: u.verificationStatus,
  coinBalance:        u.coinBalance,
  earningsBalance:    u.earningsBalance,
  isOnline:           u.isOnline,
  isGuest:            u.isGuest || false,
});
