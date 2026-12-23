const videoService = require('../services/video.service');

const handleError = (res, error, contextLabel) => {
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

const authorizeUpload = async (req, res, next) => {
    try {
        await videoService.authorizeVideoUpload(
            req.params.lessonId,
            req.user?.user_id
        );
        return next();
    } catch (error) {
        return handleError(res, error, 'Video upload authorization error');
    }
};

const uploadVideo = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'No video uploaded. Please attach a file using the "video" form field.'
            });
        }

        const video = await videoService.uploadVideo(
            req.params.lessonId,
            req.user?.user_id,
            req.file
        );

        return res.status(201).json({
            success: true,
            message: 'Video uploaded successfully',
            data: video
        });
    } catch (error) {
        return handleError(res, error, 'Upload video error');
    }
};

const getLessonVideo = async (req, res) => {
    try {
        const video = await videoService.getLessonVideo(
            req.params.lessonId,
            req.user?.user_id
        );

        return res.status(200).json({
            success: true,
            message: 'Lesson video retrieved successfully',
            data: video
        });
    } catch (error) {
        return handleError(res, error, 'Get lesson video error');
    }
};

const streamVideo = async (req, res) => {
    try {
        const fileData = await videoService.getVideoStream(
            req.params.videoAssetId,
            req.user?.user_id
        );

        const size = fileData.size;
        const range = req.headers.range;

        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');

        if (!range) {
            res.status(200);
            res.setHeader('Content-Length', String(size));
            const fullStream = fileData.createReadStream();
            fullStream.on('error', (streamError) => {
                console.error('Video full stream error:', streamError.message);
                if (!res.headersSent) {
                    res.status(500).json({
                        success: false,
                        message: 'Failed to stream video file.'
                    });
                } else {
                    res.destroy(streamError);
                }
            });
            req.on('close', () => {
                if (!fullStream.destroyed) {
                    fullStream.destroy();
                }
            });
            return fullStream.pipe(res);
        }

        const rangeMatch = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
        if (!rangeMatch) {
            res.setHeader('Content-Range', `bytes */${size}`);
            return res.status(416).json({
                success: false,
                message: 'Invalid byte range.'
            });
        }

        let start;
        let end;
        if (rangeMatch[1] === '') {
            const suffixLength = Number(rangeMatch[2]);
            if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
                res.setHeader('Content-Range', `bytes */${size}`);
                return res.status(416).json({
                    success: false,
                    message: 'Invalid byte range.'
                });
            }
            start = Math.max(size - suffixLength, 0);
            end = size - 1;
        } else {
            start = Number(rangeMatch[1]);
            end = rangeMatch[2] === '' ? size - 1 : Number(rangeMatch[2]);
            if (
                !Number.isSafeInteger(start)
                || !Number.isSafeInteger(end)
                || start > end
                || start >= size
            ) {
                res.setHeader('Content-Range', `bytes */${size}`);
                return res.status(416).json({
                    success: false,
                    message: 'Requested range is not satisfiable.'
                });
            }
            end = Math.min(end, size - 1);
        }

        const contentLength = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
        res.setHeader('Content-Length', String(contentLength));

        const rangeStream = fileData.createReadStream({ start, end });
        rangeStream.on('error', (streamError) => {
            console.error('Video range stream error:', streamError.message);
            if (!res.headersSent) {
                res.status(500).json({
                    success: false,
                    message: 'Failed to stream video file.'
                });
            } else {
                res.destroy(streamError);
            }
        });
        req.on('close', () => {
            if (!rangeStream.destroyed) {
                rangeStream.destroy();
            }
        });
        return rangeStream.pipe(res);
    } catch (error) {
        return handleError(res, error, 'Stream video error');
    }
};

const deleteVideo = async (req, res) => {
    try {
        const result = await videoService.deleteVideo(
            req.params.lessonId,
            req.user?.user_id
        );

        return res.status(200).json({
            success: true,
            message: 'Video deleted successfully',
            data: result
        });
    } catch (error) {
        return handleError(res, error, 'Delete video error');
    }
};

module.exports = {
    authorizeUpload,
    uploadVideo,
    getLessonVideo,
    streamVideo,
    deleteVideo
};
