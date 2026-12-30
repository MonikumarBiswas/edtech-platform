const dashboardService = require('../services/dashboard.service');

const handleError = (res, error, contextLabel) => {
    if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    console.error(`${contextLabel}:`, error.message);

    return res.status(500).json({
        success: false,
        message: 'Internal server error.'
    });
};

// Single unified endpoint for STUDENT, TEACHER, and ADMIN
const getDashboard = async (req, res) => {
    try {
        const data = await dashboardService.getUnifiedDashboard(
            req.user?.user_id,
            req.query
        );

        return res.status(200).json({
            success: true,
            message: 'Dashboard retrieved successfully.',
            data
        });
    } catch (error) {
        return handleError(res, error, 'Get dashboard error');
    }
};

const getAllCourses = async (req, res) => {
    try {
        const data = await dashboardService.listAdminCourses(req.query);

        return res.status(200).json({
            success: true,
            message: 'Courses retrieved successfully.',
            data
        });
    } catch (error) {
        return handleError(res, error, 'Admin list courses error');
    }
};

const updateCourseStatus = async (req, res) => {
    try {
        const data = await dashboardService.updateCourseStatusByAdmin(
            req.params.courseId,
            req.body,
            req.user?.user_id,
            req.ip
        );

        return res.status(200).json({
            success: true,
            message: 'Course status updated successfully.',
            data
        });
    } catch (error) {
        return handleError(res, error, 'Admin update course status error');
    }
};

const getAllStudents = async (req, res) => {
    try {
        const data = await dashboardService.listAdminStudents(req.query);

        return res.status(200).json({
            success: true,
            message: 'Students retrieved successfully.',
            data
        });
    } catch (error) {
        return handleError(res, error, 'Admin list students error');
    }
};

const getAllTeachers = async (req, res) => {
    try {
        const data = await dashboardService.listAdminTeachers(req.query);

        return res.status(200).json({
            success: true,
            message: 'Teachers retrieved successfully.',
            data
        });
    } catch (error) {
        return handleError(res, error, 'Admin list teachers error');
    }
};

const createTeacher = async (req, res) => {
    try {
        const data = await dashboardService.createTeacherByAdmin(
            req.body,
            req.user?.user_id,
            req.ip
        );

        return res.status(201).json({
            success: true,
            message: 'Teacher account created successfully.',
            data
        });
    } catch (error) {
        return handleError(res, error, 'Admin create teacher error');
    }
};

const createAdmin = async (req, res) => {
    try {
        const data = await dashboardService.createAdminByAdmin(
            req.body,
            req.user?.user_id,
            req.ip
        );

        return res.status(201).json({
            success: true,
            message: 'Admin account created successfully.',
            data
        });
    } catch (error) {
        return handleError(res, error, 'Admin create admin error');
    }
};

const updateUserAccess = async (req, res) => {
    try {
        const data = await dashboardService.updateUserAccessByAdmin(
            req.params.userId,
            req.body,
            req.user?.user_id,
            req.ip
        );

        const actionLabel = data.status === 'active' ? 'granted' : 'updated';

        return res.status(200).json({
            success: true,
            message: `User access ${actionLabel} successfully.`,
            data
        });
    } catch (error) {
        return handleError(res, error, 'Admin update user access error');
    }
};

const updateUserRole = async (req, res) => {
    try {
        const data = await dashboardService.updateUserRoleByAdmin(
            req.params.userId,
            req.body,
            req.user?.user_id,
            req.ip
        );

        return res.status(200).json({
            success: true,
            message: 'User role updated successfully.',
            data
        });
    } catch (error) {
        return handleError(res, error, 'Admin update user role error');
    }
};

const deleteTeacher = async (req, res) => {
    try {
        const data = await dashboardService.deleteTeacherByAdmin(req.params.teacherId, req.user?.user_id);
        return res.status(200).json({
            success: true,
            message: 'Teacher account deleted successfully.',
            data
        });
    } catch (error) {
        return handleError(res, error, 'Admin delete teacher error');
    }
};

module.exports = {
    getDashboard,
    getAllCourses,
    updateCourseStatus,
    getAllStudents,
    getAllTeachers,
    createTeacher,
    createAdmin,
    deleteTeacher,
    updateUserAccess,
    updateUserRole
};
