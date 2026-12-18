import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import RevokedToken from '../models/RevokedToken.js';
import { getJwtSecret, hashToken } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { validateLoginInput, validateRegisterInput } from '../utils/validators.js';

function signAuthToken(userId) {
  return jwt.sign(
    { userId: userId.toString(), jti: crypto.randomUUID() },
    getJwtSecret(),
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    }
  );
}

function formatUserResponse(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
  };
}

/**
 * POST /api/auth/register
 */
export const register = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateRegisterInput(req.body);
  if (!valid) {
    throw new AppError('Please fix the highlighted registration errors.', 400, errors);
  }

  const existingUser = await User.findOne({ email: data.email });
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409, {
      email: 'This email is already registered',
    });
  }

  const user = await User.create(data);
  const token = signAuthToken(user._id);

  res.status(201).json({
    message: 'Account created successfully',
    token,
    user: formatUserResponse(user),
  });
});

/**
 * POST /api/auth/login
 */
export const login = asyncHandler(async (req, res) => {
  const { valid, errors, data } = validateLoginInput(req.body);
  if (!valid) {
    throw new AppError('Please provide a valid email and password.', 400, errors);
  }

  const user = await User.findOne({ email: data.email }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isPasswordValid = await user.comparePassword(data.password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signAuthToken(user._id);

  res.status(200).json({
    message: 'Logged in successfully',
    token,
    user: formatUserResponse(user),
  });
});

/**
 * GET /api/auth/me
 */
export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    user: formatUserResponse(req.user),
  });
});

/**
 * POST /api/auth/logout
 * Safely revokes the presented Bearer token (without affecting other sessions)
 * while still returning 200 if called without a token.
 */
export const logout = asyncHandler(async (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const decoded = jwt.verify(token, getJwtSecret());
        if (decoded?.userId) {
          const expiresAt = decoded.exp
            ? new Date(decoded.exp * 1000)
            : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
          await RevokedToken.updateOne(
            { tokenHash: hashToken(token) },
            {
              $setOnInsert: {
                tokenHash: hashToken(token),
                user: decoded.userId,
                expiresAt,
              },
            },
            { upsert: true }
          );
        }
      } catch {
        // Expired or invalid tokens do not need revocation; logout remains idempotent.
      }
    }
  }

  res.status(200).json({
    message: 'Logged out successfully',
  });
});
