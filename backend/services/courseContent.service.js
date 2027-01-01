const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { pool } = require('../config/db');
const {
    findCourseById,
    findUserAuthContext,
    isActiveCourseInstructor
} = require('../models/course.model');
const {
    findMaterialWithContextById
} = require('../models/material.model');
const { canStudentAccessCourse } = require('./courseAccess.service');
const {
    createModule,
    findModuleByIdInCourse,
    findModulesByCourseId,
    getNextModulePosition,
    updateModuleByIdInCourse,
    deleteModuleByIdInCourse,
    createLesson,
    findLessonByIdInModule,
    findLessonsByModuleId,
    getNextLessonPosition,
    updateLessonByIdInModule,
    deleteLessonByIdInModule,
    findMediaForModule,
    findMediaForLesson
} = require('../models/courseContent.model');
const {
    countLessonsUsingVideoAsset,
    deleteVideoAssetById
} = require('../models/video.model');
const localStorageService = require('./storage/localStorageService');
const localVideoStorageService = require('./storage/localVideoStorageService');
const materialService = require('./material.service');

const MAX_BIGINT = 9223372036854775807n;
const MAX_INT = 2147483647;
const MAX_TITLE_LENGTH = 255;
const MAX_TEXT_BYTES = 65535;

const createHttpError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const parsePositiveBigInt = (rawValue, errorMessage, statusCode = 400) => {
    if (rawValue === undefined || rawValue === null) {
        throw createHttpError(errorMessage, statusCode);
    }

    if (typeof rawValue === 'number') {
        if (!Number.isSafeInteger(rawValue) || rawValue <= 0) {
            throw createHttpError(errorMessage, statusCode);
        }
        return String(rawValue);
    }

    const trimmed = String(rawValue).trim();
    if (!/^\d+$/.test(trimmed)) {
        throw createHttpError(errorMessage, statusCode);
    }

    const parsed = BigInt(trimmed);
    if (parsed < 1n || parsed > MAX_BIGINT) {
        throw createHttpError(errorMessage, statusCode);
    }

    return parsed.toString();
};

const parseNonNegativeInt = (rawValue, fieldName, { min = 0 } = {}) => {
    if (typeof rawValue === 'boolean' || rawValue === null || rawValue === '') {
        throw createHttpError(`${fieldName} must be an integer >= ${min}.`, 400);
    }

    const num = Number(rawValue);
    if (!Number.isInteger(num) || num < min || num > MAX_INT) {
        throw createHttpError(`${fieldName} must be an integer between ${min} and ${MAX_INT}.`, 400);
    }

    return num;
};

const validateTitle = (rawTitle, label = 'title') => {
    if (typeof rawTitle !== 'string' || rawTitle.trim().length === 0) {
        throw createHttpError(`${label} is required and must be a non-empty string.`, 400);
    }
    const trimmed = rawTitle.trim();
    if (trimmed.length > MAX_TITLE_LENGTH) {
        throw createHttpError(`${label} must not exceed ${MAX_TITLE_LENGTH} characters.`, 400);
    }
    return trimmed;
};

const validateOptionalDescription = (rawDescription) => {
    if (rawDescription === null) {
        return null;
    }
    if (typeof rawDescription !== 'string') {
        throw createHttpError('description must be a string or null.', 400);
    }
    const trimmed = rawDescription.trim();
    if (Buffer.byteLength(trimmed, 'utf8') > MAX_TEXT_BYTES) {
        throw createHttpError('description exceeds maximum allowed length.', 400);
    }
    return trimmed.length === 0 ? null : trimmed;
};

const getActiveUserContext = async (rawUserId) => {
    const userId = parsePositiveBigInt(rawUserId, 'Invalid token payload.', 401);
    const userContext = await findUserAuthContext(userId);

    if (!userContext) {
        throw createHttpError('User account not found.', 401);
    }

    if (String(userContext.status).toUpperCase() !== 'ACTIVE') {
        throw createHttpError('Your account is not active.', 403);
    }

    return { userId, roles: userContext.roles };
};

const verifyTeacherCourseOwnership = async (rawCourseId, rawUserId) => {
    const userCtx = await getActiveUserContext(rawUserId);

    if (!userCtx.roles.includes('TEACHER')) {
        throw createHttpError(
            'Forbidden. Only teachers can manage course modules, lessons, and materials.',
            403
        );
    }

    const courseId = parsePositiveBigInt(
        rawCourseId,
        'Invalid course ID. Course ID must be a positive integer.',
        400
    );

    const course = await findCourseById(courseId);
    if (!course) {
        throw createHttpError('Course not found.', 404);
    }

    const isAssigned = await isActiveCourseInstructor(courseId, userCtx.userId);
    if (!isAssigned) {
        throw createHttpError(
            'Forbidden. You do not have permission to manage content for this course.',
            403
        );
    }

    return { userCtx, courseId, course };
};

const verifyCourseReadAccess = async (rawCourseId, rawUserId) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const courseId = parsePositiveBigInt(
        rawCourseId,
        'Invalid course ID. Course ID must be a positive integer.',
        400
    );

    const course = await findCourseById(courseId);
    if (!course) {
        throw createHttpError('Course not found.', 404);
    }

    const isAdmin = userCtx.roles.includes('ADMIN');
    const isTeacher = userCtx.roles.includes('TEACHER');
    const isStudent = userCtx.roles.includes('STUDENT');

    if (isAdmin) {
        return { userCtx, courseId, course, includeUnpublished: true };
    }

    if (isTeacher && (await isActiveCourseInstructor(courseId, userCtx.userId))) {
        return { userCtx, courseId, course, includeUnpublished: true };
    }

    if (isStudent && String(course.status).toUpperCase() === 'PUBLISHED') {
        const enrolled = await canStudentAccessCourse(courseId, userCtx.userId);
        if (enrolled) {
            return { userCtx, courseId, course, includeUnpublished: false };
        }
    }

    throw createHttpError(
        'Forbidden. You do not have permission to access this course content.',
        403
    );
};

const cleanupOrphanedMediaFiles = async ({ materials = [], videos = [] }) => {
    for (const mat of materials) {
        if (mat?.file_url) {
            await localStorageService.deleteFile(mat.file_url).catch((err) => {
                console.error(`Failed to delete material file ${mat.file_url}:`, err.message);
            });
        }
    }

    for (const vid of videos) {
        if (vid && String(vid.provider).toUpperCase() === 'LOCAL' && vid.provider_asset_id) {
            await localVideoStorageService.deleteVideoFile(vid.provider_asset_id).catch((err) => {
                console.error(`Failed to delete video file ${vid.provider_asset_id}:`, err.message);
            });
        }
    }
};

// =====================================================
// MODULE SERVICES
// =====================================================

const createCourseModule = async (rawCourseId, rawUserId, payload = {}) => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw createHttpError('Request body must be a valid JSON object.', 400);
    }

    const { courseId } = await verifyTeacherCourseOwnership(rawCourseId, rawUserId);
    const title = validateTitle(payload.title, 'Module title');

    const position =
        payload.position !== undefined && payload.position !== null && payload.position !== ''
            ? parseNonNegativeInt(payload.position, 'position', { min: 1 })
            : await getNextModulePosition(courseId);

    const moduleId = await createModule({ courseId, title, position });
    const created = await findModuleByIdInCourse(moduleId, courseId);

    return {
        ...created,
        lessons: []
    };
};

const getCourseModules = async (rawCourseId, rawUserId) => {
    const { courseId, includeUnpublished } = await verifyCourseReadAccess(rawCourseId, rawUserId);
    return findModulesByCourseId(courseId, { includeUnpublished });
};

const updateCourseModule = async (rawCourseId, rawModuleId, rawUserId, payload = {}) => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw createHttpError('Request body must be a valid JSON object.', 400);
    }

    const { courseId } = await verifyTeacherCourseOwnership(rawCourseId, rawUserId);
    const moduleId = parsePositiveBigInt(
        rawModuleId,
        'Invalid module ID. Module ID must be a positive integer.',
        400
    );

    const existing = await findModuleByIdInCourse(moduleId, courseId);
    if (!existing) {
        throw createHttpError('Module not found in this course.', 404);
    }

    const updates = {};
    if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
        updates.title = validateTitle(payload.title, 'Module title');
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'position')) {
        updates.position = parseNonNegativeInt(payload.position, 'position', { min: 1 });
    }

    if (Object.keys(updates).length === 0) {
        throw createHttpError('At least one field (title or position) is required.', 400);
    }

    await updateModuleByIdInCourse(moduleId, courseId, updates);
    return findModuleByIdInCourse(moduleId, courseId);
};

const deleteCourseModule = async (rawCourseId, rawModuleId, rawUserId) => {
    const { courseId } = await verifyTeacherCourseOwnership(rawCourseId, rawUserId);
    const moduleId = parsePositiveBigInt(
        rawModuleId,
        'Invalid module ID. Module ID must be a positive integer.',
        400
    );

    const existing = await findModuleByIdInCourse(moduleId, courseId);
    if (!existing) {
        throw createHttpError('Module not found in this course.', 404);
    }

    let mediaToCleanup = { materials: [], videos: [] };
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const media = await findMediaForModule(moduleId, connection);
        const affected = await deleteModuleByIdInCourse(moduleId, courseId, connection);
        if (affected === 0) {
            throw createHttpError('Module not found in this course.', 404);
        }

        const unreferencedVideos = [];
        for (const vid of media.videos) {
            const refs = await countLessonsUsingVideoAsset(vid.video_asset_id, connection);
            if (refs === 0) {
                await deleteVideoAssetById(vid.video_asset_id, connection);
                unreferencedVideos.push(vid);
            }
        }

        await connection.commit();
        mediaToCleanup = { materials: media.materials, videos: unreferencedVideos };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    await cleanupOrphanedMediaFiles(mediaToCleanup);

    return {
        module_id: Number(moduleId),
        course_id: Number(courseId)
    };
};

// =====================================================
// LESSON SERVICES
// =====================================================

const createModuleLesson = async (rawCourseId, rawModuleId, rawUserId, payload = {}) => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw createHttpError('Request body must be a valid JSON object.', 400);
    }

    const { courseId } = await verifyTeacherCourseOwnership(rawCourseId, rawUserId);
    const moduleId = parsePositiveBigInt(
        rawModuleId,
        'Invalid module ID. Module ID must be a positive integer.',
        400
    );

    const existingModule = await findModuleByIdInCourse(moduleId, courseId);
    if (!existingModule) {
        throw createHttpError('Module not found in this course.', 404);
    }

    const title = validateTitle(payload.title, 'Lesson title');
    const description =
        payload.description !== undefined ? validateOptionalDescription(payload.description) : null;
    const durationSeconds =
        payload.duration_seconds !== undefined && payload.duration_seconds !== null && payload.duration_seconds !== ''
            ? parseNonNegativeInt(payload.duration_seconds, 'duration_seconds', { min: 0 })
            : 0;
    const position =
        payload.position !== undefined && payload.position !== null && payload.position !== ''
            ? parseNonNegativeInt(payload.position, 'position', { min: 1 })
            : await getNextLessonPosition(moduleId);

    let isPublished = false;
    if (payload.is_published !== undefined) {
        if (typeof payload.is_published !== 'boolean') {
            throw createHttpError('is_published must be a boolean.', 400);
        }
        isPublished = payload.is_published;
    }

    const lessonId = await createLesson({
        moduleId,
        title,
        description,
        durationSeconds,
        position,
        isPublished
    });

    const created = await findLessonByIdInModule(lessonId, moduleId, courseId);
    return {
        ...created,
        materials: []
    };
};

const getModuleLessons = async (rawCourseId, rawModuleId, rawUserId) => {
    const { courseId, includeUnpublished } = await verifyCourseReadAccess(rawCourseId, rawUserId);
    const moduleId = parsePositiveBigInt(
        rawModuleId,
        'Invalid module ID. Module ID must be a positive integer.',
        400
    );

    const existingModule = await findModuleByIdInCourse(moduleId, courseId);
    if (!existingModule) {
        throw createHttpError('Module not found in this course.', 404);
    }

    return findLessonsByModuleId(moduleId, { includeUnpublished });
};

const updateModuleLesson = async (rawCourseId, rawModuleId, rawLessonId, rawUserId, payload = {}) => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw createHttpError('Request body must be a valid JSON object.', 400);
    }

    const { courseId } = await verifyTeacherCourseOwnership(rawCourseId, rawUserId);
    const moduleId = parsePositiveBigInt(
        rawModuleId,
        'Invalid module ID. Module ID must be a positive integer.',
        400
    );
    const lessonId = parsePositiveBigInt(
        rawLessonId,
        'Invalid lesson ID. Lesson ID must be a positive integer.',
        400
    );

    const existingLesson = await findLessonByIdInModule(lessonId, moduleId, courseId);
    if (!existingLesson) {
        throw createHttpError('Lesson not found in this module.', 404);
    }

    const updates = {};
    if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
        updates.title = validateTitle(payload.title, 'Lesson title');
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
        updates.description = validateOptionalDescription(payload.description);
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'duration_seconds')) {
        updates.duration_seconds =
            payload.duration_seconds === undefined || payload.duration_seconds === null || payload.duration_seconds === ''
                ? 0
                : parseNonNegativeInt(payload.duration_seconds, 'duration_seconds', { min: 0 });
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'position')) {
        updates.position = parseNonNegativeInt(payload.position, 'position', { min: 1 });
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'is_published')) {
        if (typeof payload.is_published !== 'boolean') {
            throw createHttpError('is_published must be a boolean.', 400);
        }
        updates.is_published = payload.is_published ? 1 : 0;
    }

    if (Object.keys(updates).length === 0) {
        throw createHttpError(
            'At least one updatable field (title, description, duration_seconds, position, is_published) is required.',
            400
        );
    }

    await updateLessonByIdInModule(lessonId, moduleId, updates);
    return findLessonByIdInModule(lessonId, moduleId, courseId);
};

const deleteModuleLesson = async (rawCourseId, rawModuleId, rawLessonId, rawUserId) => {
    const { courseId } = await verifyTeacherCourseOwnership(rawCourseId, rawUserId);
    const moduleId = parsePositiveBigInt(
        rawModuleId,
        'Invalid module ID. Module ID must be a positive integer.',
        400
    );
    const lessonId = parsePositiveBigInt(
        rawLessonId,
        'Invalid lesson ID. Lesson ID must be a positive integer.',
        400
    );

    const existingLesson = await findLessonByIdInModule(lessonId, moduleId, courseId);
    if (!existingLesson) {
        throw createHttpError('Lesson not found in this module.', 404);
    }

    let mediaToCleanup = { materials: [], videos: [] };
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const media = await findMediaForLesson(lessonId, connection);
        const affected = await deleteLessonByIdInModule(lessonId, moduleId, connection);
        if (affected === 0) {
            throw createHttpError('Lesson not found in this module.', 404);
        }

        const unreferencedVideos = [];
        for (const vid of media.videos) {
            const refs = await countLessonsUsingVideoAsset(vid.video_asset_id, connection);
            if (refs === 0) {
                await deleteVideoAssetById(vid.video_asset_id, connection);
                unreferencedVideos.push(vid);
            }
        }

        await connection.commit();
        mediaToCleanup = { materials: media.materials, videos: unreferencedVideos };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    await cleanupOrphanedMediaFiles(mediaToCleanup);

    return {
        lesson_id: Number(lessonId),
        module_id: Number(moduleId),
        course_id: Number(courseId)
    };
};

// =====================================================
// HIERARCHICAL LESSON MATERIAL HELPERS (IDOR-PROOF)
// =====================================================

const verifyHierarchicalLessonForTeacher = async (rawCourseId, rawModuleId, rawLessonId, rawUserId) => {
    const { courseId } = await verifyTeacherCourseOwnership(rawCourseId, rawUserId);
    const moduleId = parsePositiveBigInt(
        rawModuleId,
        'Invalid module ID. Module ID must be a positive integer.',
        400
    );
    const lessonId = parsePositiveBigInt(
        rawLessonId,
        'Invalid lesson ID. Lesson ID must be a positive integer.',
        400
    );

    const lesson = await findLessonByIdInModule(lessonId, moduleId, courseId);
    if (!lesson) {
        throw createHttpError('Lesson not found in the specified course/module.', 404);
    }

    return { courseId, moduleId, lessonId, lesson };
};

const verifyHierarchicalLessonForRead = async (rawCourseId, rawModuleId, rawLessonId, rawUserId) => {
    const { courseId, includeUnpublished } = await verifyCourseReadAccess(rawCourseId, rawUserId);
    const moduleId = parsePositiveBigInt(
        rawModuleId,
        'Invalid module ID. Module ID must be a positive integer.',
        400
    );
    const lessonId = parsePositiveBigInt(
        rawLessonId,
        'Invalid lesson ID. Lesson ID must be a positive integer.',
        400
    );

    const lesson = await findLessonByIdInModule(lessonId, moduleId, courseId);
    if (!lesson || (!includeUnpublished && !lesson.is_published)) {
        throw createHttpError('Lesson not found in the specified course/module.', 404);
    }

    return { courseId, moduleId, lessonId, lesson };
};

const verifyHierarchicalMaterialInLesson = async (
    rawCourseId,
    rawModuleId,
    rawLessonId,
    rawMaterialId,
    rawUserId,
    { forManage = false } = {}
) => {
    if (forManage) {
        await verifyHierarchicalLessonForTeacher(rawCourseId, rawModuleId, rawLessonId, rawUserId);
    } else {
        await verifyHierarchicalLessonForRead(rawCourseId, rawModuleId, rawLessonId, rawUserId);
    }

    const materialId = parsePositiveBigInt(
        rawMaterialId,
        'Invalid material ID. Material ID must be a positive integer.',
        400
    );

    const materialContext = await findMaterialWithContextById(materialId);
    if (
        !materialContext ||
        String(materialContext.lesson_id) !== String(rawLessonId).trim() ||
        String(materialContext.module_id) !== String(rawModuleId).trim() ||
        String(materialContext.course_id) !== String(rawCourseId).trim()
    ) {
        throw createHttpError('Material not found in the specified lesson.', 404);
    }

    return { materialId, materialContext };
};

const uploadHierarchicalMaterial = async (
    rawCourseId,
    rawModuleId,
    rawLessonId,
    rawUserId,
    file,
    rawTitle
) => {
    const { lessonId } = await verifyHierarchicalLessonForTeacher(
        rawCourseId,
        rawModuleId,
        rawLessonId,
        rawUserId
    );
    return materialService.uploadMaterial(lessonId, rawUserId, file, rawTitle);
};

const getHierarchicalLessonMaterials = async (rawCourseId, rawModuleId, rawLessonId, rawUserId) => {
    const { lessonId } = await verifyHierarchicalLessonForRead(
        rawCourseId,
        rawModuleId,
        rawLessonId,
        rawUserId
    );
    return materialService.getLessonMaterials(lessonId, rawUserId);
};

const updateHierarchicalMaterial = async (
    rawCourseId,
    rawModuleId,
    rawLessonId,
    rawMaterialId,
    rawUserId,
    payload
) => {
    const { materialId } = await verifyHierarchicalMaterialInLesson(
        rawCourseId,
        rawModuleId,
        rawLessonId,
        rawMaterialId,
        rawUserId,
        { forManage: true }
    );
    return materialService.updateMaterialMetadata(materialId, rawUserId, payload);
};

const downloadHierarchicalMaterial = async (
    rawCourseId,
    rawModuleId,
    rawLessonId,
    rawMaterialId,
    rawUserId
) => {
    const { materialId } = await verifyHierarchicalMaterialInLesson(
        rawCourseId,
        rawModuleId,
        rawLessonId,
        rawMaterialId,
        rawUserId,
        { forManage: false }
    );
    return materialService.downloadMaterial(materialId, rawUserId);
};

const deleteHierarchicalMaterial = async (
    rawCourseId,
    rawModuleId,
    rawLessonId,
    rawMaterialId,
    rawUserId
) => {
    const { materialId } = await verifyHierarchicalMaterialInLesson(
        rawCourseId,
        rawModuleId,
        rawLessonId,
        rawMaterialId,
        rawUserId,
        { forManage: true }
    );
    return materialService.deleteMaterial(materialId, rawUserId);
};

module.exports = {
    createCourseModule,
    getCourseModules,
    updateCourseModule,
    deleteCourseModule,
    createModuleLesson,
    getModuleLessons,
    updateModuleLesson,
    deleteModuleLesson,
    verifyHierarchicalLessonForTeacher,
    uploadHierarchicalMaterial,
    getHierarchicalLessonMaterials,
    updateHierarchicalMaterial,
    downloadHierarchicalMaterial,
    deleteHierarchicalMaterial,
    cleanupOrphanedMediaFiles
};
