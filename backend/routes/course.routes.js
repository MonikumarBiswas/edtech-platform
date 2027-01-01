const express = require('express');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { authorizeRoles } = require('../middlewares/role.middleware');
const {
    handleMissingCourseId,
    createCourse,
    getCourseById,
    updateCourse,
    deleteCourse
} = require('../controllers/course.controller');
const {
    getTeacherCourseAccess,
    updateTeacherCourseAccess,
    removeTeacherCourseAccess,
    getStudentCourseAccessStatus,
    verifyStudentCourseAccess,
    getStudentAccessedCourses
} = require('../controllers/courseAccess.controller');

const router = express.Router();

// Create a new course with basic metadata only (TEACHER only)
router.post(
    '/',
    authenticateUser,
    authorizeRoles('TEACHER'),
    createCourse
);

// Student: list previously accessed courses (must be before /:courseId)
router.get('/student/accessed', authenticateUser, getStudentAccessedCourses);

// Retrieve course with full hierarchy (Course -> Modules -> Lessons -> Materials/Videos)
router.get('/:courseId', authenticateUser, getCourseById);

// Course Access Management (Teacher/Admin)
router.get('/:courseId/access', authenticateUser, getTeacherCourseAccess);
router.put('/:courseId/access', authenticateUser, updateTeacherCourseAccess);
router.delete('/:courseId/access', authenticateUser, removeTeacherCourseAccess);

// Course Access Verification (Student)
router.get('/:courseId/access-status', authenticateUser, getStudentCourseAccessStatus);
router.post('/:courseId/access', authenticateUser, verifyStudentCourseAccess);

// Update course metadata
router.put('/', authenticateUser, handleMissingCourseId);
router.put('/:courseId', authenticateUser, updateCourse);

// Delete course (TEACHER owner/assigned teacher or ADMIN)
router.delete('/:courseId', authenticateUser, authorizeRoles('TEACHER', 'ADMIN'), deleteCourse);

module.exports = router;
