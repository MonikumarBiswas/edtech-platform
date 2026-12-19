const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const {createUser, findUserByEmail,findUserById} = require('../models/user.model');

const registerUser = async (userData) => {

    // 1. Validate required fields
    const { name, email, password, phone, profile_picture  } = userData;

    if (!name || !email || !password) {
        const error = new Error('Name, email and password are required');
        error.statusCode = 400;
        throw error;
    }

    // 2. Normalize email
    const normalizedEmail = email.trim().toLowerCase();

    // 3. Check existing email
    const existingUser = await findUserByEmail(normalizedEmail);

    if (existingUser) {
        const error = new Error('Email already registered');
        error.statusCode = 409;
        throw error;
    }

    // 4. Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // 5. Prepare user data
    const newUser = {
        name: name.trim(),
        email: normalizedEmail,
        password_hash: hashedPassword,
        profile_picture: profile_picture ?? null,
        phone: phone ?? null,
        status: 'active'
    };

    // 6. Save user in database
    const userId = await createUser(newUser);

    // 7. Retrieve newly created user
    const user = await findUserById(userId);

    // 8. Never return password hash
    const { password_hash, ...safeUser } = user;

    return safeUser;
};

// Login user
const loginUser = async (email, password) => {

    // 1. Find user by email
    const user = await findUserByEmail(email.trim().toLowerCase());

    if (!user) {
        const error = new Error('Invalid email or password');
        error.statusCode = 401;
        throw error;
    }

    // 2. Compare password
    const isPasswordValid = await bcrypt.compare(
        password,
        user.password_hash
    );

    if (!isPasswordValid) {
        const error = new Error('Invalid email or password');
        error.statusCode = 401;
        throw error;
    }

    // 3. Check account status
    if (user.status !== 'active') {
        const error = new Error('Your account is not active');
        error.statusCode = 403;
        throw error;
    }

    // 4. Generate JWT token
    const token = jwt.sign(
        {
            user_id: user.user_id,
            email: user.email
        },
        process.env.JWT_SECRET,
        {
            expiresIn: process.env.JWT_EXPIRES_IN || '1d'
        }
    );

    // 5. Remove password hash
    const { password_hash, ...safeUser } = user;

    // 6. Return token and user
    return {
        token,
        user: safeUser
    };
};


module.exports = {
    registerUser,
    loginUser
};
