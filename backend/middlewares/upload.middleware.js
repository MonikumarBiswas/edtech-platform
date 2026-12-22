const path = require('node:path');
const multer = require('multer');

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const ALLOWED_EXTENSIONS = new Set([
    '.pdf',
    '.doc',
    '.docx',
    '.ppt',
    '.pptx',
    '.txt',
    '.zip'
]);

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext)) {
        const error = new Error(
            `Unsupported file type. Allowed types: ${[...ALLOWED_EXTENSIONS].join(', ')}.`
        );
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

const handleMaterialUpload = (req, res, next) => {
    upload.single('file')(req, res, (err) => {
        if (!err) {
            return next();
        }

        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(413).json({
                    success: false,
                    message: 'File size exceeds the maximum allowed limit of 20 MB.'
                });
            }

            if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
                return res.status(400).json({
                    success: false,
                    message: 'Please upload exactly one file using the "file" form field.'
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

        console.error('File upload error:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Failed to process uploaded file.'
        });
    });
};

module.exports = {
    MAX_FILE_SIZE_BYTES,
    ALLOWED_EXTENSIONS,
    handleMaterialUpload
};
