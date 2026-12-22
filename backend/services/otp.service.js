
const {
    generateOtp,
    hashOtp,
    verifyOtp
} = require('../utils/otp.utils');

const {
    createOtpChallenge,
    verifyEmailOtp,
    resetPasswordWithOtp
} = require('../models/otp.model');

const { sendOtpEmail } = require('../config/email');

const OTP_EXPIRY_MINUTES = Number(
    process.env.OTP_EXPIRY_MINUTES || 2
);


// Generate, store and send email verification OTP
const sendVerificationOtp = async (user) => {

    const otp = generateOtp();
    const otpHash = hashOtp(otp);

    await createOtpChallenge({
        userId: user.user_id,
        purpose: 'email_verification',
        channel: 'email',
        destination: user.email,
        otpHash,
        expiryMinutes: OTP_EXPIRY_MINUTES
    });

    await sendOtpEmail({
        email: user.email,
        otp,
        purpose: 'email_verification'
    });
};


// Verify email
const verifyEmail = async (user, otp) => {

    return verifyEmailOtp({
        userId: user.user_id,
        otp,
        verifyOtp
    });
};


// Generate and send password-reset OTP
const sendPasswordResetOtp = async (user) => {

    const otp = generateOtp();
    const otpHash = hashOtp(otp);

    await createOtpChallenge({
        userId: user.user_id,
        purpose: 'password_reset',
        channel: 'email',
        destination: user.email,
        otpHash,
        expiryMinutes: OTP_EXPIRY_MINUTES
    });

    await sendOtpEmail({
        email: user.email,
        otp,
        purpose: 'password_reset'
    });
};


// Reset password
const resetPassword = async (user, otp, passwordHash) => {

    return resetPasswordWithOtp({
        userId: user.user_id,
        otp,
        verifyOtp,
        passwordHash
    });
};


module.exports = {
    sendVerificationOtp,
    verifyEmail,
    sendPasswordResetOtp,
    resetPassword
};
