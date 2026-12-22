const express = require('express');
const userRoutes = require('./routes/user.routes');
const authRoutes = require('./routes/auth.routes');
const courseRoutes = require('./routes/course.routes');
const { lessonMaterialRoutes, materialRoutes } = require('./routes/material.routes');
const app = express();

// Middleware
app.use(express.json());
app.use(userRoutes) ;

// Test route
app.get('/', (req, res) => {
    res.send('LMS Backend is running!');
});


//routes
app.use('/api/users', userRoutes) ; 

app.use('/api/auth', authRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/lessons', lessonMaterialRoutes);
app.use('/api/materials', materialRoutes);


module.exports = app;
