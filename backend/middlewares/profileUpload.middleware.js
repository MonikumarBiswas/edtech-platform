const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const PROFILE_UPLOAD_DIR = path.resolve(__dirname, '../uploads/profile-pictures');

const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp'
]);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        fs.mkdirSync(PROFILE_UPLOAD_DIR, { recursive: true });
        cb(null, PROFILE_UPLOAD_DIR);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.jpg';
        const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
        cb(null, `avatar-${req.user?.user_id || 'user'}-${unique}${safeExt}`);
    }
});

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
        const err = new Error('Invalid image format. Only JPG, JPEG, PNG, and WebP are allowed.');
        err.statusCode = 400;
        return cb(err, false);
    }
    return cb(null, true);
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 3 * 1024 * 1024 // 3 MB
    }
});

const uploadProfilePictureMiddleware = (req, res, next) => {
    upload.single('avatar')(req, res, (err) => {
        if (!err) return next();
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                message: 'Profile picture must be smaller than 3 MB.'
            });
        }
        return res.status(err.statusCode || 400).json({
            success: false,
            message: err.message || 'Failed to upload profile picture.'
        });
    });
};

module.exports = {
    uploadProfilePictureMiddleware,
    PROFILE_UPLOAD_DIR
};
