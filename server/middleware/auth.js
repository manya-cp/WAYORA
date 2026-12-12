import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Trip } from '../models/Trip.js';
import { AppError } from '../utils/errors.js';
import { isValidObjectId } from '../utils/sanitize.js';

const TRIP_ROLE_RANK = {
  Viewer: 1,
  Planner: 2,
  Leader: 3,
  Admin: 4,
};

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.ACCESS_TOKEN_TTL }
  );
}

export function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      type: 'refresh',
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: `${env.REFRESH_TOKEN_TTL_DAYS}d` }
  );
}

export async function authenticateJWT(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }
    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    const user = await User.findById(decoded.sub).select('-passwordHash -refreshTokens');
    if (!user) {
      throw new AppError('User account not found.', 401, 'UNAUTHORIZED');
    }
    req.user = user;
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    return next(new AppError('Invalid or expired access token.', 401, 'INVALID_TOKEN'));
  }
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
          403,
          'FORBIDDEN'
        )
      );
    }
    next();
  };
}

export function requireTripMembership(minRole = 'Viewer') {
  return async (req, _res, next) => {
    try {
      const tripId = req.params.id || req.params.tripId;
      if (!isValidObjectId(tripId)) {
        throw new AppError('Invalid trip ID.', 400, 'INVALID_ID');
      }

      const trip = await Trip.findById(tripId).populate('members.user', 'name email role preferences');
      if (!trip) {
        throw new AppError('Trip not found.', 404, 'TRIP_NOT_FOUND');
      }

      const userId = req.user._id.toString();
      const isGlobalAdmin = req.user.role === 'Admin';
      const isOwner = trip.owner.toString() === userId;
      const memberRecord = trip.members.find((m) => {
        const mId = m.user?._id?.toString?.() || m.user?.toString?.();
        return mId === userId;
      });

      if (!isGlobalAdmin && !isOwner && !memberRecord) {
        throw new AppError('You do not have access to this trip room.', 403, 'TRIP_FORBIDDEN');
      }

      let effectiveRole = 'Viewer';
      if (isGlobalAdmin) {
        effectiveRole = 'Admin';
      } else if (isOwner) {
        effectiveRole = 'Leader';
      } else if (memberRecord) {
        effectiveRole = memberRecord.role;
      }

      if ((TRIP_ROLE_RANK[effectiveRole] || 0) < (TRIP_ROLE_RANK[minRole] || 1)) {
        throw new AppError(
          `Insufficient permissions in this trip room. Requires ${minRole} role.`,
          403,
          'INSUFFICIENT_TRIP_ROLE'
        );
      }

      req.trip = trip;
      req.tripRole = effectiveRole;
      next();
    } catch (err) {
      next(err);
    }
  };
}
