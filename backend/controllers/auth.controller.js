
const {
    registerUser,
    loginUser,
    verifyUserEmail,
    resendVerificationOtp,
    forgotPassword,
    resetUserPassword
} = require('../services/auth.service');


const register = async (req, res, next) => {
    try {
        const result = await registerUser(req.body);

        return res.status(201).json({
            success: true,
            message: result.message,
            data: result.user
        });

    } catch (error) {
        next(error);
    }
};


const login = async (req, res, next) => {
    try {
        const result = await loginUser(
            req.body.email,
            req.body.password
        );

        return res.status(200).json({
            success: true,
            message: 'Login successful.',
            data: result
        });

    } catch (error) {
        next(error);
    }
};


const verifyEmailController = async (req, res, next) => {
    try {
        const result = await verifyUserEmail(
            req.body.email,
            req.body.otp
        );

        return res.status(200).json({
            success: true,
            message: result.message
        });

    } catch (error) {
        next(error);
    }
};


const resendVerification = async (req, res, next) => {
    try {
        const result = await resendVerificationOtp(req.body.email);

        return res.status(200).json({
            success: true,
            message: result.message
        });

    } catch (error) {
        next(error);
    }
};


const forgotPasswordController = async (req, res, next) => {
    try {
        const result = await forgotPassword(req.body.email);

        return res.status(200).json({
            success: true,
            message: result.message
        });

    } catch (error) {
        next(error);
    }
};


const resetPasswordController = async (req, res, next) => {
    try {
        const result = await resetUserPassword(
            req.body.email,
            req.body.otp,
            req.body.newPassword
        );

        return res.status(200).json({
            success: true,
            message: result.message
        });

    } catch (error) {
        next(error);
    }
};


module.exports = {
    register,
    login,
    verifyEmailController,
    resendVerification,
    forgotPasswordController,
    resetPasswordController
};
