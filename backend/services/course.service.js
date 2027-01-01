const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { pool } = require('../config/db');
const {
    COURSE_LEVELS,
    findCourseById,
    findCourseByIdForUpdate,
    findUserAuthContext,
    isActiveCourseInstructor,
    insertCourse,
    assignCourseInstructor,
    getCourseHierarchy,
    updateCourseById,
    upsertCourseLevel,
    upsertCourseCategory,
    createCourseAuditLog
} = require('../models/course.model');
const { upsertCourseAccessConfig } = require('../models/courseAccess.model');
const { hashAccessToken, canStudentAccessCourse } = require('./courseAccess.service');

const UPDATABLE_FIELDS = [
    'course_name',
    'description',
    'syllabus',
    'duration',
    'level',
    'category',
    'price',
    'status'
];

const UPDATABLE_FIELDS_SET = new Set(UPDATABLE_FIELDS);

const RESTRICTED_FIELDS_SET = new Set([
    'course_id',
    'teacher_id',
    'owner_id',
    'instructor_id',
    'created_at',
    'updated_at'
]);

const ALLOWED_STATUSES = new Set(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
const LEVEL_LOOKUP = new Map(COURSE_LEVELS.map((lvl) => [lvl.toLowerCase(), lvl]));
const MAX_BIGINT = 9223372036854775807n;
const MAX_TEXT_BYTES = 65535;
const MAX_COURSE_NAME_LENGTH = 255;
const MAX_DURATION_LENGTH = 100;
const MAX_PRICE = 99999999.99;

const createHttpError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const parsePositiveBigInt = (rawValue, errorMessage, statusCode) => {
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

const validatePrice = (value) => {
    if (value === null || typeof value === 'boolean' || typeof value === 'object') {
        throw createHttpError('Price must be a valid non-negative number.', 400);
    }

    let raw;

    if (typeof value === 'number') {
        if (!Number.isFinite(value) || value < 0) {
            throw createHttpError('Price must be a valid non-negative number.', 400);
        }
        raw = String(value);
    } else if (typeof value === 'string') {
        raw = value.trim();
    } else {
        throw createHttpError('Price must be a valid non-negative number.', 400);
    }

    if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
        throw createHttpError(
            'Price must be a non-negative number with at most 2 decimal places.',
            400
        );
    }

    const numericPrice = Number(raw);

    if (!Number.isFinite(numericPrice) || numericPrice < 0 || numericPrice > MAX_PRICE) {
        throw createHttpError(
            `Price must be between 0.00 and ${MAX_PRICE.toFixed(2)}.`,
            400
        );
    }

    return numericPrice.toFixed(2);
};

const validateNullableTextField = (fieldName, value, maxLength = null) => {
    if (value === null) {
        return null;
    }

    if (typeof value !== 'string') {
        throw createHttpError(`${fieldName} must be a string or null.`, 400);
    }

    const trimmed = value.trim();

    if (maxLength !== null && trimmed.length > maxLength) {
        throw createHttpError(`${fieldName} must not exceed ${maxLength} characters.`, 400);
    }

    if (Buffer.byteLength(trimmed, 'utf8') > MAX_TEXT_BYTES) {
        throw createHttpError(`${fieldName} exceeds maximum allowed length.`, 400);
    }

    return trimmed;
};

const validateAndBuildUpdatePayload = (body) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw createHttpError('Request body must be a valid JSON object.', 400);
    }

    const keys = Object.keys(body);

    const restrictedAttempted = keys.filter((key) => RESTRICTED_FIELDS_SET.has(key));
    if (restrictedAttempted.length > 0) {
        throw createHttpError(
            `Cannot modify restricted field(s): ${restrictedAttempted.join(', ')}.`,
            400
        );
    }

    const unsupportedFields = keys.filter((key) => !UPDATABLE_FIELDS_SET.has(key));
    if (unsupportedFields.length > 0) {
        throw createHttpError(
            `Unsupported field(s): ${unsupportedFields.join(', ')}. Allowed fields: ${UPDATABLE_FIELDS.join(', ')}.`,
            400
        );
    }

    const updateData = {};

    if (Object.prototype.hasOwnProperty.call(body, 'course_name')) {
        if (typeof body.course_name !== 'string') {
            throw createHttpError('course_name must be a non-empty string.', 400);
        }
        const trimmedName = body.course_name.trim();
        if (trimmedName.length === 0) {
            throw createHttpError('course_name cannot be empty.', 400);
        }
        if (trimmedName.length > MAX_COURSE_NAME_LENGTH) {
            throw createHttpError(
                `course_name must not exceed ${MAX_COURSE_NAME_LENGTH} characters.`,
                400
            );
        }
        updateData.course_name = trimmedName;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'description')) {
        updateData.description = validateNullableTextField('description', body.description);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'syllabus')) {
        updateData.syllabus = validateNullableTextField('syllabus', body.syllabus);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'duration')) {
        updateData.duration = validateNullableTextField(
            'duration',
            body.duration,
            MAX_DURATION_LENGTH
        );
    }

    if (Object.prototype.hasOwnProperty.call(body, 'level')) {
        if (typeof body.level !== 'string') {
            throw createHttpError(
                `level must be one of: ${COURSE_LEVELS.join(', ')}.`,
                400
            );
        }
        const canonicalLevel = LEVEL_LOOKUP.get(body.level.trim().toLowerCase());
        if (!canonicalLevel) {
            throw createHttpError(
                `Invalid level. Allowed values: ${COURSE_LEVELS.join(', ')}.`,
                400
            );
        }
        updateData.level = canonicalLevel;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'category')) {
        if (typeof body.category !== 'string' || body.category.trim().length === 0) {
            throw createHttpError('category must be a non-empty string.', 400);
        }
        const trimmedCat = body.category.trim();
        if (trimmedCat.length > 100) {
            throw createHttpError('category must not exceed 100 characters.', 400);
        }
        updateData.category = trimmedCat;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'price')) {
        updateData.price = validatePrice(body.price);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'status')) {
        if (typeof body.status !== 'string') {
            throw createHttpError('status must be a string.', 400);
        }
        const normalizedStatus = body.status.trim().toUpperCase();
        if (!ALLOWED_STATUSES.has(normalizedStatus)) {
            throw createHttpError(
                `Invalid status. Allowed values: ${[...ALLOWED_STATUSES].join(', ')}.`,
                400
            );
        }
        updateData.status = normalizedStatus;
    }

    if (Object.keys(updateData).length === 0) {
        throw createHttpError(
            `At least one updatable field is required: ${UPDATABLE_FIELDS.join(', ')}.`,
            400
        );
    }

    return updateData;
};

const valuesAreEqual = (field, oldVal, newVal) => {
    if (oldVal === newVal) {
        return true;
    }

    if (field === 'price' && oldVal !== null && newVal !== null) {
        return Number(oldVal).toFixed(2) === Number(newVal).toFixed(2);
    }

    return false;
};

const updateCourse = async (rawCourseId, payload, rawUserId, ipAddress = null) => {
    const userId = parsePositiveBigInt(rawUserId, 'Invalid token payload.', 401);

    if (rawCourseId === undefined || rawCourseId === null || String(rawCourseId).trim() === '') {
        throw createHttpError('Course ID is required.', 400);
    }

    const courseId = parsePositiveBigInt(
        rawCourseId,
        'Invalid course ID. Course ID must be a positive integer.',
        400
    );

    // 1. Verify authenticated user exists and is active (reusing existing users/roles tables)
    const userContext = await findUserAuthContext(userId);
    if (!userContext) {
        throw createHttpError('User account not found.', 401);
    }

    if (String(userContext.status).toUpperCase() !== 'ACTIVE') {
        throw createHttpError('Your account is not active.', 403);
    }

    // 2. Verify course exists before authorization check
    const existing = await findCourseById(courseId);
    if (!existing) {
        throw createHttpError('Course not found.', 404);
    }

    // 3. Verify user is ADMIN or an active assigned TEACHER for this course
    const isAdmin = userContext.roles.includes('ADMIN');
    const isTeacher = userContext.roles.includes('TEACHER');

    let isAuthorized = isAdmin;
    if (!isAuthorized && isTeacher) {
        isAuthorized = await isActiveCourseInstructor(courseId, userId);
    }

    if (!isAuthorized) {
        throw createHttpError(
            'Forbidden. You do not have permission to update this course.',
            403
        );
    }

    // 4. Validate editable fields strictly
    const updateData = validateAndBuildUpdatePayload(payload);

    // 5. Perform atomic update + audit log inside a transaction
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const lockedCourse = await findCourseByIdForUpdate(courseId, connection);
        if (!lockedCourse) {
            throw createHttpError('Course not found.', 404);
        }

        const oldValues = {};
        const newValues = {};

        for (const [field, nextValue] of Object.entries(updateData)) {
            if (!valuesAreEqual(field, lockedCourse[field], nextValue)) {
                oldValues[field] = lockedCourse[field];
                newValues[field] = nextValue;
            }
        }

        if (Object.keys(newValues).length > 0) {
            const { level: nextLevel, category: nextCategory, ...courseFieldUpdates } = newValues;

            if (Object.keys(courseFieldUpdates).length > 0) {
                await updateCourseById(courseId, courseFieldUpdates, connection);
            }

            if (nextLevel !== undefined) {
                await upsertCourseLevel(courseId, nextLevel, connection);
            }

            if (nextCategory !== undefined) {
                await upsertCourseCategory(courseId, nextCategory, connection);
            }

            await createCourseAuditLog(
                {
                    userId,
                    courseId,
                    oldValue: oldValues,
                    newValue: newValues,
                    ipAddress
                },
                connection
            );
        }

        const updatedCourse = await findCourseById(courseId, connection);

        await connection.commit();

        return updatedCourse;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

const DISALLOWED_CREATE_CONTENT_FIELDS = [
    'materials',
    'material_titles',
    'video',
    'thumbnail',
    'modules',
    'lessons'
];

const createCourse = async (payload = {}, rawUserId, ipAddress = null) => {
    const userId = parsePositiveBigInt(rawUserId, 'Invalid token payload.', 401);

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw createHttpError('Request body must be a valid JSON object.', 400);
    }

    const forbiddenContentFields = DISALLOWED_CREATE_CONTENT_FIELDS.filter((field) =>
        Object.prototype.hasOwnProperty.call(payload, field)
    );
    if (forbiddenContentFields.length > 0) {
        throw createHttpError(
            `Course creation accepts basic course information only. Remove ${forbiddenContentFields.join(', ')} and manage modules, lessons, and materials after creating the course.`,
            400
        );
    }

    const userContext = await findUserAuthContext(userId);
    if (!userContext) {
        throw createHttpError('User account not found.', 401);
    }

    if (String(userContext.status).toUpperCase() !== 'ACTIVE') {
        throw createHttpError('Your account is not active.', 403);
    }

    const isTeacher = userContext.roles.includes('TEACHER');
    if (!isTeacher) {
        throw createHttpError('Forbidden. Only teachers can create courses.', 403);
    }

    const rawName = payload.course_name;
    if (typeof rawName !== 'string' || rawName.trim().length === 0) {
        throw createHttpError('course_name is required.', 400);
    }
    const courseName = rawName.trim();
    if (courseName.length > MAX_COURSE_NAME_LENGTH) {
        throw createHttpError(`course_name must not exceed ${MAX_COURSE_NAME_LENGTH} characters.`, 400);
    }

    let canonicalLevel = null;
    if (payload.level !== undefined && payload.level !== null && String(payload.level).trim() !== '') {
        if (typeof payload.level !== 'string') {
            throw createHttpError(`Invalid level. Allowed values: ${COURSE_LEVELS.join(', ')}.`, 400);
        }
        canonicalLevel = LEVEL_LOOKUP.get(payload.level.trim().toLowerCase());
        if (!canonicalLevel) {
            throw createHttpError(`Invalid level. Allowed values: ${COURSE_LEVELS.join(', ')}.`, 400);
        }
    }

    let category = null;
    if (payload.category !== undefined && payload.category !== null && String(payload.category).trim() !== '') {
        if (typeof payload.category !== 'string') {
            throw createHttpError('category must be a string.', 400);
        }
        category = payload.category.trim();
        if (category.length > 100) {
            throw createHttpError('category must not exceed 100 characters.', 400);
        }
    }

    const description =
        payload.description !== undefined && payload.description !== null && String(payload.description).trim() !== ''
            ? validateNullableTextField('description', String(payload.description))
            : null;
    const syllabus =
        payload.syllabus !== undefined && payload.syllabus !== null && String(payload.syllabus).trim() !== ''
            ? validateNullableTextField('syllabus', String(payload.syllabus))
            : null;
    const duration =
        payload.duration !== undefined && payload.duration !== null && String(payload.duration).trim() !== ''
            ? validateNullableTextField('duration', String(payload.duration), MAX_DURATION_LENGTH)
            : null;
    const price =
        payload.price !== undefined && payload.price !== null && payload.price !== ''
            ? validatePrice(payload.price)
            : '0.00';

    const rawStatus = payload.status ? String(payload.status).trim().toUpperCase() : 'DRAFT';
    if (!ALLOWED_STATUSES.has(rawStatus)) {
        throw createHttpError(`Invalid status. Allowed values: ${[...ALLOWED_STATUSES].join(', ')}.`, 400);
    }

    const instructorId = Number(userId);

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const courseId = await insertCourse(
            {
                course_name: courseName,
                description,
                syllabus,
                duration,
                price,
                status: rawStatus
            },
            connection
        );

        if (canonicalLevel) {
            await upsertCourseLevel(courseId, canonicalLevel, connection);
        }
        if (category) {
            await upsertCourseCategory(courseId, category, connection);
        }
        await assignCourseInstructor(courseId, instructorId, connection);

        const rawAccessToken = payload.accessToken ?? payload.access_token ?? '';
        const trimmedToken = typeof rawAccessToken === 'string' ? rawAccessToken.trim() : '';
        if (trimmedToken.length > 0) {
            if (trimmedToken.length < 3 || trimmedToken.length > 100) {
                throw createHttpError('Access token must be between 3 and 100 characters.', 400);
            }
            await upsertCourseAccessConfig(
                courseId,
                'TOKEN_REQUIRED',
                hashAccessToken(trimmedToken),
                connection
            );
        } else {
            await upsertCourseAccessConfig(courseId, 'OPEN', null, connection);
        }

        await createCourseAuditLog(
            {
                userId,
                courseId,
                action: 'COURSE_CREATED',
                oldValue: null,
                newValue: {
                    course_name: courseName,
                    level: canonicalLevel,
                    category,
                    status: rawStatus,
                    instructor_id: instructorId
                },
                ipAddress
            },
            connection
        );

        const created = await findCourseById(courseId, connection);
        await connection.commit();

        return created;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

const getCourseDetailsForUser = async (rawCourseId, rawUserId) => {
    const userId = parsePositiveBigInt(rawUserId, 'Invalid token payload.', 401);
    const courseId = parsePositiveBigInt(
        rawCourseId,
        'Invalid course ID. Course ID must be a positive integer.',
        400
    );

    const userContext = await findUserAuthContext(userId);
    if (!userContext) {
        throw createHttpError('User account not found.', 401);
    }
    if (String(userContext.status).toUpperCase() !== 'ACTIVE') {
        throw createHttpError('Your account is not active.', 403);
    }

    const existing = await findCourseById(courseId);
    if (!existing) {
        throw createHttpError('Course not found.', 404);
    }

    const isAdmin = userContext.roles.includes('ADMIN');
    const isTeacher = userContext.roles.includes('TEACHER');
    const isStudent = userContext.roles.includes('STUDENT');

    let canSeeUnpublished = false;
    let isAuthorized = false;

    if (isAdmin) {
        isAuthorized = true;
        canSeeUnpublished = true;
    } else if (isTeacher && (await isActiveCourseInstructor(courseId, userId))) {
        isAuthorized = true;
        canSeeUnpublished = true;
    } else if (isStudent && String(existing.status).toUpperCase() === 'PUBLISHED') {
        isAuthorized = await canStudentAccessCourse(courseId, userId, { recordAccess: true });
        canSeeUnpublished = false;
    }

    if (!isAuthorized) {
        throw createHttpError('Forbidden. You do not have permission to view this course.', 403);
    }

    return getCourseHierarchy(courseId, { includeUnpublished: canSeeUnpublished });
};

const deleteCourse = async (rawCourseId, rawUserId, ipAddress = null) => {
    const userId = parsePositiveBigInt(rawUserId, 'Invalid authenticated user ID.', 401);
    const courseId = parsePositiveBigInt(
        rawCourseId,
        'Invalid course ID. Course ID must be a positive integer.',
        400
    );

    const userContext = await findUserAuthContext(userId);
    if (!userContext) {
        throw createHttpError('User account not found.', 401);
    }

    if (String(userContext.status).toUpperCase() !== 'ACTIVE') {
        throw createHttpError('Your account is not active.', 403);
    }

    const existingCourse = await findCourseById(courseId);
    if (!existingCourse) {
        throw createHttpError('Course not found.', 404);
    }

    const isAdmin = userContext.roles.includes('ADMIN');
    const isTeacher = userContext.roles.includes('TEACHER');

    let isAuthorized = isAdmin;
    if (!isAuthorized && isTeacher) {
        isAuthorized = await isActiveCourseInstructor(courseId, userId);
    }

    if (!isAuthorized) {
        throw createHttpError(
            'Forbidden. Only an assigned teacher or admin can delete this course.',
            403
        );
    }

    const { deleteCourseById } = require('../models/course.model');
    const { findMediaForModule } = require('../models/courseContent.model');
    const {
        countLessonsUsingVideoAsset,
        deleteVideoAssetById
    } = require('../models/video.model');
    const { cleanupOrphanedMediaFiles } = require('./courseContent.service');

    let mediaToCleanup = { materials: [], videos: [] };
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const lockedCourse = await findCourseByIdForUpdate(courseId, connection);
        if (!lockedCourse) {
            throw createHttpError('Course not found.', 404);
        }

        const [moduleRows] = await connection.execute(
            'SELECT module_id FROM modules WHERE course_id = ?',
            [courseId]
        );

        const allMaterials = [];
        const uniqueVideosMap = new Map();
        for (const mod of moduleRows) {
            const media = await findMediaForModule(mod.module_id, connection);
            allMaterials.push(...media.materials);
            for (const vid of media.videos) {
                if (vid?.video_asset_id && !uniqueVideosMap.has(vid.video_asset_id)) {
                    uniqueVideosMap.set(vid.video_asset_id, vid);
                }
            }
        }

        // Remove enrollments first because enrollments.course_id FK is ON DELETE RESTRICT
        await connection.execute('DELETE FROM enrollments WHERE course_id = ?', [courseId]);

        const affected = await deleteCourseById(courseId, connection);
        if (affected === 0) {
            throw createHttpError('Course not found.', 404);
        }

        const unreferencedVideos = [];
        for (const vid of uniqueVideosMap.values()) {
            const refs = await countLessonsUsingVideoAsset(vid.video_asset_id, connection);
            if (refs === 0) {
                await deleteVideoAssetById(vid.video_asset_id, connection);
                unreferencedVideos.push(vid);
            }
        }

        await createCourseAuditLog(
            {
                userId,
                courseId,
                action: 'COURSE_DELETED',
                oldValue: lockedCourse,
                newValue: null,
                ipAddress
            },
            connection
        );

        await connection.commit();
        mediaToCleanup = { materials: allMaterials, videos: unreferencedVideos };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    await cleanupOrphanedMediaFiles(mediaToCleanup);

    return { course_id: courseId, deleted: true };
};

module.exports = {
    UPDATABLE_FIELDS,
    ALLOWED_STATUSES,
    COURSE_LEVELS,
    validateAndBuildUpdatePayload,
    createCourse,
    getCourseDetailsForUser,
    updateCourse,
    deleteCourse
};
