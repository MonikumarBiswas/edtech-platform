const express = require('express');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { authorizeRoles } = require('../middlewares/role.middleware');
const {
    getDashboard,
    getAllCourses,
    updateCourseStatus,
    getAllStudents,
    getAllTeachers,
    createTeacher,
    createAdmin,
    deleteTeacher,
    updateUserAccess,
    updateUserRole
} = require('../controllers/dashboard.controller');

// Mounted at /api/dashboard
// Single unified GET URL for STUDENT, TEACHER, and ADMIN.
const dashboardRoutes = express.Router();
dashboardRoutes.get('/', authenticateUser, getDashboard);

// Mounted at /api/admin
const adminRoutes = express.Router();
adminRoutes.use(authenticateUser, authorizeRoles('ADMIN'));

// Courses visibility & status control
adminRoutes.get('/courses', getAllCourses);
adminRoutes.patch('/courses/:courseId/status', updateCourseStatus);

// Students & teachers visibility
adminRoutes.get('/students', getAllStudents);
adminRoutes.get('/teachers', getAllTeachers);

// Admin-only account provisioning
adminRoutes.post('/teachers', createTeacher);
adminRoutes.delete('/teachers/:teacherId', deleteTeacher);
adminRoutes.post('/admins', createAdmin);

// Grant / deny access for teachers and students
adminRoutes.patch('/users/:userId/access', updateUserAccess);

// Admin-only: assign/change an existing user's role (STUDENT / TEACHER / ADMIN)
adminRoutes.patch('/users/:userId/role', updateUserRole);

module.exports = {
    dashboardRoutes,
    adminRoutes
};
