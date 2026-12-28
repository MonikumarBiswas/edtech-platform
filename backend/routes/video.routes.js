const express = require('express');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { handleVideoUpload } = require('../middlewares/videoUpload.middleware');
const {
    authorizeLessonVideoUpload,
    uploadLessonVideo,
    getLessonVideo,
    streamVideo,
    deleteLessonVideo
} = require('../controllers/video.controller');

// Allows browser <video src="/api/videos/:id/stream?token=..."> playback while
// still enforcing the existing authenticateUser middleware.
const allowQueryTokenForStream = (req, res, next) => {
    if (!req.headers.authorization && typeof req.query?.token === 'string' && req.query.token.trim()) {
        req.headers.authorization = `Bearer ${req.query.token.trim()}`;
    }
    return next();
};

// Mounted at /api/lessons
const lessonVideoRoutes = express.Router();

lessonVideoRoutes.post(
    '/:lessonId/video',
    authenticateUser,
    authorizeLessonVideoUpload,
    handleVideoUpload,
    uploadLessonVideo
);

lessonVideoRoutes.get(
    '/:lessonId/video',
    authenticateUser,
    getLessonVideo
);

lessonVideoRoutes.delete(
    '/:lessonId/video',
    authenticateUser,
    deleteLessonVideo
);

// Mounted at /api/videos
const videoStreamRoutes = express.Router();

videoStreamRoutes.get(
    '/:videoAssetId/stream',
    allowQueryTokenForStream,
    authenticateUser,
    streamVideo
);

module.exports = {
    lessonVideoRoutes,
    videoStreamRoutes
};
