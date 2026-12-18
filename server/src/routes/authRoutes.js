import { Router } from 'express';
import { getMe, login, logout, register } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

const windowMs = Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000;
const loginMax = Number(process.env.LOGIN_RATE_LIMIT_MAX) || 10;
const registerMax = Number(process.env.REGISTER_RATE_LIMIT_MAX) || 10;

const loginLimiter = createRateLimiter({
  name: 'auth-login',
  windowMs,
  max: loginMax,
  message: 'Too many login attempts. Please wait before trying again.',
});

const registerLimiter = createRateLimiter({
  name: 'auth-register',
  windowMs,
  max: registerMax,
  message: 'Too many registration attempts. Please wait before trying again.',
});

router.post('/register', registerLimiter, register);
router.post('/login', loginLimiter, login);
router.post('/logout', logout);
router.get('/me', requireAuth, getMe);

export default router;
