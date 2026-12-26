
const express = require('express');
const { rateLimit } = require('express-rate-limit');

const {
    register,
    login,
    verifyEmailController,
    resendVerification,
    forgotPasswordController,
    resetPasswordController
} = require('../controllers/auth.controller');

const {
    authenticateUser
} = require('../middlewares/auth.middleware');

const router = express.Router();

const createLimiter = (limit, message) => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        success: false,
        message
    }
});

// Registration and login
const registerLimiter = createLimiter(
    5,
    'Too many registration attempts. Try again later.'
);

const loginLimiter = createLimiter(
    5,
    'Too many login attempts. Try again later.'
);

// OTP operations
const otpRequestLimiter = createLimiter(
    5,
    'Too many OTP requests. Try again later.'
);

const otpVerifyLimiter = createLimiter(
    10,
    'Too many OTP verification attempts. Try again later.'
);


// Register
router.post('/register', registerLimiter, register);
//teacher register 
//router.post('/teacher-register', registerLimiter, register);

// Login
router.post('/login', loginLimiter, login);

// teacher login 
router.post('/teacher-login', loginLimiter, login);

// Email verification
router.post(
    '/verify-email',
    otpVerifyLimiter,
    verifyEmailController
);

// Resend email verification OTP
router.post(
    '/resend-verification',
    otpRequestLimiter,
    resendVerification
);

// Forgot password
router.post(
    '/forgot-password',
    otpRequestLimiter,
    forgotPasswordController
);

// Reset password using OTP
router.post(
    '/reset-password',
    otpVerifyLimiter,
    resetPasswordController
);

// Protected test route
router.get('/protected', authenticateUser, (req, res) => {
    res.status(200).json({
        success: true,
        message: 'You are authenticated!',
        user: req.user
    });
});

module.exports = router;
