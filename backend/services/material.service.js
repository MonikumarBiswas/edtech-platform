const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { pool } = require('../config/db');
const {
    findUserAuthContext,
    isActiveCourseInstructor
} = require('../models/course.model');
const { canStudentAccessCourse } = require('./courseAccess.service');
const {
    findLessonWithCourse,
    createMaterial,
    findMaterialById,
    findMaterialsByLessonId,
    findMaterialWithContextById,
    deleteMaterialById
} = require('../models/material.model');
const localStorageService = require('./storage/localStorageService');

const MAX_BIGINT = 9223372036854775807n;
const MAX_TITLE_LENGTH = 255;

const CANONICAL_MIME_TYPES = {
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.ppt': 'application/vnd.ms-powerpoint',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.txt': 'text/plain',
    '.zip': 'application/zip'
};

const OLE2_SIGNATURE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const ZIP_SIGNATURES = [
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from([0x50, 0x4b, 0x05, 0x06]),
    Buffer.from([0x50, 0x4b, 0x07, 0x08])
];
const CONTENT_TYPES_MARKER = Buffer.from('[Content_Types].xml');
const DOCX_DIR_MARKER = Buffer.from('word/');
const PPTX_DIR_MARKER = Buffer.from('ppt/');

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

const startsWithZipSignature = (buffer) =>
    buffer.length >= 4 && ZIP_SIGNATURES.some((sig) => buffer.subarray(0, 4).equals(sig));

const isValidPlainText = (buffer) => {
    if (buffer.includes(0x00)) {
        return false;
    }

    for (let i = 0; i < buffer.length; i += 1) {
        const byte = buffer[i];
        const isDisallowedControl =
            (byte >= 0x01 && byte <= 0x08) ||
            byte === 0x0b ||
            byte === 0x0c ||
            (byte >= 0x0e && byte <= 0x1f);
        if (isDisallowedControl) {
            return false;
        }
    }

    try {
        new TextDecoder('utf-8', { fatal: true }).decode(buffer);
        return true;
    } catch {
        return false;
    }
};

const validateFileContent = (file) => {
    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
        throw createHttpError('A non-empty file is required.', 400);
    }

    const ext = path.extname(file.originalname || '').toLowerCase();
    const canonicalMimeType = CANONICAL_MIME_TYPES[ext];

    if (!canonicalMimeType) {
        throw createHttpError(
            `Unsupported file type. Allowed types: ${Object.keys(CANONICAL_MIME_TYPES).join(', ')}.`,
            400
        );
    }

    const buffer = file.buffer;

    if (ext === '.pdf') {
        if (buffer.length < 5 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
            throw createHttpError('Invalid PDF file content.', 400);
        }
    } else if (ext === '.doc' || ext === '.ppt') {
        if (buffer.length < 8 || !buffer.subarray(0, 8).equals(OLE2_SIGNATURE)) {
            throw createHttpError(`Invalid ${ext.slice(1).toUpperCase()} file content.`, 400);
        }
    } else if (ext === '.docx') {
        if (
            !startsWithZipSignature(buffer) ||
            !buffer.includes(CONTENT_TYPES_MARKER) ||
            !buffer.includes(DOCX_DIR_MARKER)
        ) {
            throw createHttpError('Invalid DOCX file content.', 400);
        }
    } else if (ext === '.pptx') {
        if (
            !startsWithZipSignature(buffer) ||
            !buffer.includes(CONTENT_TYPES_MARKER) ||
            !buffer.includes(PPTX_DIR_MARKER)
        ) {
            throw createHttpError('Invalid PPTX file content.', 400);
        }
    } else if (ext === '.zip') {
        if (!startsWithZipSignature(buffer)) {
            throw createHttpError('Invalid ZIP file content.', 400);
        }
    } else if (ext === '.txt') {
        if (!isValidPlainText(buffer)) {
            throw createHttpError('Invalid TXT file content. Only UTF-8 plain text is allowed.', 400);
        }
    }

    return {
        extension: ext,
        mimeType: canonicalMimeType,
        size: buffer.length
    };
};

const sanitizeTitle = (rawTitle, originalName) => {
    if (rawTitle !== undefined && rawTitle !== null) {
        if (typeof rawTitle !== 'string') {
            throw createHttpError('title must be a string.', 400);
        }
        const trimmed = rawTitle.replace(/[\r\n\0]/g, ' ').trim();
        if (trimmed.length === 0) {
            throw createHttpError('title cannot be empty.', 400);
        }
        if (trimmed.length > MAX_TITLE_LENGTH) {
            throw createHttpError(`title must not exceed ${MAX_TITLE_LENGTH} characters.`, 400);
        }
        return trimmed;
    }

    const baseName = path.basename(String(originalName || 'material'));
    const cleaned = baseName.replace(/[\r\n\0\\/"']/g, '').trim();
    return (cleaned || 'material').slice(0, MAX_TITLE_LENGTH);
};

const buildDownloadFilename = (title, fileUrl) => {
    const ext = path.extname(fileUrl || '').toLowerCase();
    const safeTitleBase = String(title || 'material')
        .replace(/[\r\n\0\\/:*?"<>|]/g, '_')
        .trim();

    const fullName =
        ext && !safeTitleBase.toLowerCase().endsWith(ext)
            ? `${safeTitleBase}${ext}`
            : safeTitleBase || `material${ext}`;

    const asciiFallback = fullName
        .replace(/[^\x20-\x7E]/g, '_')
        .replace(/["\\;]/g, '_')
        .slice(0, 180) || `material${ext}`;

    return {
        asciiFallback,
        utf8Encoded: encodeURIComponent(fullName)
    };
};

const formatMaterialResponse = (material) => ({
    material_id: material.material_id,
    lesson_id: material.lesson_id,
    title: material.title,
    file_url: material.file_url,
    file_type: material.file_type,
    file_size: material.file_size,
    uploaded_at: material.uploaded_at,
    download_url: `/api/materials/${material.material_id}/download`
});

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

const assertCanManageCourseMaterials = async ({ userId, roles }, courseId) => {
    if (roles.includes('ADMIN')) {
        return;
    }

    if (roles.includes('TEACHER')) {
        const isAssigned = await isActiveCourseInstructor(courseId, userId);
        if (isAssigned) {
            return;
        }
    }

    throw createHttpError(
        'Forbidden. Only authorized instructors or admins can manage course materials.',
        403
    );
};

const assertCanViewCourseMaterials = async ({ userId, roles }, context) => {
    if (roles.includes('ADMIN')) {
        return;
    }

    if (roles.includes('TEACHER')) {
        const isAssigned = await isActiveCourseInstructor(context.course_id, userId);
        if (isAssigned) {
            return;
        }
    }

    if (roles.includes('STUDENT')) {
        const isPublishedCourse = String(context.course_status).toUpperCase() === 'PUBLISHED';
        const isPublishedLesson = Boolean(context.is_published);

        if (isPublishedCourse && isPublishedLesson) {
            const enrolled = await canStudentAccessCourse(context.course_id, userId);
            if (enrolled) {
                return;
            }
        }
    }

    throw createHttpError(
        'Forbidden. You do not have permission to access this course material.',
        403
    );
};

const authorizeMaterialUpload = async (rawLessonId, rawUserId) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const lessonId = parsePositiveBigInt(
        rawLessonId,
        'Invalid lesson ID. Lesson ID must be a positive integer.',
        400
    );

    const lessonContext = await findLessonWithCourse(lessonId);
    if (!lessonContext) {
        throw createHttpError('Lesson not found.', 404);
    }

    await assertCanManageCourseMaterials(userCtx, lessonContext.course_id);

    return { lessonId, lessonContext };
};

const uploadMaterial = async (
    rawLessonId,
    rawUserId,
    file,
    rawTitle,
    storage = localStorageService
) => {
    const { lessonId } = await authorizeMaterialUpload(rawLessonId, rawUserId);
    const validatedFile = validateFileContent(file);
    const title = sanitizeTitle(rawTitle, file.originalname);

    const saved = await storage.saveFile({
        buffer: file.buffer,
        extension: validatedFile.extension
    });

    try {
        const materialId = await createMaterial({
            lessonId,
            title,
            fileUrl: saved.fileUrl,
            fileType: validatedFile.mimeType,
            fileSize: validatedFile.size
        });

        const created = await findMaterialById(materialId);
        return formatMaterialResponse(created);
    } catch (error) {
        // Prevent orphan files when DB insert fails
        try {
            await storage.deleteFile(saved.fileUrl);
        } catch (cleanupError) {
            console.error('Failed to clean up orphan file:', cleanupError.message);
        }
        throw error;
    }
};

const getLessonMaterials = async (rawLessonId, rawUserId) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const lessonId = parsePositiveBigInt(
        rawLessonId,
        'Invalid lesson ID. Lesson ID must be a positive integer.',
        400
    );

    const lessonContext = await findLessonWithCourse(lessonId);
    if (!lessonContext) {
        throw createHttpError('Lesson not found.', 404);
    }

    await assertCanViewCourseMaterials(userCtx, lessonContext);

    const materials = await findMaterialsByLessonId(lessonId);
    return materials.map(formatMaterialResponse);
};

const getMaterialById = async (rawMaterialId, rawUserId) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const materialId = parsePositiveBigInt(
        rawMaterialId,
        'Invalid material ID. Material ID must be a positive integer.',
        400
    );

    const materialContext = await findMaterialWithContextById(materialId);
    if (!materialContext) {
        throw createHttpError('Material not found.', 404);
    }

    await assertCanViewCourseMaterials(userCtx, materialContext);

    return formatMaterialResponse(materialContext);
};

const downloadMaterial = async (rawMaterialId, rawUserId, storage = localStorageService) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const materialId = parsePositiveBigInt(
        rawMaterialId,
        'Invalid material ID. Material ID must be a positive integer.',
        400
    );

    const materialContext = await findMaterialWithContextById(materialId);
    if (!materialContext) {
        throw createHttpError('Material not found.', 404);
    }

    await assertCanViewCourseMaterials(userCtx, materialContext);

    const storedFile = await storage.getFile(materialContext.file_url);
    const { asciiFallback, utf8Encoded } = buildDownloadFilename(
        materialContext.title,
        materialContext.file_url
    );

    return {
        mimeType: materialContext.file_type || 'application/octet-stream',
        size: storedFile.size,
        asciiFallback,
        utf8Encoded,
        createReadStream: storedFile.createReadStream
    };
};

const deleteMaterial = async (rawMaterialId, rawUserId, storage = localStorageService) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const materialId = parsePositiveBigInt(
        rawMaterialId,
        'Invalid material ID. Material ID must be a positive integer.',
        400
    );

    const materialContext = await findMaterialWithContextById(materialId);
    if (!materialContext) {
        throw createHttpError('Material not found.', 404);
    }

    await assertCanManageCourseMaterials(userCtx, materialContext.course_id);

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const deletedRows = await deleteMaterialById(materialId, connection);
        if (deletedRows === 0) {
            throw createHttpError('Material not found.', 404);
        }
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    let fileDeleted = false;
    try {
        fileDeleted = await storage.deleteFile(materialContext.file_url);
    } catch (storageError) {
        console.error(
            `Material ${materialId} deleted from DB, but failed to delete file ${materialContext.file_url}:`,
            storageError.message
        );
    }

    return {
        material_id: materialContext.material_id,
        file_deleted: fileDeleted
    };
};

const updateMaterialMetadata = async (rawMaterialId, rawUserId, payload = {}) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const materialId = parsePositiveBigInt(
        rawMaterialId,
        'Invalid material ID. Material ID must be a positive integer.',
        400
    );

    const materialContext = await findMaterialWithContextById(materialId);
    if (!materialContext) {
        throw createHttpError('Material not found.', 404);
    }

    await assertCanManageCourseMaterials(userCtx, materialContext.course_id);

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw createHttpError('Request body must be a valid JSON object.', 400);
    }

    const nextTitle = sanitizeTitle(payload.title, materialContext.title);

    await pool.execute(
        `UPDATE materials
         SET title = ?
         WHERE material_id = ?`,
        [nextTitle, materialId]
    );

    const updated = await findMaterialById(materialId);
    return formatMaterialResponse(updated);
};

module.exports = {
    CANONICAL_MIME_TYPES,
    validateFileContent,
    sanitizeTitle,
    formatMaterialResponse,
    authorizeMaterialUpload,
    uploadMaterial,
    getLessonMaterials,
    getMaterialById,
    updateMaterialMetadata,
    downloadMaterial,
    deleteMaterial
};
