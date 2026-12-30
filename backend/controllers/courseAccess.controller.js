const courseAccessService = require('../services/courseAccess.service');

const handleAccessError = (res, error) => {
    const status = error.statusCode || 500;
    return res.status(status).json({
        success: false,
        message: error.message || 'Internal server error'
    });
};

const getTeacherCourseAccess = async (req, res) => {
    try {
        const data = await courseAccessService.getTeacherCourseAccessConfig(
            req.params.courseId,
            req.user?.user_id
        );
        return res.status(200).json({ success: true, data });
    } catch (error) {
        return handleAccessError(res, error);
    }
};

const updateTeacherCourseAccess = async (req, res) => {
    try {
        const token = req.body?.accessToken ?? req.body?.access_token ?? '';
        const data = await courseAccessService.updateTeacherCourseAccessConfig(
            req.params.courseId,
            req.user?.user_id,
            token
        );
        return res.status(200).json({
            success: true,
            message: data.access_type === 'TOKEN_REQUIRED'
                ? 'Course access token updated.'
                : 'Course access token removed. Course is now open to all authenticated users.',
            data
        });
    } catch (error) {
        return handleAccessError(res, error);
    }
};

const removeTeacherCourseAccess = async (req, res) => {
    try {
        const data = await courseAccessService.updateTeacherCourseAccessConfig(
            req.params.courseId,
            req.user?.user_id,
            ''
        );
        return res.status(200).json({
            success: true,
            message: 'Course access token removed. Course is now open to all authenticated users.',
            data
        });
    } catch (error) {
        return handleAccessError(res, error);
    }
};

const getStudentCourseAccessStatus = async (req, res) => {
    try {
        const data = await courseAccessService.getStudentCourseAccessStatus(
            req.params.courseId,
            req.user?.user_id
        );
        return res.status(200).json({ success: true, data });
    } catch (error) {
        return handleAccessError(res, error);
    }
};

const verifyStudentCourseAccess = async (req, res) => {
    try {
        const token = req.body?.accessToken ?? req.body?.access_token ?? '';
        const data = await courseAccessService.verifyAndGrantStudentCourseAccess(
            req.params.courseId,
            req.user?.user_id,
            token
        );
        return res.status(200).json({
            success: true,
            message: 'Course access granted.',
            data
        });
    } catch (error) {
        return handleAccessError(res, error);
    }
};

const getStudentAccessedCourses = async (req, res) => {
    try {
        const data = await courseAccessService.getStudentAccessedCourses(req.user?.user_id);
        return res.status(200).json({ success: true, data });
    } catch (error) {
        return handleAccessError(res, error);
    }
};

module.exports = {
    getTeacherCourseAccess,
    updateTeacherCourseAccess,
    removeTeacherCourseAccess,
    getStudentCourseAccessStatus,
    verifyStudentCourseAccess,
    getStudentAccessedCourses
};
