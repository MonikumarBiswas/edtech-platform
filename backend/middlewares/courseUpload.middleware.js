const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');

const RELATIVE_MEDIA_DIR = 'uploads/course-media';
const RELATIVE_MATERIALS_DIR = 'uploads/course-materials';
const MEDIA_ROOT = path.resolve(__dirname, '..', RELATIVE_MEDIA_DIR);
const MATERIALS_ROOT = path.resolve(__dirname, '..', RELATIVE_MATERIALS_DIR);

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.mkv']);
const MATERIAL_EXTENSIONS = new Set(['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.zip']);

const CANONICAL_MATERIAL_MIME = {
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.ppt': 'application/vnd.ms-powerpoint',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.txt': 'text/plain',
    '.zip': 'application/zip'
};

const MAX_MEDIA_FILE_SIZE = 200 * 1024 * 1024;    // 200 MB max (video)
const MAX_IMAGE_FILE_SIZE = 10 * 1024 * 1024;     // 10 MB max (thumbnail photo)
const MAX_MATERIAL_FILE_SIZE = 20 * 1024 * 1024;  // 20 MB max (each material)

const ensureDir = (dir) => {
    fs.mkdirSync(dir, { recursive: true });
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        try {
            const targetDir = file.fieldname === 'materials' ? MATERIALS_ROOT : MEDIA_ROOT;
            ensureDir(targetDir);
            cb(null, targetDir);
        } catch (err) {
            cb(err);
        }
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        cb(null, `${crypto.randomUUID()}${ext}`);
    }
});

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();

    if (file.fieldname === 'thumbnail') {
        if (!IMAGE_EXTENSIONS.has(ext) || !String(file.mimetype || '').startsWith('image/')) {
            const err = new Error('Thumbnail must be a valid image file (.jpg, .jpeg, .png, .webp).');
            err.statusCode = 400;
            return cb(err, false);
        }
        return cb(null, true);
    }

    if (file.fieldname === 'video') {
        if (!VIDEO_EXTENSIONS.has(ext) || !String(file.mimetype || '').startsWith('video/')) {
            const err = new Error('Video must be a valid video file (.mp4, .webm, .mov, .mkv).');
            err.statusCode = 400;
            return cb(err, false);
        }
        return cb(null, true);
    }

    if (file.fieldname === 'materials') {
        if (!MATERIAL_EXTENSIONS.has(ext)) {
            const err = new Error(
                `Unsupported material file type "${ext}". Allowed: ${[...MATERIAL_EXTENSIONS].join(', ')}.`
            );
            err.statusCode = 400;
            return cb(err, false);
        }
        return cb(null, true);
    }

    const err = new Error(`Unexpected upload field: ${file.fieldname}`);
    err.statusCode = 400;
    return cb(err, false);
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_MEDIA_FILE_SIZE,
        files: 12
    }
});

const safeUnlink = (filePath) => {
    if (!filePath) return;
    fs.promises.unlink(filePath).catch(() => {});
};

const cleanupUploadedFiles = (files) => {
    if (!files) return;
    Object.values(files).forEach((list) => {
        if (Array.isArray(list)) {
            list.forEach((f) => safeUnlink(f?.path));
        }
    });
};

const handleCourseMediaUpload = (req, res, next) => {
    upload.fields([
        { name: 'thumbnail', maxCount: 1 },
        { name: 'video', maxCount: 1 },
        { name: 'materials', maxCount: 10 }
    ])(req, res, (err) => {
        if (err) {
            cleanupUploadedFiles(req.files);

            if (err instanceof multer.MulterError) {
                const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
                const message =
                    err.code === 'LIMIT_FILE_SIZE'
                        ? 'Uploaded file exceeds the maximum allowed size.'
                        : err.message;
                return res.status(status).json({ success: false, message });
            }

            if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
                return res.status(err.statusCode).json({ success: false, message: err.message });
            }

            console.error('Course media upload error:', err.message);
            return res.status(500).json({ success: false, message: 'Failed to process uploaded files.' });
        }

        const thumb = req.files?.thumbnail?.[0];
        if (thumb && thumb.size > MAX_IMAGE_FILE_SIZE) {
            cleanupUploadedFiles(req.files);
            return res.status(413).json({
                success: false,
                message: 'Thumbnail photo must not exceed 10 MB.'
            });
        }

        const materials = req.files?.materials || [];
        for (const mat of materials) {
            if (mat.size > MAX_MATERIAL_FILE_SIZE) {
                cleanupUploadedFiles(req.files);
                return res.status(413).json({
                    success: false,
                    message: `Material "${mat.originalname}" exceeds the 20 MB limit.`
                });
            }
        }

        return next();
    });
};

module.exports = {
    RELATIVE_MEDIA_DIR,
    RELATIVE_MATERIALS_DIR,
    MEDIA_ROOT,
    MATERIALS_ROOT,
    CANONICAL_MATERIAL_MIME,
    handleCourseMediaUpload,
    cleanupUploadedFiles
};
