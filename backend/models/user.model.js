
const { pool } = require('../config/db.js');

// 1. Create user
const createUser = async (userData) => {
    const [result] = await pool.execute(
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
const findUserByEmail = async (email) => {
    const [rows] = await pool.execute(
        'SELECT * FROM users WHERE email = ? LIMIT 1',
        [email]
    );

    return rows[0] ?? null;
};

// 3. Find user by ID
const findUserById = async (id) => {
    const [rows] = await pool.execute(
        'SELECT * FROM users WHERE user_id = ? LIMIT 1',
        [id]
    );

    return rows[0] ?? null;
};


const updateUserProfile = async (userId, userData) => {

    const [result] = await pool.execute(
        `UPDATE users
         SET name = ?, phone = ?, profile_picture = ?
         WHERE user_id = ?`,
        [
            userData.name,
            userData.phone,
            userData.profile_picture,
            userId
        ]
    );

    return result.affectedRows;
};



const updatePassword = async (userId, newPasswordHash) => {

    const [result] = await pool.execute(
        `UPDATE users
         SET password_hash = ?
         WHERE user_id = ?`,
        [newPasswordHash, userId]
    );

    return result.affectedRows;
};


module.exports = {
    createUser,
    findUserByEmail,
    findUserById,
    updateUserProfile , 
    updatePassword
};
