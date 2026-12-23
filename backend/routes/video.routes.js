const express = require('express');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { handleVideoUpload } = require('../middlewares/videoUpload.middleware');
const {
    authorizeUpload,
    uploadVideo,
    getLessonVideo,
    streamVideo,
    deleteVideo
} = require('../controllers/video.controller');

const lessonVideoRoutes = express.Router();

lessonVideoRoutes.post(
    '/:lessonId/video',
    authenticateUser,
    authorizeUpload,
    handleVideoUpload,
    uploadVideo
);

lessonVideoRoutes.get(
    '/:lessonId/video',
    authenticateUser,
    getLessonVideo
);

lessonVideoRoutes.delete(
    '/:lessonId/video',
    authenticateUser,
    deleteVideo
);

const videoRoutes = express.Router();

videoRoutes.get(
    '/:videoAssetId/stream',
    authenticateUser,
    streamVideo
);

module.exports = {
    lessonVideoRoutes,
    videoRoutes
};
