const courseService = require('../services/course.service');

const handleMissingCourseId = (req, res) => {
    return res.status(400).json({
        success: false,
        message: 'Course ID is required.'
    });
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
    updateCourse
};
