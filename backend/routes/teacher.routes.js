const express = require('express');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { authorizeRoles } = require('../middlewares/role.middleware');
const dashboardService = require('../services/dashboard.service');

const router = express.Router();

// GET /api/teacher/courses — returns only courses actively assigned to the authenticated teacher
router.get(
    '/courses',
    authenticateUser,
    authorizeRoles('TEACHER'),
    async (req, res) => {
        try {
            const data = await dashboardService.getUnifiedDashboard(req.user?.user_id, req.query);
            return res.status(200).json({
                success: true,
                message: 'Teacher courses retrieved successfully.',
                data: data.courses,
                stats: data.stats
            });
        } catch (error) {
            if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
                return res.status(error.statusCode).json({
                    success: false,
                    message: error.message
                });
            }
            console.error('Get teacher courses error:', error.message);
            return res.status(500).json({
                success: false,
                message: 'Internal server error.'
            });
        }
    }
);

module.exports = router;
