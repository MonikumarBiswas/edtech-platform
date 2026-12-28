const express = require('express');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { authorizeRoles } = require('../middlewares/role.middleware');
const { handleMaterialUpload } = require('../middlewares/upload.middleware');
const { handleVideoUpload } = require('../middlewares/videoUpload.middleware');
const {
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
} = require('../controllers/courseContent.controller');
const {
    authorizeLessonVideoUpload,
    uploadLessonVideo,
    getLessonVideo,
    deleteLessonVideo
} = require('../controllers/video.controller');

// Mounted at /api/courses
const router = express.Router();

// =====================================================
// MODULES: /api/courses/:courseId/modules
// =====================================================
router.post('/:courseId/modules', authenticateUser, authorizeRoles('TEACHER'), createModule);
router.get('/:courseId/modules', authenticateUser, getModules);
router.put('/:courseId/modules/:moduleId', authenticateUser, authorizeRoles('TEACHER'), updateModule);
router.delete('/:courseId/modules/:moduleId', authenticateUser, authorizeRoles('TEACHER'), deleteModule);

// =====================================================
// LESSONS: /api/courses/:courseId/modules/:moduleId/lessons
// =====================================================
router.post('/:courseId/modules/:moduleId/lessons', authenticateUser, authorizeRoles('TEACHER'), createLesson);
router.get('/:courseId/modules/:moduleId/lessons', authenticateUser, getLessons);
router.put('/:courseId/modules/:moduleId/lessons/:lessonId', authenticateUser, authorizeRoles('TEACHER'), updateLesson);
router.delete('/:courseId/modules/:moduleId/lessons/:lessonId', authenticateUser, authorizeRoles('TEACHER'), deleteLesson);

// =====================================================
// HIERARCHICAL MATERIALS:
// /api/courses/:courseId/modules/:moduleId/lessons/:lessonId/materials
// =====================================================
router.post(
    '/:courseId/modules/:moduleId/lessons/:lessonId/materials',
    authenticateUser,
    authorizeRoles('TEACHER'),
    authorizeHierarchicalMaterialUpload,
    handleMaterialUpload,
    uploadHierarchicalMaterial
);
router.get(
    '/:courseId/modules/:moduleId/lessons/:lessonId/materials',
    authenticateUser,
    getHierarchicalMaterials
);
router.put(
    '/:courseId/modules/:moduleId/lessons/:lessonId/materials/:materialId',
    authenticateUser,
    authorizeRoles('TEACHER'),
    updateHierarchicalMaterial
);
router.get(
    '/:courseId/modules/:moduleId/lessons/:lessonId/materials/:materialId/download',
    authenticateUser,
    downloadHierarchicalMaterial
);
router.delete(
    '/:courseId/modules/:moduleId/lessons/:lessonId/materials/:materialId',
    authenticateUser,
    authorizeRoles('TEACHER'),
    deleteHierarchicalMaterial
);

// =====================================================
// HIERARCHICAL LESSON VIDEO:
// /api/courses/:courseId/modules/:moduleId/lessons/:lessonId/video
// =====================================================
router.post(
    '/:courseId/modules/:moduleId/lessons/:lessonId/video',
    authenticateUser,
    authorizeRoles('TEACHER'),
    authorizeLessonVideoUpload,
    handleVideoUpload,
    uploadLessonVideo
);
router.get(
    '/:courseId/modules/:moduleId/lessons/:lessonId/video',
    authenticateUser,
    getLessonVideo
);
router.delete(
    '/:courseId/modules/:moduleId/lessons/:lessonId/video',
    authenticateUser,
    authorizeRoles('TEACHER'),
    deleteLessonVideo
);

module.exports = router;
