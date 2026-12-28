const courseContentService = require('../services/courseContent.service');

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

// =====================================================
// MODULES
// =====================================================

const createModule = async (req, res) => {
    try {
        const mod = await courseContentService.createCourseModule(
            req.params.courseId,
            req.user?.user_id,
            req.body
        );
        return res.status(201).json({
            success: true,
            message: 'Module created successfully.',
            data: mod
        });
    } catch (error) {
        return handleError(res, error, 'Create module error');
    }
};

const getModules = async (req, res) => {
    try {
        const modules = await courseContentService.getCourseModules(
            req.params.courseId,
            req.user?.user_id
        );
        return res.status(200).json({
            success: true,
            message: 'Modules retrieved successfully.',
            data: modules
        });
    } catch (error) {
        return handleError(res, error, 'Get modules error');
    }
};

const updateModule = async (req, res) => {
    try {
        const mod = await courseContentService.updateCourseModule(
            req.params.courseId,
            req.params.moduleId,
            req.user?.user_id,
            req.body
        );
        return res.status(200).json({
            success: true,
            message: 'Module updated successfully.',
            data: mod
        });
    } catch (error) {
        return handleError(res, error, 'Update module error');
    }
};

const deleteModule = async (req, res) => {
    try {
        const result = await courseContentService.deleteCourseModule(
            req.params.courseId,
            req.params.moduleId,
            req.user?.user_id
        );
        return res.status(200).json({
            success: true,
            message: 'Module deleted successfully.',
            data: result
        });
    } catch (error) {
        return handleError(res, error, 'Delete module error');
    }
};

// =====================================================
// LESSONS
// =====================================================

const createLesson = async (req, res) => {
    try {
        const lesson = await courseContentService.createModuleLesson(
            req.params.courseId,
            req.params.moduleId,
            req.user?.user_id,
            req.body
        );
        return res.status(201).json({
            success: true,
            message: 'Lesson created successfully.',
            data: lesson
        });
    } catch (error) {
        return handleError(res, error, 'Create lesson error');
    }
};

const getLessons = async (req, res) => {
    try {
        const lessons = await courseContentService.getModuleLessons(
            req.params.courseId,
            req.params.moduleId,
            req.user?.user_id
        );
        return res.status(200).json({
            success: true,
            message: 'Lessons retrieved successfully.',
            data: lessons
        });
    } catch (error) {
        return handleError(res, error, 'Get lessons error');
    }
};

const updateLesson = async (req, res) => {
    try {
        const lesson = await courseContentService.updateModuleLesson(
            req.params.courseId,
            req.params.moduleId,
            req.params.lessonId,
            req.user?.user_id,
            req.body
        );
        return res.status(200).json({
            success: true,
            message: 'Lesson updated successfully.',
            data: lesson
        });
    } catch (error) {
        return handleError(res, error, 'Update lesson error');
    }
};

const deleteLesson = async (req, res) => {
    try {
        const result = await courseContentService.deleteModuleLesson(
            req.params.courseId,
            req.params.moduleId,
            req.params.lessonId,
            req.user?.user_id
        );
        return res.status(200).json({
            success: true,
            message: 'Lesson deleted successfully.',
            data: result
        });
    } catch (error) {
        return handleError(res, error, 'Delete lesson error');
    }
};

// =====================================================
// HIERARCHICAL MATERIALS
// =====================================================

const authorizeHierarchicalMaterialUpload = async (req, res, next) => {
    try {
        await courseContentService.verifyHierarchicalLessonForTeacher(
            req.params.courseId,
            req.params.moduleId,
            req.params.lessonId,
            req.user?.user_id
        );
        return next();
    } catch (error) {
        return handleError(res, error, 'Hierarchical material authorization error');
    }
};

const uploadHierarchicalMaterial = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'No file uploaded. Please attach a file using the "file" form field.'
            });
        }

        const material = await courseContentService.uploadHierarchicalMaterial(
            req.params.courseId,
            req.params.moduleId,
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
        return handleError(res, error, 'Upload hierarchical material error');
    }
};

const getHierarchicalMaterials = async (req, res) => {
    try {
        const materials = await courseContentService.getHierarchicalLessonMaterials(
            req.params.courseId,
            req.params.moduleId,
            req.params.lessonId,
            req.user?.user_id
        );
        return res.status(200).json({
            success: true,
            message: 'Materials retrieved successfully',
            data: materials
        });
    } catch (error) {
        return handleError(res, error, 'Get hierarchical materials error');
    }
};

const updateHierarchicalMaterial = async (req, res) => {
    try {
        const material = await courseContentService.updateHierarchicalMaterial(
            req.params.courseId,
            req.params.moduleId,
            req.params.lessonId,
            req.params.materialId,
            req.user?.user_id,
            req.body
        );
        return res.status(200).json({
            success: true,
            message: 'Material updated successfully',
            data: material
        });
    } catch (error) {
        return handleError(res, error, 'Update hierarchical material error');
    }
};

const downloadHierarchicalMaterial = async (req, res) => {
    try {
        const fileData = await courseContentService.downloadHierarchicalMaterial(
            req.params.courseId,
            req.params.moduleId,
            req.params.lessonId,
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
                res.status(500).json({ success: false, message: 'Failed to stream material file.' });
            } else {
                res.destroy(streamError);
            }
        });
        req.on('close', () => {
            if (!stream.destroyed) stream.destroy();
        });
        return stream.pipe(res);
    } catch (error) {
        return handleError(res, error, 'Download hierarchical material error');
    }
};

const deleteHierarchicalMaterial = async (req, res) => {
    try {
        const result = await courseContentService.deleteHierarchicalMaterial(
            req.params.courseId,
            req.params.moduleId,
            req.params.lessonId,
            req.params.materialId,
            req.user?.user_id
        );
        return res.status(200).json({
            success: true,
            message: 'Material deleted successfully',
            data: result
        });
    } catch (error) {
        return handleError(res, error, 'Delete hierarchical material error');
    }
};

module.exports = {
    createModule,
    getModules,
    updateModule,
    deleteModule,
    createLesson,
    getLessons,
    updateLesson,
    deleteLesson,
    authorizeHierarchicalMaterialUpload,
    uploadHierarchicalMaterial,
    getHierarchicalMaterials,
    updateHierarchicalMaterial,
    downloadHierarchicalMaterial,
    deleteHierarchicalMaterial
};
