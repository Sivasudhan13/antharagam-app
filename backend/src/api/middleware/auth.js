const jwt    = require('jsonwebtoken');
const User   = require('../../models/User');
const { error } = require('../../utils/apiResponse');

/** Verify JWT, attach req.user */
const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return error(res, 'Not authorised — no token', 401);
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-notifications');
    if (!user)           return error(res, 'User not found', 401);
    if (user.isBanned)   return error(res, 'Your account has been banned', 403);
    if (user.status === 'suspended') return error(res, 'Account suspended', 403);
    req.user = user;
    next();
  } catch {
    return error(res, 'Token invalid or expired', 401);
  }
};

/** Role gate — usage: authorize('admin') or authorize('female') */
const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return error(res, `Role '${req.user.role}' cannot access this resource`, 403);
  }
  next();
};

/** Female must be verified */
const requireVerified = (req, res, next) => {
  if (req.user.role === 'female' && req.user.verificationStatus !== 'approved') {
    return error(res, 'Your account is pending verification', 403);
  }
  next();
};

module.exports = { protect, authorize, requireVerified };
