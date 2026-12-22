
const { pool } = require('../config/db.js');

// Fields safe for internal authentication operations.
// Password hash is included only when explicitly needed.
const AUTH_USER_FIELDS = `
    user_id,
    email,
    name,
    password_hash,
    profile_picture,
    phone,
    status,
    email_verified_at,
    phone_verified_at,
    token_version,
    created_at,
    updated_at
`;

const PUBLIC_USER_FIELDS = `
    user_id,
    email,
    name,
    profile_picture,
    phone,
    status,
    email_verified_at,
    phone_verified_at,
    created_at
`;


// 1. Create user
const createUser = async (userData, connection = pool) => {

    const [result] = await connection.execute(
        `INSERT INTO users
        (name, email, password_hash, profile_picture, phone, status)
        VALUES (?, ?, ?, ?, ?, ?)`,
        [
            userData.name,
            userData.email,
            userData.password_hash,
            userData.profile_picture ?? null,
            userData.phone ?? null,
            userData.status ?? 'active'
        ]
    );

    return result.insertId;
};


// 2. Find user by email
const findUserByEmail = async (email, connection = pool) => {

    const [rows] = await connection.execute(
        `SELECT ${AUTH_USER_FIELDS}
         FROM users
         WHERE email = ?
         LIMIT 1`,
        [email]
    );

    return rows[0] ?? null;
};


// 3. Find user by ID
const findUserById = async (id, connection = pool) => {

    const [rows] = await connection.execute(
        `SELECT ${PUBLIC_USER_FIELDS}
         FROM users
         WHERE user_id = ?
         LIMIT 1`,
        [id]
    );

    return rows[0] ?? null;
};

// find user by ID for authentication purposes (includes password hash)
const findUserByIdForAuth = async (id, connection = pool) => {

    const [rows] = await connection.execute(
        `SELECT
            user_id,
            email,
            name,
            status,
            email_verified_at,
            token_version
         FROM users
         WHERE user_id = ?
         LIMIT 1`,
        [id]
    );

    return rows[0] ?? null;
};

// 4. Update ordinary profile information
// Phone number must be changed through phone verification.
const updateUserProfile = async (userId, userData) => {

    const [result] = await pool.execute(
        `UPDATE users
         SET name = ?,
             profile_picture = ?
         WHERE user_id = ?`,
        [
            userData.name,
            userData.profile_picture ?? null,
            userId
        ]
    );

    return result.affectedRows;
};


// 5. Update phone only after successful OTP verification
const updateVerifiedPhone = async (userId, phone, connection = pool) => {

    const [result] = await connection.execute(
        `UPDATE users
         SET phone = ?,
             phone_verified_at = UTC_TIMESTAMP()
         WHERE user_id = ?`,
        [phone, userId]
    );

    return result.affectedRows;
};


// 6. Update password
const updatePassword = async (userId, newPasswordHash, connection = pool) => {

    const [result] = await connection.execute(
        `UPDATE users
         SET password_hash = ?,
             token_version = token_version + 1
         WHERE user_id = ?`,
        [newPasswordHash, userId]
    );

    return result.affectedRows;
};


// 7. Mark email verified
const markEmailVerified = async (userId, connection = pool) => {

    const [result] = await connection.execute(
        `UPDATE users
         SET email_verified_at = UTC_TIMESTAMP()
         WHERE user_id = ?
         AND email_verified_at IS NULL`,
        [userId]
    );

    return result.affectedRows;
};


module.exports = {
    createUser,
    findUserByEmail,
    findUserById,
    findUserByIdForAuth,
    updateUserProfile,
    updateVerifiedPhone,
    updatePassword,
    markEmailVerified
};
