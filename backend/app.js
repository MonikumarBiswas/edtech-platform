
require('dotenv').config();

const path = require('node:path');
const express = require('express');
const helmet = require('helmet');

const userRoutes = require('./routes/user.routes');
const authRoutes = require('./routes/auth.routes');
const publicRoutes = require('./routes/public.routes');
const { dashboardRoutes, adminRoutes } = require('./routes/dashboard.routes');
const teacherRoutes = require('./routes/teacher.routes');
const courseRoutes = require('./routes/course.routes');
const courseContentRoutes = require('./routes/courseContent.routes');
const { lessonMaterialRoutes, materialRoutes } = require('./routes/material.routes');
const { lessonVideoRoutes, videoStreamRoutes } = require('./routes/video.routes');

const app = express();

// Security middleware
app.disable('x-powered-by');
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// Publicly serve uploaded course thumbnails & videos (materials remain strictly protected)
app.use(
    '/uploads/course-media',
    express.static(path.resolve(__dirname, 'uploads/course-media'), {
        dotfiles: 'deny',
        index: false,
        maxAge: '1d'
    })
);
app.use(
    '/uploads/profile-pictures',
    express.static(path.resolve(__dirname, 'uploads/profile-pictures'), {
        dotfiles: 'deny',
        index: false,
        maxAge: '1d'
    })
);

// Request parsing
app.use(express.json({
    limit: '10kb'
}));

app.use(express.urlencoded({
    extended: false,
    limit: '10kb'
}));

// Health check
app.get('/', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'LMS Backend is running!'
    });
});

// API routes
app.use('/api/public', publicRoutes);
app.use('/api/users', userRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/courses', courseContentRoutes);
app.use('/api/lessons', lessonMaterialRoutes);
app.use('/api/lessons', lessonVideoRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/videos', videoStreamRoutes);

// Handle unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'API endpoint not found.'
    });
});


// Centralized error handler
app.use((err, req, res, next) => {

    console.error('Application Error:', {
        message: err.message,
        method: req.method,
        path: req.originalUrl
    });

    if (res.headersSent) {
        return next(err);
    }

    const statusCode = Number.isInteger(err.statusCode)
        && err.statusCode >= 400
        && err.statusCode <= 599
        ? err.statusCode
        : 500;

    res.status(statusCode).json({
        success: false,
        message: statusCode === 500
            ? 'Internal server error.'
            : err.message
    });
});

module.exports = app;
