const videoService = require('../services/video.service');
const { cleanupVideoFile } = require('../middlewares/videoUpload.middleware');

const handleError = (res, error, contextLabel) => {
    if (error.statusCode === 416) {
        if (error.totalSize !== undefined) {
            res.setHeader('Content-Range', `bytes */${error.totalSize}`);
        }
        return res.status(416).json({
            success: false,
            message: error.message
        });
    }

    if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    console.error(`${contextLabel}:`, error.message);

    return res.status(500).json({
        success: false,
        message: 'Internal server error.'
    });
};

const authorizeLessonVideoUpload = async (req, res, next) => {
    try {
        await videoService.authorizeVideoUpload(
            req.params.lessonId,
            req.user?.user_id,
            req.params.courseId ?? null,
            req.params.moduleId ?? null
        );
        return next();
    } catch (error) {
        return handleError(res, error, 'Video upload authorization error');
    }
};

const uploadLessonVideo = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'No video file uploaded. Please attach an MP4 file using the "video" field.'
            });
        }

        const video = await videoService.uploadLessonVideo(
            req.params.lessonId,
            req.user?.user_id,
            req.file,
            {
                courseId: req.params.courseId ?? null,
                moduleId: req.params.moduleId ?? null
            }
        );

        return res.status(201).json({
            success: true,
            message: 'Lesson video uploaded successfully.',
            data: video
        });
    } catch (error) {
        cleanupVideoFile(req.file);
        return handleError(res, error, 'Upload lesson video error');
    }
};

const getLessonVideo = async (req, res) => {
    try {
        const video = await videoService.getLessonVideo(
            req.params.lessonId,
            req.user?.user_id,
            {
                courseId: req.params.courseId ?? null,
                moduleId: req.params.moduleId ?? null
            }
        );

        return res.status(200).json({
            success: true,
            message: 'Lesson video retrieved successfully.',
            data: video
        });
    } catch (error) {
        return handleError(res, error, 'Get lesson video error');
    }
};

const streamVideo = async (req, res) => {
    try {
        const streamData = await videoService.streamVideoAsset(
            req.params.videoAssetId,
            req.user?.user_id,
            req.headers.range
        );

        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Type', streamData.mimeType);
        res.setHeader('Content-Length', String(streamData.chunkSize));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');

        if (streamData.isPartial) {
            res.setHeader(
                'Content-Range',
                `bytes ${streamData.start}-${streamData.end}/${streamData.totalSize}`
            );
            res.status(206);
        } else {
            res.status(200);
        }

        const stream = streamData.createReadStream();

        stream.on('error', (streamError) => {
            console.error('Video stream error:', streamError.message);
            if (!res.headersSent) {
                res.status(500).json({
                    success: false,
                    message: 'Failed to stream video.'
                });
            } else {
                res.destroy(streamError);
            }
        });

        req.on('close', () => {
            if (!stream.destroyed) {
                stream.destroy();
            }
        });

        return stream.pipe(res);
    } catch (error) {
        return handleError(res, error, 'Stream video error');
    }
};

const deleteLessonVideo = async (req, res) => {
    try {
        const result = await videoService.deleteLessonVideo(
            req.params.lessonId,
            req.user?.user_id,
            {
                courseId: req.params.courseId ?? null,
                moduleId: req.params.moduleId ?? null
            }
        );

        return res.status(200).json({
            success: true,
            message: 'Lesson video deleted successfully.',
            data: result
        });
    } catch (error) {
        return handleError(res, error, 'Delete lesson video error');
    }
};

module.exports = {
    authorizeLessonVideoUpload,
    uploadLessonVideo,
    getLessonVideo,
    streamVideo,
    deleteLessonVideo
};
