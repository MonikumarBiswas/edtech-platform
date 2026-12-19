
const { registerUser , loginUser } = require('../services/auth.service');

const register = async (req, res, next) => {
    try {
        const userData = req.body;

        const user = await registerUser(userData);

        return res.status(201).json({
            success: true,
            message: 'User registered successfully',
            data: user
        });

    } catch (error) {
        next(error);
    }
};

// Login
const login = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        const result = await loginUser(email, password);

        return res.status(200).json({
            success: true,
            message: 'Login successful',
            data: result
        });

    } catch (error) {
        next(error);
    }
};


module.exports = {
    register , login
};
