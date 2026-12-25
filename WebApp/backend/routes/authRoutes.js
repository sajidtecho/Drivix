import express from 'express';
import { registerUser, loginUser, getUserProfile, authGoogle, authPhone, updateUserProfile, getAllUsers, updateUserPlan, getPublicStats, verifyEmailOtp, resendEmailOtp, sendPublicEmailOtp, verifyPublicEmailOtp, forgotPassword, resetPassword } from '../controllers/authController.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';
import { createRateLimiter } from '../middleware/rateLimitMiddleware.js';

const router = express.Router();

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many login attempts. Please try again in 15 minutes.',
});

const registerLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'Too many registration attempts. Please try again later.',
});

const otpSendLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Too many OTP requests. Please wait 15 minutes before requesting another code.',
});

const otpVerifyLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many OTP verification attempts. Please try again in 15 minutes.',
});

router.post('/register', registerLimiter, registerUser);
router.post('/login', loginLimiter, loginUser);
router.post('/google', loginLimiter, authGoogle);
router.post('/phone', loginLimiter, authPhone);
router.post('/verify-email-otp', otpVerifyLimiter, verifyEmailOtp);
router.post('/resend-email-otp', otpSendLimiter, resendEmailOtp);
router.post('/send-public-otp', otpSendLimiter, sendPublicEmailOtp);
router.post('/verify-public-otp', otpVerifyLimiter, verifyPublicEmailOtp);
router.post('/forgot-password', otpSendLimiter, forgotPassword);
router.post('/reset-password', otpVerifyLimiter, resetPassword);
router.get('/public-stats', getPublicStats);
router.get('/profile', protect, getUserProfile);
router.put('/profile', protect, updateUserProfile);
router.get('/users', protect, adminOnly, getAllUsers);
router.put('/users/:id/plan', protect, adminOnly, updateUserPlan);

export default router;
