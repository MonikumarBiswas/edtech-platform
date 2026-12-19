const bcrypt = require('bcrypt');

const {
    findUserByEmail,
    findUserById,
    createUser ,
    updateUserProfile ,
    updatePassword
} = require('../models/user.model');



// 1. Check whether email already exists
const isEmailExists = async (email) => {
    const user = await findUserByEmail(email);
    return Boolean(user);
};


// 2. Check whether user ID exists
const isIDExists = async (id) => {
    const user = await findUserById(id);
    return Boolean(user);
};


// 3. Signup / Register a new user
const registerUser = async (userData) => {

    // Check whether email is already registered
    const existingUser = await findUserByEmail(userData.email);

    if (existingUser) {
        throw new Error('Email already registered');
    }

    // Create new user
    const userId = await createUser(userData);

    return userId;
};


// 4. Login user
const loginUser = async (email, password) => {

    // Find user using email
    const user = await findUserByEmail(email);

    if (!user) {
        throw new Error('Invalid email or password');
    }

    // Temporary password comparison (learning only)
    if (user.password_hash !== password) {
        throw new Error('Invalid email or password');
    }

    // Return user information
    return {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        profile_picture: user.profile_picture,
        status: user.status
    };
};


// getting user profile 
const getUserProfile = async (userId) => {

    const user = await findUserById(userId);

    if (!user) {
        const error = new Error('User not found');
        error.statusCode = 404;
        throw error;
    }

    // Remove password hash
    const { password_hash, ...safeUser } = user;

    return safeUser;
};


const updateProfile = async (userId, userData) => {

    const existingUser = await findUserById(userId);

    if (!existingUser) {
        const error = new Error('User not found');
        error.statusCode = 404;
        throw error;
    }

    const updatedData = {
        name: userData.name?.trim() || existingUser.name,
        phone: userData.phone ?? existingUser.phone,
        profile_picture:
            userData.profile_picture ?? existingUser.profile_picture
    };

    await updateUserProfile(userId, updatedData);

    return await findUserById(userId);
};

// change Password  ....
const changePassword = async (userId, oldPassword, newPassword) => {

    // 1. Find existing user
    const user = await findUserById(userId);

    if (!user) {
        const error = new Error('User not found');
        error.statusCode = 404;
        throw error;
    }

    // 2. Verify old password
    const isValid = await bcrypt.compare(
        oldPassword,
        user.password_hash
    );

    if (!isValid) {
        const error = new Error('Current password is incorrect');
        error.statusCode = 400;
        throw error;
    }

    // 3. Validate new password
    if (!newPassword || newPassword.length < 8) {
        const error = new Error('New password must be at least 8 characters');
        error.statusCode = 400;
        throw error;
    }

    // 4. Prevent reusing the same password
    const isSamePassword = await bcrypt.compare(
        newPassword,
        user.password_hash
    );

    if (isSamePassword) {
        const error = new Error('New password must be different');
        error.statusCode = 400;
        throw error;
    }

    // 5. Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    // 6. Update database
    await updatePassword(userId, newPasswordHash);

    return true;
};



module.exports = {
    isEmailExists,
    isIDExists,
    registerUser,
    loginUser,
    getUserProfile,
    updateProfile,
    changePassword
};
