import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { sanitizeString, isValidEmail, sanitizeStringArray } from '../utils/sanitize.js';
import { signAccessToken, signRefreshToken } from '../middleware/auth.js';

const REFRESH_COOKIE_NAME = 'wayora_refresh';

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function setRefreshCookie(req, res, refreshToken) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: Boolean(isHttps),
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: Boolean(isHttps),
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
}

function clearRefreshCookie(req, res) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: Boolean(isHttps),
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: Boolean(isHttps),
    path: '/api/auth',
  });
}

function verifyCookieOrigin(req) {
  const origin = req.headers.origin;
  const xRequestedWith = req.headers['x-requested-with'];
  if (xRequestedWith) return true;
  if (!origin) return true;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  try {
    const parsedOrigin = new URL(origin);
    if (host && parsedOrigin.host === host) return true;
    if (env.APP_URL && origin.startsWith(env.APP_URL)) return true;
  } catch {
    return false;
  }
  return false;
}

export const register = asyncHandler(async (req, res) => {
  const name = sanitizeString(req.body.name, 80);
  const email = sanitizeString(req.body.email, 120).toLowerCase();
  const password = String(req.body.password || '');
  const confirmPassword = String(req.body.confirmPassword || '');
  const requestedRole = sanitizeString(req.body.role || 'Planner', 20);

  if (name.length < 2) throw new AppError('Name must be at least 2 characters.', 400, 'VALIDATION_ERROR');
  if (!isValidEmail(email)) throw new AppError('Please provide a valid email address.', 400, 'VALIDATION_ERROR');
  if (password.length < 8) throw new AppError('Password must be at least 8 characters.', 400, 'VALIDATION_ERROR');
  if (password !== confirmPassword) throw new AppError('Passwords do not match.', 400, 'VALIDATION_ERROR');

  // Self-registration supports Viewer, Planner, or Leader; Admin is reserved for secure bootstrap/assignment
  const allowedSelfRoles = ['Viewer', 'Planner', 'Leader'];
  const role = allowedSelfRoles.includes(requestedRole) ? requestedRole : 'Planner';

  const existing = await User.findOne({ email });
  if (existing) throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');

  const passwordHash = await bcrypt.hash(password, 10);
  const user = new User({
    name,
    email,
    passwordHash,
    role,
    preferences: {
      dietaryTags: sanitizeStringArray(req.body.dietaryTags),
      budgetCeilingCents: Math.max(0, Math.round(Number(req.body.budgetCeilingCents) || 250000)),
      homeCity: sanitizeString(req.body.homeCity || '', 80),
    },
  });

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  user.refreshTokens.push({
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000),
  });
  await user.save();

  setRefreshCookie(req, res, refreshToken);
  res.status(201).json({
    success: true,
    data: {
      accessToken,
      user: user.toSafeJSON(),
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const email = sanitizeString(req.body.email, 120).toLowerCase();
  const password = String(req.body.password || '');

  if (!isValidEmail(email) || !password) {
    throw new AppError('Email and password are required.', 400, 'VALIDATION_ERROR');
  }

  const user = await User.findOne({ email });
  if (!user) throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');

  // Prune expired refresh tokens and issue a fresh one
  const now = new Date();
  user.refreshTokens = user.refreshTokens.filter((t) => t.expiresAt > now).slice(-4);

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  user.refreshTokens.push({
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000),
  });
  await user.save();

  setRefreshCookie(req, res, refreshToken);
  res.json({
    success: true,
    data: {
      accessToken,
      user: user.toSafeJSON(),
    },
  });
});

export const refreshSession = asyncHandler(async (req, res) => {
  if (!verifyCookieOrigin(req)) {
    throw new AppError('Invalid request origin.', 403, 'FORBIDDEN');
  }
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!token) {
    throw new AppError('No refresh token found.', 401, 'NO_REFRESH_TOKEN');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
  } catch {
    clearRefreshCookie(req, res);
    throw new AppError('Refresh token invalid or expired.', 401, 'INVALID_REFRESH_TOKEN');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    clearRefreshCookie(req, res);
    throw new AppError('User not found.', 401, 'UNAUTHORIZED');
  }

  const incomingHash = hashToken(token);
  const now = new Date();
  const tokenRecord = user.refreshTokens.find(
    (t) => t.tokenHash === incomingHash && t.expiresAt > now
  );

  if (!tokenRecord) {
    // Possible token reuse: revoke all sessions
    user.refreshTokens = [];
    await user.save();
    clearRefreshCookie(req, res);
    throw new AppError('Refresh session revoked or expired.', 401, 'REFRESH_REVOKED');
  }

  // Rotate refresh token
  user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== incomingHash && t.expiresAt > now);
  const newRefreshToken = signRefreshToken(user);
  const newAccessToken = signAccessToken(user);

  user.refreshTokens.push({
    tokenHash: hashToken(newRefreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000),
  });
  await user.save();

  setRefreshCookie(req, res, newRefreshToken);
  res.json({
    success: true,
    data: {
      accessToken: newAccessToken,
      user: user.toSafeJSON(),
    },
  });
});

export const getSessionStatus = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!token) {
    return res.json({
      success: true,
      data: { authenticated: false, accessToken: null, user: null },
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
  } catch {
    clearRefreshCookie(req, res);
    return res.json({
      success: true,
      data: { authenticated: false, accessToken: null, user: null },
    });
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    clearRefreshCookie(req, res);
    return res.json({
      success: true,
      data: { authenticated: false, accessToken: null, user: null },
    });
  }

  const incomingHash = hashToken(token);
  const now = new Date();
  const tokenRecord = user.refreshTokens.find(
    (t) => t.tokenHash === incomingHash && t.expiresAt > now
  );

  if (!tokenRecord) {
    clearRefreshCookie(req, res);
    return res.json({
      success: true,
      data: { authenticated: false, accessToken: null, user: null },
    });
  }

  // Rotate refresh token on valid session restore
  user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== incomingHash && t.expiresAt > now);
  const newRefreshToken = signRefreshToken(user);
  const newAccessToken = signAccessToken(user);

  user.refreshTokens.push({
    tokenHash: hashToken(newRefreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000),
  });
  await user.save();

  setRefreshCookie(req, res, newRefreshToken);
  return res.json({
    success: true,
    data: {
      authenticated: true,
      accessToken: newAccessToken,
      user: user.toSafeJSON(),
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  if (token) {
    try {
      const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
      const user = await User.findById(decoded.sub);
      if (user) {
        const targetHash = hashToken(token);
        user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== targetHash);
        await user.save();
      }
    } catch {
      // Ignore invalid token during logout
    }
  }
  clearRefreshCookie(req, res);
  res.json({ success: true, data: { loggedOut: true } });
});

export const getMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: { user: req.user.toSafeJSON() },
  });
});

export const getAdminBootstrapStatus = asyncHandler(async (_req, res) => {
  const adminCount = await User.countDocuments({ role: 'Admin' });
  res.json({
    success: true,
    data: {
      hasAdmin: adminCount > 0,
      canClaimInitialAdmin: adminCount === 0,
    },
  });
});

export const claimInitialAdmin = asyncHandler(async (req, res) => {
  const adminCount = await User.countDocuments({ role: 'Admin' });
  if (adminCount > 0) {
    throw new AppError('An Admin account has already been initialized.', 403, 'ADMIN_ALREADY_CLAIMED');
  }

  const name = sanitizeString(req.body.name, 80);
  const email = sanitizeString(req.body.email, 120).toLowerCase();
  const password = String(req.body.password || '');
  const confirmPassword = String(req.body.confirmPassword || '');

  if (name.length < 2) throw new AppError('Name must be at least 2 characters.', 400, 'VALIDATION_ERROR');
  if (!isValidEmail(email)) throw new AppError('Valid email required.', 400, 'VALIDATION_ERROR');
  if (password.length < 8) throw new AppError('Password must be at least 8 characters.', 400, 'VALIDATION_ERROR');
  if (password !== confirmPassword) throw new AppError('Passwords do not match.', 400, 'VALIDATION_ERROR');

  const existing = await User.findOne({ email });
  if (existing) throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');

  const passwordHash = await bcrypt.hash(password, 10);
  const adminUser = new User({
    name,
    email,
    passwordHash,
    role: 'Admin',
  });

  const accessToken = signAccessToken(adminUser);
  const refreshToken = signRefreshToken(adminUser);
  adminUser.refreshTokens.push({
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000),
  });
  await adminUser.save();

  setRefreshCookie(req, res, refreshToken);
  res.status(201).json({
    success: true,
    data: {
      accessToken,
      user: adminUser.toSafeJSON(),
    },
  });
});
