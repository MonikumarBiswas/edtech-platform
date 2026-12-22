
const crypto = require('crypto');

// Generate a cryptographically secure 6-digit OTP
const generateOtp = () => {
    return crypto.randomInt(0, 1000000)
        .toString()
        .padStart(6, '0');
};


// Hash OTP using HMAC-SHA256
const hashOtp = (otp) => {

    const secret = process.env.OTP_SECRET;

    if (!secret) {
        throw new Error('OTP_SECRET is not configured');
    }

    return crypto
        .createHmac('sha256', secret)
        .update(otp)
        .digest('hex');
};


// Verify OTP against stored hash
const verifyOtp = (otp, storedHash) => {

    if (
        typeof otp !== 'string' ||
        !/^\d{6}$/.test(otp) ||
        typeof storedHash !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(storedHash)
    ) {
        return false;
    }

    const inputHash = hashOtp(otp);

    const inputBuffer = Buffer.from(inputHash, 'hex');
    const storedBuffer = Buffer.from(storedHash, 'hex');

    return crypto.timingSafeEqual(
        inputBuffer,
        storedBuffer
    );
};


// Generate a secure random token
const generateSecureToken = () => {
    return crypto.randomBytes(32).toString('hex');
};


// Hash a secure token before database storage
const hashToken = (token) => {
    return crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');
};


module.exports = {
    generateOtp,
    hashOtp,
    verifyOtp,
    generateSecureToken,
    hashToken
};
