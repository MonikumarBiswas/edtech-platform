
const jwt = require('jsonwebtoken');

const {
    findUserByIdForAuth
} = require('../models/user.model');

const authenticateUser = async (req, res, next) => {

    try {

        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                message: 'Access denied. Please provide a valid token.'
            });
        }

        const token = authHeader.slice(7).trim();

        if (!token) {
            return res.status(401).json({
                success: false,
                message: 'Access denied. Please provide a valid token.'
            });
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ['HS256']
            }
        );

        const userId = Number(decoded.sub);

        if (!Number.isSafeInteger(userId) || userId <= 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid authentication token.'
            });
        }

        const user = await findUserByIdForAuth(userId);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'User account not found.'
            });
        }

        if (user.status !== 'active') {
            return res.status(403).json({
                success: false,
                message: 'Your account is not active.'
            });
        }

        if (!user.email_verified_at) {
            return res.status(403).json({
                success: false,
                message: 'Please verify your email first.'
            });
        }

        // Invalidate old tokens after password reset
        if (
            !Number.isInteger(decoded.token_version) ||
            decoded.token_version !== Number(user.token_version)
        ) {
            return res.status(401).json({
                success: false,
                message: 'Session expired. Please log in again.'
            });
        }

        req.user = {
            user_id: user.user_id,
            email: user.email,
            name: user.name
        };

        return next();

    } catch (error) {

        if (
            error.name === 'TokenExpiredError' ||
            error.name === 'JsonWebTokenError'
        ) {
            return res.status(401).json({
                success: false,
                message: 'Invalid or expired authentication token.'
            });
        }

        return next(error);
    }
};

module.exports = {
    authenticateUser
};
