const express = require('express');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { authorizeRoles } = require('../middlewares/role.middleware');
const { handleCourseMediaUpload } = require('../middlewares/courseUpload.middleware');
const {
    handleMissingCourseId,
    createCourse,
    updateCourse
} = require('../controllers/course.controller');

const router = express.Router();

// Create a new course with Multer photo, video, and materials upload (TEACHER only — Admins cannot upload courses)
router.post(
    '/',
    authenticateUser,
    authorizeRoles('TEACHER'),
    handleCourseMediaUpload,
    createCourse
);

// Reuses the existing authenticateUser middleware from middlewares/auth.middleware.js
router.put('/', authenticateUser, handleMissingCourseId);
router.put('/:courseId', authenticateUser, updateCourse);

module.exports = router;
