const express = require('express');
const { authenticateUser } = require('../middlewares/auth.middleware');
const {
    handleMissingCourseId,
    updateCourse
} = require('../controllers/course.controller');

const router = express.Router();

// Reuses the existing authenticateUser middleware from middlewares/auth.middleware.js
router.put('/', authenticateUser, handleMissingCourseId);
router.put('/:courseId', authenticateUser, updateCourse);

module.exports = router;
