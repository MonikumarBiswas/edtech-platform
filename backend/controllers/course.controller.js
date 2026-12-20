const courseService = require('../services/course.service');

const handleMissingCourseId = (req, res) => {
    return res.status(400).json({
        success: false,
        message: 'Course ID is required.'
    });
};

const updateCourse = async (req, res, next) => {
    try {
        const updatedCourse = await courseService.updateCourse(
            req.courseId,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: 'Course updated successfully',
            data: updatedCourse
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    handleMissingCourseId,
    updateCourse
};
