const express = require('express');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { authorizeRoles } = require('../middlewares/role.middleware');
const {
    handleMissingCourseId,
    createCourse,
    getCourseById,
    updateCourse
} = require('../controllers/course.controller');

const router = express.Router();

// Create a new course with basic metadata only (TEACHER only)
router.post(
    '/',
    authenticateUser,
    authorizeRoles('TEACHER'),
    createCourse
);

// Retrieve course with full hierarchy (Course -> Modules -> Lessons -> Materials/Videos)
router.get('/:courseId', authenticateUser, getCourseById);

// Update course metadata
router.put('/', authenticateUser, handleMissingCourseId);
router.put('/:courseId', authenticateUser, updateCourse);

module.exports = router;
