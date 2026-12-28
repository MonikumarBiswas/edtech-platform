const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const multer = require('multer');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
const {
    VIDEO_STORAGE_ROOT,
    ensureVideoStorageDir
} = require('../services/storage/localVideoStorageService');

const DEFAULT_MAX_VIDEO_MB = 500;
const configuredMb = Number(process.env.VIDEO_MAX_FILE_SIZE_MB);
const MAX_VIDEO_SIZE_BYTES =
    Number.isFinite(configuredMb) && configuredMb > 0
        ? Math.floor(configuredMb * 1024 * 1024)
        : DEFAULT_MAX_VIDEO_MB * 1024 * 1024;

const ALLOWED_VIDEO_EXTENSIONS = new Set(['.mp4']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'application/mp4']);

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        ensureVideoStorageDir()
            .then(() => cb(null, VIDEO_STORAGE_ROOT))
            .catch((err) => cb(err));
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase() || '.mp4';
        cb(null, `${crypto.randomUUID()}${ext}`);
    }
});

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = String(file.mimetype || '').toLowerCase().trim();

    if (!ALLOWED_VIDEO_EXTENSIONS.has(ext) || !ALLOWED_VIDEO_MIMES.has(mime)) {
        const error = new Error('Unsupported video format. Only MP4 (video/mp4) videos are supported.');
        error.statusCode = 400;
        return cb(error, false);
    }

    return cb(null, true);
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_VIDEO_SIZE_BYTES,
        files: 1
    }
});

const cleanupVideoFile = (file) => {
    if (file?.path) {
        fs.promises.unlink(file.path).catch(() => {});
    }
};

const handleVideoUpload = (req, res, next) => {
    upload.single('video')(req, res, (err) => {
        if (!err) {
            return next();
        }

        cleanupVideoFile(req.file);

        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                const limitMb = Math.round(MAX_VIDEO_SIZE_BYTES / (1024 * 1024));
                return res.status(413).json({
                    success: false,
                    message: `Video size exceeds the maximum allowed limit of ${limitMb} MB.`
                });
            }

            if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
                return res.status(400).json({
                    success: false,
                    message: 'Please upload exactly one video file using the "video" form field.'
                });
            }

            return res.status(400).json({
                success: false,
                message: err.message
            });
        }

        if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
            return res.status(err.statusCode).json({
                success: false,
                message: err.message
            });
        }

        console.error('Video upload middleware error:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Failed to process uploaded video.'
        });
    });
};

module.exports = {
    MAX_VIDEO_SIZE_BYTES,
    ALLOWED_VIDEO_EXTENSIONS,
    ALLOWED_VIDEO_MIMES,
    handleVideoUpload,
    cleanupVideoFile
};
