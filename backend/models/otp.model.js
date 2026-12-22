
const { pool } = require('../config/db');

// Create OTP and invalidate previous challenges
const createOtpChallenge = async ({
    userId,
    purpose,
    channel,
    destination,
    otpHash,
    expiryMinutes
}) => {

    if (
        !Number.isInteger(expiryMinutes) ||
        expiryMinutes < 1 ||
        expiryMinutes > 15
    ) {
        throw new Error('Invalid OTP expiry configuration.');
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [users] = await connection.execute(
            'SELECT user_id FROM users WHERE user_id = ? FOR UPDATE',
            [userId]
        );

        if (users.length === 0) {
            throw new Error('User not found.');
        }

        await connection.execute(
            `UPDATE otp_challenges
             SET consumed_at = UTC_TIMESTAMP()
             WHERE user_id = ?
             AND purpose = ?
             AND consumed_at IS NULL`,
            [userId, purpose]
        );

        const [result] = await connection.execute(
            `INSERT INTO otp_challenges
             (user_id, purpose, channel, destination, otp_hash, expires_at)
             VALUES (?, ?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE))`,
            [
                userId,
                purpose,
                channel,
                destination,
                otpHash,
                expiryMinutes
            ]
        );

        await connection.commit();

        return result.insertId;

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};


// Common OTP verification transaction
const verifyOtpAndUpdate = async ({
    userId,
    purpose,
    otp,
    verifyOtp,
    updateAccount
}) => {

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // Lock user and retrieve current email
        const [users] = await connection.execute(
            `SELECT user_id, email
             FROM users
             WHERE user_id = ?
             FOR UPDATE`,
            [userId]
        );

        if (users.length === 0) {
            await connection.rollback();
            return { status: 'not_found' };
        }

        // Lock the latest active OTP for this user's current email
        const [rows] = await connection.execute(
            `SELECT
                otp_id,
                otp_hash,
                attempts,
                (expires_at <= UTC_TIMESTAMP()) AS expired
             FROM otp_challenges
             WHERE user_id = ?
             AND purpose = ?
             AND destination = ?
             AND channel = 'email'
             AND consumed_at IS NULL
             ORDER BY otp_id DESC
             LIMIT 1
             FOR UPDATE`,
            [
                userId,
                purpose,
                users[0].email
            ]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return { status: 'not_found' };
        }

        const challenge = rows[0];
        const attempts = Number(challenge.attempts);

        // Check expiry
        if (Number(challenge.expired) === 1) {

            await connection.execute(
                `UPDATE otp_challenges
                 SET consumed_at = UTC_TIMESTAMP()
                 WHERE otp_id = ?`,
                [challenge.otp_id]
            );

            await connection.commit();

            return { status: 'expired' };
        }

        // Check maximum attempts
        if (attempts >= 5) {
            await connection.commit();
            return { status: 'locked' };
        }

        // Verify OTP
        if (!verifyOtp(otp, challenge.otp_hash)) {

            const nextAttempts = attempts + 1;

            await connection.execute(
                `UPDATE otp_challenges
                 SET attempts = ?,
                     consumed_at = CASE
                         WHEN ? >= 5 THEN UTC_TIMESTAMP()
                         ELSE consumed_at
                     END
                 WHERE otp_id = ?`,
                [
                    nextAttempts,
                    nextAttempts,
                    challenge.otp_id
                ]
            );

            await connection.commit();

            return {
                status: nextAttempts >= 5 ? 'locked' : 'invalid',
                attemptsRemaining: Math.max(0, 5 - nextAttempts)
            };
        }

        // Update account and consume OTP atomically
        await updateAccount(connection, userId);

        await connection.execute(
            `UPDATE otp_challenges
             SET consumed_at = UTC_TIMESTAMP()
             WHERE otp_id = ?`,
            [challenge.otp_id]
        );

        await connection.commit();

        return { status: 'verified' };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
};


// Verify email OTP
const verifyEmailOtp = async ({ userId, otp, verifyOtp }) => {

    return verifyOtpAndUpdate({
        userId,
        purpose: 'email_verification',
        otp,
        verifyOtp,

        updateAccount: async (connection, userId) => {

            await connection.execute(
                `UPDATE users
                 SET email_verified_at = UTC_TIMESTAMP()
                 WHERE user_id = ?
                 AND email_verified_at IS NULL`,
                [userId]
            );
        }
    });
};


// Reset password using OTP
const resetPasswordWithOtp = async ({
    userId,
    otp,
    verifyOtp,
    passwordHash
}) => {

    return verifyOtpAndUpdate({
        userId,
        purpose: 'password_reset',
        otp,
        verifyOtp,

        updateAccount: async (connection, userId) => {

            await connection.execute(
                `UPDATE users
                 SET password_hash = ?,
                     token_version = token_version + 1
                 WHERE user_id = ?`,
                [passwordHash, userId]
            );
        }
    });
};


module.exports = {
    createOtpChallenge,
    verifyEmailOtp,
    resetPasswordWithOtp
};
