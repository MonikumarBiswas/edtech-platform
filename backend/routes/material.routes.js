const express = require('express');
const { authenticateUser } = require('../middlewares/auth.middleware');
const { handleMaterialUpload } = require('../middlewares/upload.middleware');
const {
    authorizeUpload,
    uploadMaterial,
    getLessonMaterials,
    getMaterialById,
    downloadMaterial,
    deleteMaterial
} = require('../controllers/material.controller');

// Mounted at /api/lessons
const lessonMaterialRoutes = express.Router();

lessonMaterialRoutes.post(
    '/:lessonId/materials',
    authenticateUser,
    authorizeUpload,
    handleMaterialUpload,
    uploadMaterial
);

lessonMaterialRoutes.get(
    '/:lessonId/materials',
    authenticateUser,
    getLessonMaterials
);

// Mounted at /api/materials
const materialRoutes = express.Router();

materialRoutes.get(
    '/:materialId',
    authenticateUser,
    getMaterialById
);

materialRoutes.get(
    '/:materialId/download',
    authenticateUser,
    downloadMaterial
);

materialRoutes.delete(
    '/:materialId',
    authenticateUser,
    deleteMaterial
);

module.exports = {
    lessonMaterialRoutes,
    materialRoutes
};
