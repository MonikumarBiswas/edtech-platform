const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');

const RELATIVE_STORAGE_DIR = 'uploads/course-videos';
const STORAGE_ROOT = path.resolve(__dirname, '../', RELATIVE_STORAGE_DIR);
const MAX_FILE_SIZE_BYTES = Number(process.env.VIDEO_MAX_FILE_SIZE_BYTES || 500 * 1024 * 1024);
const ALLOWED_EXTENSIONS = new Set(['.mp4']);
const ALLOWED_MIME_TYPES = new Set(['video/mp4']);

fs.mkdirSync(STORAGE_ROOT, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, STORAGE_ROOT),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        cb(null, `${crypto.randomUUID()}${ext}`);
    }
});

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = String(file.mimetype || '').toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
        const error = new Error('Unsupported video format. Only MP4 video files are allowed.');
        error.statusCode = 400;
        return cb(error, false);
    }

    return cb(null, true);
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_FILE_SIZE_BYTES,
        files: 1
    }
});

const handleVideoUpload = (req, res, next) => {
    upload.single('video')(req, res, async (err) => {
        if (!err) {
            return next();
        }

        if (req.file?.path) {
            try {
                await fs.promises.unlink(req.file.path);
            } catch (cleanupError) {
                if (cleanupError.code !== 'ENOENT') {
                    console.error('Failed to clean up rejected video upload:', cleanupError.message);
                }
            }
        }

        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(413).json({
                    success: false,
                    message: `Video size exceeds the maximum allowed limit of ${Math.round(MAX_FILE_SIZE_BYTES / 1024 / 1024)} MB.`
                });
            }

            if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
                return res.status(400).json({
                    success: false,
                    message: 'Please upload exactly one video using the "video" form field.'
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

        console.error('Video upload error:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Failed to process uploaded video.'
        });
    });
};

module.exports = {
    MAX_FILE_SIZE_BYTES,
    ALLOWED_EXTENSIONS,
    ALLOWED_MIME_TYPES,
    RELATIVE_STORAGE_DIR,
    STORAGE_ROOT,
    handleVideoUpload
};
