const materialService = require('../services/material.service');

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

// Pre-upload authorization & lesson check so Multer doesn't buffer unauthorized uploads
const authorizeUpload = async (req, res, next) => {
    try {
        await materialService.authorizeMaterialUpload(
            req.params.lessonId,
            req.user?.user_id
        );
        return next();
    } catch (error) {
        return handleError(res, error, 'Material upload authorization error');
    }
};

const uploadMaterial = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'No file uploaded. Please attach a file using the "file" form field.'
            });
        }

        const material = await materialService.uploadMaterial(
            req.params.lessonId,
            req.user?.user_id,
            req.file,
            req.body?.title
        );

        return res.status(201).json({
            success: true,
            message: 'Material uploaded successfully',
            data: material
        });
    } catch (error) {
        return handleError(res, error, 'Upload material error');
    }
};

const getLessonMaterials = async (req, res) => {
    try {
        const materials = await materialService.getLessonMaterials(
            req.params.lessonId,
            req.user?.user_id
        );

        return res.status(200).json({
            success: true,
            message: 'Materials retrieved successfully',
            data: materials
        });
    } catch (error) {
        return handleError(res, error, 'Get lesson materials error');
    }
};

const getMaterialById = async (req, res) => {
    try {
        const material = await materialService.getMaterialById(
            req.params.materialId,
            req.user?.user_id
        );

        return res.status(200).json({
            success: true,
            message: 'Material retrieved successfully',
            data: material
        });
    } catch (error) {
        return handleError(res, error, 'Get material error');
    }
};

const downloadMaterial = async (req, res) => {
    try {
        const fileData = await materialService.downloadMaterial(
            req.params.materialId,
            req.user?.user_id
        );

        res.setHeader('Content-Type', fileData.mimeType);
        res.setHeader('Content-Length', String(fileData.size));
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${fileData.asciiFallback}"; filename*=UTF-8''${fileData.utf8Encoded}`
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');

        const stream = fileData.createReadStream();

        stream.on('error', (streamError) => {
            console.error('Material download stream error:', streamError.message);
            if (!res.headersSent) {
                res.status(500).json({
                    success: false,
                    message: 'Failed to stream material file.'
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
        return handleError(res, error, 'Download material error');
    }
};

const deleteMaterial = async (req, res) => {
    try {
        const result = await materialService.deleteMaterial(
            req.params.materialId,
            req.user?.user_id
        );

        return res.status(200).json({
            success: true,
            message: 'Material deleted successfully',
            data: result
        });
    } catch (error) {
        return handleError(res, error, 'Delete material error');
    }
};

module.exports = {
    authorizeUpload,
    uploadMaterial,
    getLessonMaterials,
    getMaterialById,
    downloadMaterial,
    deleteMaterial
};
