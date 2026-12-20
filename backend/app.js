const express = require('express');
const courseRoutes = require('./routes/course.routes');
const { errorHandler } = require('./middlewares/error.middleware');

const app = express();

// Middleware
app.use(express.json());

// Test route
app.get('/', (req, res) => {
    res.send(' welcome to the era of Biology.!');
});

// Routes
app.use('/api/courses', courseRoutes);

// Global error handler
app.use(errorHandler);

module.exports = app;
