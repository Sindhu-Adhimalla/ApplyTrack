import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import RevokedToken from '../models/RevokedToken.js';
import { AppError, asyncHandler } from './errorHandler.js';

/**
 * Retrieve the JWT signing secret from environment configuration.
 * @returns {string}
 */
export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured.');
  }
  return secret;
}

/**
 * Compute a deterministic SHA-256 hash of a raw JWT for safe revocation storage.
 * @param {string} token
 * @returns {string}
 */
export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Express middleware that authenticates requests using a Bearer JWT.
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please log in.', 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication token is missing.', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch {
    throw new AppError('Your session has expired or is invalid. Please log in again.', 401);
  }

  const tokenHash = hashToken(token);
  const isRevoked = await RevokedToken.exists({ tokenHash });
  if (isRevoked) {
    throw new AppError('Your session has been logged out. Please log in again.', 401);
  }

  const user = await User.findById(decoded.userId).select('_id name email');
  if (!user) {
    throw new AppError('User account no longer exists.', 401);
  }

  req.user = user;
  req.authToken = token;
  req.authDecoded = decoded;
  next();
});
