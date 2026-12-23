
require('dotenv').config();

const express = require('express');
const helmet = require('helmet');

const userRoutes = require('./routes/user.routes');
const authRoutes = require('./routes/auth.routes');



const courseRoutes = require('./routes/course.routes');
const { lessonMaterialRoutes, materialRoutes } = require('./routes/material.routes');
const { lessonVideoRoutes, videoRoutes } = require('./routes/video.routes');

const app = express();

// Security middleware
app.disable('x-powered-by');
app.use(helmet());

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
app.use('/api/users', userRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/lessons', lessonMaterialRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/lessons', lessonVideoRoutes);
app.use('/api/videos', videoRoutes);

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
