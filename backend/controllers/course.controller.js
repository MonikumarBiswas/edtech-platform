const courseService = require('../services/course.service');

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

const handleMissingCourseId = (req, res) => {
    return res.status(400).json({
        success: false,
        message: 'Course ID is required.'
    });
};

const createCourse = async (req, res) => {
    try {
        const course = await courseService.createCourse(
            req.body,
            req.user?.user_id,
            req.ip
        );

        return res.status(201).json({
            success: true,
            message: 'Course created successfully.',
            data: course
        });
    } catch (error) {
        return handleError(res, error, 'Create course error');
    }
};

const getCourseById = async (req, res) => {
    try {
        const course = await courseService.getCourseDetailsForUser(
            req.params.courseId,
            req.user?.user_id
        );

        return res.status(200).json({
            success: true,
            message: 'Course retrieved successfully.',
            data: course
        });
    } catch (error) {
        return handleError(res, error, 'Get course error');
    }
};

const updateCourse = async (req, res) => {
    try {
        const updatedCourse = await courseService.updateCourse(
            req.params.courseId,
            req.body,
            req.user?.user_id,
            req.ip
        );

        return res.status(200).json({
            success: true,
            message: 'Course updated successfully',
            data: updatedCourse
        });
    } catch (error) {
        return handleError(res, error, 'Update course error');
    }
};

const deleteCourse = async (req, res) => {
    try {
        const result = await courseService.deleteCourse(
            req.params.courseId,
            req.user?.user_id,
            req.ip
        );
        return res.status(200).json({
            success: true,
            message: 'Course and all associated modules, lessons, and materials deleted successfully.',
            data: result
        });
    } catch (error) {
        return handleError(res, error, 'Delete course error');
    }
};

module.exports = {
    handleMissingCourseId,
    createCourse,
    getCourseById,
    updateCourse,
    deleteCourse
};
