const { findUserAuthContext } = require('../models/course.model');

const normalizeRoles = (roles) => {
    if (!Array.isArray(roles)) {
        return [];
    }

    return [...new Set(
        roles
            .filter((role) => typeof role === 'string' && role.trim().length > 0)
            .map((role) => role.trim().toUpperCase())
    )];
};

/**
 * Loads the authenticated user's roles from the database and ensures the user
 * has at least one of the required roles. Reuses findUserAuthContext from
 * course.model.js so no duplicate RBAC queries are introduced.
 */
const authorizeRoles = (...allowedRoles) => {
    const requiredRoles = normalizeRoles(allowedRoles);

    return async (req, res, next) => {
        try {
            const rawUserId = req.user?.user_id;
            const userId = Number(rawUserId);

            if (!Number.isSafeInteger(userId) || userId <= 0 || userId > 2147483647) {
                return res.status(401).json({
                    success: false,
                    message: 'Invalid authentication context.'
                });
            }

            const userContext = await findUserAuthContext(userId);

            if (!userContext) {
                return res.status(401).json({
                    success: false,
                    message: 'User account not found.'
                });
            }

            if (String(userContext.status).toLowerCase() !== 'active') {
                return res.status(403).json({
                    success: false,
                    message: 'Your account is not active.'
                });
            }

            const userRoles = normalizeRoles(userContext.roles);

            if (userRoles.length === 0) {
                return res.status(403).json({
                    success: false,
                    message: 'No role assigned to this account. Please contact an administrator.'
                });
            }

            req.user.roles = userRoles;

            if (requiredRoles.length > 0) {
                const hasPermission = requiredRoles.some((role) => userRoles.includes(role));
                if (!hasPermission) {
                    return res.status(403).json({
                        success: false,
                        message: 'Forbidden. You do not have permission to access this resource.'
                    });
                }
            }

            return next();
        } catch (error) {
            return next(error);
        }
    };
};

module.exports = {
    authorizeRoles,
    normalizeRoles
};
