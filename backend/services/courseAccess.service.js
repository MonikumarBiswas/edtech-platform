const crypto = require('crypto');
const {
    findCourseById,
    findUserAuthContext,
    isActiveCourseInstructor
} = require('../models/course.model');
const { isStudentEnrolled } = require('../models/material.model');
const {
    findCourseAccessConfig,
    upsertCourseAccessConfig,
    hasStudentCourseAccessRecord,
    upsertStudentCourseAccess,
    findStudentAccessedCourses
} = require('../models/courseAccess.model');

const createHttpError = (message, statusCode) => {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
};

const parsePositiveBigInt = (raw, message, statusCode = 400) => {
    const str = String(raw ?? '').trim();
    if (!/^\d+$/.test(str)) throw createHttpError(message, statusCode);
    const num = Number(str);
    if (!Number.isSafeInteger(num) || num <= 0) throw createHttpError(message, statusCode);
    return num;
};

const hashAccessToken = (rawToken) => {
    return crypto.createHash('sha256').update(String(rawToken).trim()).digest('hex');
};

const verifyAccessTokenHash = (rawToken, storedHash) => {
    if (!rawToken || !storedHash) return false;
    const candidate = hashAccessToken(rawToken);
    const bufA = Buffer.from(candidate, 'utf8');
    const bufB = Buffer.from(storedHash, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
};

const verifyTeacherOrAdminCourseOwnership = async (rawCourseId, rawUserId) => {
    const courseId = parsePositiveBigInt(rawCourseId, 'Invalid course ID.', 400);
    const userId = parsePositiveBigInt(rawUserId, 'Invalid authenticated user ID.', 401);

    const userContext = await findUserAuthContext(userId);
    if (!userContext) throw createHttpError('Authenticated user not found.', 401);
    if (String(userContext.status).toUpperCase() !== 'ACTIVE') {
        throw createHttpError('Your account is not active.', 403);
    }

    const course = await findCourseById(courseId);
    if (!course) throw createHttpError('Course not found.', 404);

    const isAdmin = userContext.roles.includes('ADMIN');
    const isTeacher = userContext.roles.includes('TEACHER');
    if (!isAdmin && !(isTeacher && (await isActiveCourseInstructor(courseId, userId)))) {
        throw createHttpError('Forbidden. Only the course owner or an admin can manage course access.', 403);
    }

    return { courseId, userId, course };
};

const getTeacherCourseAccessConfig = async (rawCourseId, rawUserId) => {
    const { courseId } = await verifyTeacherOrAdminCourseOwnership(rawCourseId, rawUserId);
    const config = await findCourseAccessConfig(courseId);
    return {
        course_id: courseId,
        access_type: config?.access_type || 'OPEN',
        has_token: Boolean(config?.access_type === 'TOKEN_REQUIRED' && config?.token_hash),
        updated_at: config?.updated_at || null
    };
};

const updateTeacherCourseAccessConfig = async (rawCourseId, rawUserId, rawAccessToken) => {
    const { courseId } = await verifyTeacherOrAdminCourseOwnership(rawCourseId, rawUserId);
    const trimmed = typeof rawAccessToken === 'string' ? rawAccessToken.trim() : '';

    if (trimmed.length > 0) {
        if (trimmed.length < 3 || trimmed.length > 100) {
            throw createHttpError('Access token must be between 3 and 100 characters.', 400);
        }
        const tokenHash = hashAccessToken(trimmed);
        const updated = await upsertCourseAccessConfig(courseId, 'TOKEN_REQUIRED', tokenHash);
        return {
            course_id: courseId,
            access_type: updated.access_type,
            has_token: true,
            updated_at: updated.updated_at
        };
    }

    const updated = await upsertCourseAccessConfig(courseId, 'OPEN', null);
    return {
        course_id: courseId,
        access_type: updated.access_type,
        has_token: false,
        updated_at: updated.updated_at
    };
};

const getStudentCourseAccessStatus = async (rawCourseId, rawUserId) => {
    const courseId = parsePositiveBigInt(rawCourseId, 'Invalid course ID.', 400);
    const userId = parsePositiveBigInt(rawUserId, 'Invalid authenticated user ID.', 401);

    const course = await findCourseById(courseId);
    if (!course) throw createHttpError('Course not found.', 404);

    const config = await findCourseAccessConfig(courseId);
    const accessType = config?.access_type || 'OPEN';

    let hasAccess = false;
    if (accessType === 'OPEN') {
        hasAccess = true;
    } else {
        hasAccess =
            (await hasStudentCourseAccessRecord(courseId, userId)) ||
            (await isStudentEnrolled(courseId, userId));
    }

    return {
        course_id: courseId,
        access_type: accessType,
        has_access: hasAccess
    };
};

const verifyAndGrantStudentCourseAccess = async (rawCourseId, rawUserId, rawAccessToken) => {
    const courseId = parsePositiveBigInt(rawCourseId, 'Invalid course ID.', 400);
    const userId = parsePositiveBigInt(rawUserId, 'Invalid authenticated user ID.', 401);

    const course = await findCourseById(courseId);
    if (!course) throw createHttpError('Course not found.', 404);
    if (String(course.status).toUpperCase() !== 'PUBLISHED') {
        throw createHttpError('This course is not currently published.', 403);
    }

    const config = await findCourseAccessConfig(courseId);
    const accessType = config?.access_type || 'OPEN';

    if (accessType === 'OPEN') {
        await upsertStudentCourseAccess(courseId, userId);
        return {
            course_id: courseId,
            access_type: 'OPEN',
            has_access: true
        };
    }

    const alreadyGranted =
        (await hasStudentCourseAccessRecord(courseId, userId)) ||
        (await isStudentEnrolled(courseId, userId));

    if (alreadyGranted) {
        await upsertStudentCourseAccess(courseId, userId);
        return {
            course_id: courseId,
            access_type: 'TOKEN_REQUIRED',
            has_access: true
        };
    }

    const trimmed = typeof rawAccessToken === 'string' ? rawAccessToken.trim() : '';
    if (!trimmed) {
        throw createHttpError('An access token is required to access this course.', 403);
    }

    if (!verifyAccessTokenHash(trimmed, config.token_hash)) {
        throw createHttpError('Invalid course access token. Please check with your instructor.', 403);
    }

    await upsertStudentCourseAccess(courseId, userId);
    return {
        course_id: courseId,
        access_type: 'TOKEN_REQUIRED',
        has_access: true
    };
};

const getStudentAccessedCourses = async (rawUserId) => {
    const userId = parsePositiveBigInt(rawUserId, 'Invalid authenticated user ID.', 401);
    return findStudentAccessedCourses(userId);
};

const canStudentAccessCourse = async (courseId, userId, { recordAccess = false } = {}) => {
    const config = await findCourseAccessConfig(courseId);
    const accessType = config?.access_type || 'OPEN';

    if (accessType === 'OPEN') {
        if (recordAccess) {
            await upsertStudentCourseAccess(courseId, userId).catch(() => {});
        }
        return true;
    }

    const granted =
        (await hasStudentCourseAccessRecord(courseId, userId)) ||
        (await isStudentEnrolled(courseId, userId));

    if (granted && recordAccess) {
        await upsertStudentCourseAccess(courseId, userId).catch(() => {});
    }
    return granted;
};

module.exports = {
    hashAccessToken,
    getTeacherCourseAccessConfig,
    updateTeacherCourseAccessConfig,
    getStudentCourseAccessStatus,
    verifyAndGrantStudentCourseAccess,
    getStudentAccessedCourses,
    canStudentAccessCourse
};
