const courseService = require('../services/course.service');
const { cleanupUploadedFiles } = require('../middlewares/courseUpload.middleware');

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
            req.files,
            req.user?.user_id,
            req.ip
        );

        return res.status(201).json({
            success: true,
            message: 'Course created successfully.',
            data: course
        });
    } catch (error) {
        cleanupUploadedFiles(req.files);

        if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        console.error('Create course error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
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
        if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        console.error('Update course error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
};

module.exports = {
    handleMissingCourseId,
    createCourse,
    updateCourse
};
