const express = require('express');
const { validateCourseId } = require('../middlewares/course.middleware');
const {
    handleMissingCourseId,
    updateCourse
} = require('../controllers/course.controller');

const router = express.Router();

// Missing courseId handler
router.put('/', handleMissingCourseId);

// Update course (TE-04)
router.put('/:courseId', validateCourseId, updateCourse);

module.exports = router;
