const express = require('express');
const {
    getCourses,
    getCourseDetails,
    getTeachers,
    getCategories,
    getStats
} = require('../controllers/public.controller');

const router = express.Router();

// Read-only public catalog endpoints (no auth required)
router.get('/courses', getCourses);
router.get('/courses/:courseId', getCourseDetails);
router.get('/teachers', getTeachers);
router.get('/categories', getCategories);
router.get('/stats', getStats);

module.exports = router;
