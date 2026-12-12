const bcrypt = require('bcryptjs');
const User = require('../models/user.model');
const AppError = require('../utils/AppError');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} = require('../utils/jwt');

const SALT_ROUNDS = 12;

async function registerUser({ name, email, password }) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'CONFLICT');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({ name, email, passwordHash });

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  return { user: user.toJSON(), accessToken, refreshToken };
}

async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password', 401, 'UNAUTHORIZED');
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) {
    throw new AppError('Invalid email or password', 401, 'UNAUTHORIZED');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  return { user: user.toJSON(), accessToken, refreshToken };
}

async function refreshSession(refreshToken) {
  if (!refreshToken) {
    throw new AppError('Refresh token is missing', 401, 'UNAUTHORIZED');
  }

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError('Invalid or expired refresh token', 401, 'UNAUTHORIZED');
  }

  const user = await User.findById(payload.sub);
  if (!user || (user.tokenVersion || 0) !== (payload.tokenVersion || 0)) {
    throw new AppError('Session has been revoked', 401, 'UNAUTHORIZED');
  }

  const accessToken = signAccessToken(user);
  return { accessToken, user: user.toJSON() };
}

async function logoutUser(userId) {
  await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } });
}

module.exports = {
  registerUser,
  loginUser,
  refreshSession,
  logoutUser,
};
