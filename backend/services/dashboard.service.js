const bcrypt = require('bcrypt');
const { z } = require('zod');

const { pool } = require('../config/db');
const {
    COURSE_LEVELS,
    findUserAuthContext,
    findCourseByIdForUpdate,
    updateCourseById
} = require('../models/course.model');
const {
    getUserProfileWithDetails,
    getTeacherCourseStats,
    getTeacherCourses,
    getAdminDashboardStats,
    listCoursesForAdmin,
    listUsersByRoleForAdmin,
    ensureRoleExists,
    findUserByEmailSimple,
    findUserForUpdateWithRoles,
    insertVerifiedUserAccount,
    assignUserRole,
    replaceUserRole,
    upsertTeacherProfile,
    updateUserAccessStatus,
    createAuditLog
} = require('../models/dashboard.model');
const { normalizeRoles } = require('../middlewares/role.middleware');

const MAX_INT = 2147483647;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const USER_STATUS_VALUES = ['active', 'inactive', 'suspended'];
const COURSE_STATUS_VALUES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
const ASSIGNABLE_ROLE_VALUES = ['STUDENT', 'TEACHER', 'ADMIN'];
const COURSE_LEVEL_LOOKUP = new Map(COURSE_LEVELS.map((lvl) => [lvl.toLowerCase(), lvl]));

const createHttpError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const parsePositiveIntId = (rawValue, errorMessage, statusCode = 400) => {
    if (rawValue === undefined || rawValue === null) {
        throw createHttpError(errorMessage, statusCode);
    }

    if (typeof rawValue === 'number') {
        if (!Number.isSafeInteger(rawValue) || rawValue < 1 || rawValue > MAX_INT) {
            throw createHttpError(errorMessage, statusCode);
        }
        return rawValue;
    }

    const trimmed = String(rawValue).trim();
    if (!/^\d+$/.test(trimmed)) {
        throw createHttpError(errorMessage, statusCode);
    }

    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_INT) {
        throw createHttpError(errorMessage, statusCode);
    }

    return parsed;
};

const safeProfilePictureSchema = z
    .string()
    .trim()
    .max(500, 'profile_picture must not exceed 500 characters.')
    .refine(
        (val) =>
            val.length === 0 ||
            val.startsWith('https://') ||
            val.startsWith('http://') ||
            val.startsWith('/'),
        'profile_picture must be a valid http(s) URL or relative path.'
    )
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional();

const passwordSchema = z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .refine(
        (val) => Buffer.byteLength(val, 'utf8') <= 72,
        'Password must not exceed 72 bytes.'
    );

const baseUserCreateShape = {
    name: z
        .string()
        .trim()
        .min(1, 'Name is required.')
        .max(100, 'Name must not exceed 100 characters.'),
    email: z
        .string()
        .trim()
        .max(255, 'Email must not exceed 255 characters.')
        .email('Invalid email address.')
        .transform((val) => val.toLowerCase()),
    password: passwordSchema,
    phone: z
        .string()
        .trim()
        .max(20, 'Phone number must not exceed 20 characters.')
        .transform((val) => (val.length === 0 ? null : val))
        .nullable()
        .optional(),
    profile_picture: safeProfilePictureSchema,
    status: z.enum(USER_STATUS_VALUES).optional()
};

const createTeacherSchema = z
    .object({
        ...baseUserCreateShape,
        qualification: z
            .string()
            .trim()
            .max(255, 'Qualification must not exceed 255 characters.')
            .transform((val) => (val.length === 0 ? null : val))
            .nullable()
            .optional(),
        biography: z
            .string()
            .trim()
            .max(10000, 'Biography must not exceed 10000 characters.')
            .transform((val) => (val.length === 0 ? null : val))
            .nullable()
            .optional()
    })
    .strict();

const createAdminSchema = z.object(baseUserCreateShape).strict();

const updateAccessSchema = z
    .object({
        status: z.enum(USER_STATUS_VALUES)
    })
    .strict();

const updateRoleSchema = z
    .object({
        role: z
            .string()
            .trim()
            .transform((val) => val.toUpperCase())
            .refine(
                (val) => ASSIGNABLE_ROLE_VALUES.includes(val),
                `Invalid role. Allowed values: ${ASSIGNABLE_ROLE_VALUES.join(', ')}.`
            ),
        qualification: z
            .string()
            .trim()
            .max(255, 'Qualification must not exceed 255 characters.')
            .transform((val) => (val.length === 0 ? null : val))
            .nullable()
            .optional(),
        biography: z
            .string()
            .trim()
            .max(10000, 'Biography must not exceed 10000 characters.')
            .transform((val) => (val.length === 0 ? null : val))
            .nullable()
            .optional()
    })
    .strict();

const updateCourseStatusSchema = z
    .object({
        status: z
            .string()
            .trim()
            .transform((val) => val.toUpperCase())
            .refine(
                (val) => COURSE_STATUS_VALUES.includes(val),
                `Invalid status. Allowed values: ${COURSE_STATUS_VALUES.join(', ')}.`
            )
    })
    .strict();

const parseWithSchema = (schema, payload) => {
    const result = schema.safeParse(payload);
    if (!result.success) {
        const firstIssue = result.error.issues[0];
        throw createHttpError(firstIssue?.message || 'Invalid request payload.', 400);
    }
    return result.data;
};

const parsePagination = (query = {}) => {
    let page = DEFAULT_PAGE;
    let limit = DEFAULT_LIMIT;

    if (query.page !== undefined && query.page !== '') {
        const rawPage = String(query.page).trim();
        if (!/^\d+$/.test(rawPage)) {
            throw createHttpError('page must be a positive integer.', 400);
        }
        page = Number(rawPage);
        if (!Number.isSafeInteger(page) || page < 1 || page > MAX_INT) {
            throw createHttpError('page must be a positive integer.', 400);
        }
    }

    if (query.limit !== undefined && query.limit !== '') {
        const rawLimit = String(query.limit).trim();
        if (!/^\d+$/.test(rawLimit)) {
            throw createHttpError(`limit must be an integer between 1 and ${MAX_LIMIT}.`, 400);
        }
        limit = Number(rawLimit);
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
            throw createHttpError(`limit must be an integer between 1 and ${MAX_LIMIT}.`, 400);
        }
    }

    const search =
        typeof query.search === 'string' && query.search.trim().length > 0
            ? query.search.trim().slice(0, 100)
            : null;

    return {
        page,
        limit,
        offset: (page - 1) * limit,
        search
    };
};

const parseCourseStatusFilter = (rawStatus) => {
    if (rawStatus === undefined || rawStatus === null || String(rawStatus).trim() === '') {
        return null;
    }

    const normalized = String(rawStatus).trim().toUpperCase();
    if (!COURSE_STATUS_VALUES.includes(normalized)) {
        throw createHttpError(
            `Invalid course status filter. Allowed values: ${COURSE_STATUS_VALUES.join(', ')}.`,
            400
        );
    }
    return normalized;
};

const parseCourseLevelFilter = (rawLevel) => {
    if (rawLevel === undefined || rawLevel === null || String(rawLevel).trim() === '') {
        return null;
    }

    const canonical = COURSE_LEVEL_LOOKUP.get(String(rawLevel).trim().toLowerCase());
    if (!canonical) {
        throw createHttpError(
            `Invalid course level filter. Allowed values: ${COURSE_LEVELS.join(', ')}.`,
            400
        );
    }
    return canonical;
};

const parseUserStatusFilter = (rawStatus) => {
    if (rawStatus === undefined || rawStatus === null || String(rawStatus).trim() === '') {
        return null;
    }

    const normalized = String(rawStatus).trim().toLowerCase();
    if (!USER_STATUS_VALUES.includes(normalized)) {
        throw createHttpError(
            `Invalid user status filter. Allowed values: ${USER_STATUS_VALUES.join(', ')}.`,
            400
        );
    }
    return normalized;
};

const buildPaginatedResponse = (items, total, page, limit) => ({
    items,
    pagination: {
        total,
        page,
        limit,
        total_pages: total === 0 ? 0 : Math.ceil(total / limit)
    }
});

const resolvePrimaryRole = (roles) => {
    const normalized = normalizeRoles(roles);

    if (normalized.includes('ADMIN')) return 'ADMIN';
    if (normalized.includes('TEACHER')) return 'TEACHER';
    if (normalized.includes('STUDENT')) return 'STUDENT';

    return null;
};

const formatProfile = (row, primaryRole) => {
    const baseProfile = {
        user_id: row.user_id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        profile_picture: row.profile_picture,
        status: row.status,
        email_verified_at: row.email_verified_at,
        phone_verified_at: row.phone_verified_at,
        created_at: row.created_at,
        updated_at: row.updated_at
    };

    if (primaryRole === 'TEACHER') {
        return {
            ...baseProfile,
            qualification: row.qualification ?? null,
            biography: row.biography ?? null
        };
    }

    return baseProfile;
};

/**
 * Single unified entry point for GET /api/dashboard.
 * Resolves the authenticated user's role(s) on the server and returns
 * the Student profile, Teacher dashboard, or Admin dashboard accordingly.
 */
const getUnifiedDashboard = async (rawUserId, query = {}) => {
    const userId = parsePositiveIntId(rawUserId, 'Invalid authentication token.', 401);

    const authContext = await findUserAuthContext(userId);
    if (!authContext) {
        throw createHttpError('User account not found.', 401);
    }

    if (String(authContext.status).toLowerCase() !== 'active') {
        throw createHttpError('Your account is not active.', 403);
    }

    const roles = normalizeRoles(authContext.roles);
    const primaryRole = resolvePrimaryRole(roles);

    if (!primaryRole) {
        throw createHttpError(
            'No role assigned to this account. Please contact an administrator.',
            403
        );
    }

    const profileRow = await getUserProfileWithDetails(userId);
    if (!profileRow) {
        throw createHttpError('User account not found.', 404);
    }

    const profile = formatProfile(profileRow, primaryRole);

    if (primaryRole === 'STUDENT') {
        return {
            role: 'STUDENT',
            roles,
            profile
        };
    }

    if (primaryRole === 'TEACHER') {
        const { page, limit, offset, search } = parsePagination(query);
        const courseStatus = parseCourseStatusFilter(query.status);
        const courseLevel = parseCourseLevelFilter(query.level);
        const sort = typeof query.sort === 'string' ? query.sort.trim().toLowerCase() : 'newest';

        const [stats, coursesResult] = await Promise.all([
            getTeacherCourseStats(userId),
            getTeacherCourses(userId, { status: courseStatus, level: courseLevel, search, sort, limit, offset })
        ]);

        return {
            role: 'TEACHER',
            roles,
            profile,
            stats,
            courses: buildPaginatedResponse(coursesResult.items, coursesResult.total, page, limit)
        };
    }

    // ADMIN dashboard
    const { page, limit, offset, search } = parsePagination(query);

    const [stats, coursesResult, studentsResult, teachersResult] = await Promise.all([
        getAdminDashboardStats(),
        listCoursesForAdmin({ search, limit, offset }),
        listUsersByRoleForAdmin('STUDENT', { search, limit, offset }),
        listUsersByRoleForAdmin('TEACHER', { search, limit, offset })
    ]);

    return {
        role: 'ADMIN',
        roles,
        profile,
        stats,
        courses: buildPaginatedResponse(coursesResult.items, coursesResult.total, page, limit),
        students: buildPaginatedResponse(studentsResult.items, studentsResult.total, page, limit),
        teachers: buildPaginatedResponse(teachersResult.items, teachersResult.total, page, limit)
    };
};

const listAdminCourses = async (query = {}) => {
    const { page, limit, offset, search } = parsePagination(query);
    const status = parseCourseStatusFilter(query.status);
    const level = parseCourseLevelFilter(query.level);
    const sort = typeof query.sort === 'string' ? query.sort.trim().toLowerCase() : 'newest';

    const result = await listCoursesForAdmin({ status, level, search, sort, limit, offset });
    return buildPaginatedResponse(result.items, result.total, page, limit);
};

const listAdminStudents = async (query = {}) => {
    const { page, limit, offset, search } = parsePagination(query);
    const status = parseUserStatusFilter(query.status);

    const result = await listUsersByRoleForAdmin('STUDENT', { status, search, limit, offset });
    return buildPaginatedResponse(result.items, result.total, page, limit);
};

const listAdminTeachers = async (query = {}) => {
    const { page, limit, offset, search } = parsePagination(query);
    const status = parseUserStatusFilter(query.status);

    const result = await listUsersByRoleForAdmin('TEACHER', { status, search, limit, offset });
    return buildPaginatedResponse(result.items, result.total, page, limit);
};

const provisionUserWithRole = async (
    roleName,
    validatedData,
    adminUserId,
    ipAddress = null
) => {
    const normalizedRole = roleName.toUpperCase();
    const isTeacher = normalizedRole === 'TEACHER';

    const existing = await findUserByEmailSimple(validatedData.email);
    if (existing) {
        throw createHttpError('Email already registered.', 409);
    }

    const passwordHash = await bcrypt.hash(validatedData.password, 12);
    const initialStatus = validatedData.status ?? 'active';

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const roleId = await ensureRoleExists(normalizedRole, connection);

        let newUserId;
        try {
            newUserId = await insertVerifiedUserAccount(
                {
                    name: validatedData.name,
                    email: validatedData.email,
                    password_hash: passwordHash,
                    phone: validatedData.phone ?? null,
                    profile_picture: validatedData.profile_picture ?? null,
                    status: initialStatus
                },
                connection
            );
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                throw createHttpError('Email already registered.', 409);
            }
            throw error;
        }

        await assignUserRole(newUserId, roleId, connection);

        if (isTeacher) {
            await upsertTeacherProfile(
                newUserId,
                {
                    qualification: validatedData.qualification ?? null,
                    biography: validatedData.biography ?? null
                },
                connection
            );
        }

        await createAuditLog(
            {
                userId: adminUserId,
                action: isTeacher ? 'TEACHER_CREATED' : 'ADMIN_CREATED',
                entityType: 'USER',
                entityId: newUserId,
                oldValue: null,
                newValue: {
                    email: validatedData.email,
                    name: validatedData.name,
                    role: normalizedRole,
                    status: initialStatus
                },
                ipAddress
            },
            connection
        );

        const createdProfileRow = await getUserProfileWithDetails(newUserId, connection);
        await connection.commit();

        return {
            ...formatProfile(createdProfileRow, normalizedRole),
            roles: [normalizedRole]
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

const createTeacherByAdmin = async (payload, rawAdminUserId, ipAddress = null) => {
    const adminUserId = parsePositiveIntId(rawAdminUserId, 'Invalid authentication token.', 401);
    const validatedData = parseWithSchema(createTeacherSchema, payload);

    return provisionUserWithRole('TEACHER', validatedData, adminUserId, ipAddress);
};

const createAdminByAdmin = async (payload, rawAdminUserId, ipAddress = null) => {
    const adminUserId = parsePositiveIntId(rawAdminUserId, 'Invalid authentication token.', 401);
    const validatedData = parseWithSchema(createAdminSchema, payload);

    return provisionUserWithRole('ADMIN', validatedData, adminUserId, ipAddress);
};

const updateUserAccessByAdmin = async (
    rawTargetUserId,
    payload,
    rawAdminUserId,
    ipAddress = null
) => {
    const adminUserId = parsePositiveIntId(rawAdminUserId, 'Invalid authentication token.', 401);
    const targetUserId = parsePositiveIntId(
        rawTargetUserId,
        'Invalid user ID. User ID must be a positive integer.',
        400
    );

    if (targetUserId === adminUserId) {
        throw createHttpError('You cannot change your own account access status.', 400);
    }

    const { status: nextStatus } = parseWithSchema(updateAccessSchema, payload);

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const targetUser = await findUserForUpdateWithRoles(targetUserId, connection);
        if (!targetUser) {
            throw createHttpError('User account not found.', 404);
        }

        if (targetUser.roles.includes('ADMIN')) {
            throw createHttpError(
                'Forbidden. Cannot modify another admin account access via this endpoint.',
                403
            );
        }

        const isManageableRole =
            targetUser.roles.includes('TEACHER') || targetUser.roles.includes('STUDENT');
        if (!isManageableRole) {
            throw createHttpError(
                'Target user does not have a TEACHER or STUDENT role.',
                400
            );
        }

        const currentStatus = String(targetUser.status).toLowerCase();
        const shouldRevokeTokens = nextStatus !== 'active';

        if (currentStatus !== nextStatus) {
            await updateUserAccessStatus(targetUserId, nextStatus, shouldRevokeTokens, connection);

            await createAuditLog(
                {
                    userId: adminUserId,
                    action: 'USER_ACCESS_UPDATED',
                    entityType: 'USER',
                    entityId: targetUserId,
                    oldValue: { status: currentStatus },
                    newValue: {
                        status: nextStatus,
                        tokens_revoked: shouldRevokeTokens
                    },
                    ipAddress
                },
                connection
            );
        }

        await connection.commit();

        return {
            user_id: targetUser.user_id,
            name: targetUser.name,
            email: targetUser.email,
            roles: targetUser.roles,
            previous_status: currentStatus,
            status: nextStatus,
            tokens_revoked: currentStatus !== nextStatus && shouldRevokeTokens
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

const updateCourseStatusByAdmin = async (
    rawCourseId,
    payload,
    rawAdminUserId,
    ipAddress = null
) => {
    const adminUserId = parsePositiveIntId(rawAdminUserId, 'Invalid authentication token.', 401);
    const courseId = parsePositiveIntId(
        rawCourseId,
        'Invalid course ID. Course ID must be a positive integer.',
        400
    );
    const { status: nextStatus } = parseWithSchema(updateCourseStatusSchema, payload);

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const lockedCourse = await findCourseByIdForUpdate(courseId, connection);
        if (!lockedCourse) {
            throw createHttpError('Course not found.', 404);
        }

        const currentStatus = String(lockedCourse.status).toUpperCase();

        if (currentStatus !== nextStatus) {
            await updateCourseById(courseId, { status: nextStatus }, connection);

            await createAuditLog(
                {
                    userId: adminUserId,
                    action: 'COURSE_STATUS_UPDATED',
                    entityType: 'COURSE',
                    entityId: courseId,
                    oldValue: { status: currentStatus },
                    newValue: { status: nextStatus },
                    ipAddress
                },
                connection
            );
        }

        const updatedCourse = await findCourseByIdForUpdate(courseId, connection);
        await connection.commit();

        return updatedCourse;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

const updateUserRoleByAdmin = async (
    rawTargetUserId,
    payload,
    rawAdminUserId,
    ipAddress = null
) => {
    const adminUserId = parsePositiveIntId(rawAdminUserId, 'Invalid authentication token.', 401);
    const targetUserId = parsePositiveIntId(
        rawTargetUserId,
        'Invalid user ID. User ID must be a positive integer.',
        400
    );

    const validated = parseWithSchema(updateRoleSchema, payload);
    const nextRole = validated.role;

    if (targetUserId === adminUserId && nextRole !== 'ADMIN') {
        throw createHttpError('You cannot remove your own ADMIN role.', 400);
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const targetUser = await findUserForUpdateWithRoles(targetUserId, connection);
        if (!targetUser) {
            throw createHttpError('User account not found.', 404);
        }

        const roleId = await ensureRoleExists(nextRole, connection);
        await replaceUserRole(targetUserId, roleId, connection);

        if (nextRole === 'TEACHER') {
            await upsertTeacherProfile(
                targetUserId,
                {
                    qualification: validated.qualification ?? null,
                    biography: validated.biography ?? null
                },
                connection
            );
        }

        await createAuditLog(
            {
                userId: adminUserId,
                action: 'USER_ROLE_UPDATED',
                entityType: 'USER',
                entityId: targetUserId,
                oldValue: { roles: targetUser.roles },
                newValue: { role: nextRole, tokens_revoked: true },
                ipAddress
            },
            connection
        );

        await connection.commit();

        return {
            user_id: targetUser.user_id,
            name: targetUser.name,
            email: targetUser.email,
            previous_roles: targetUser.roles,
            roles: [nextRole],
            tokens_revoked: true
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

const deleteTeacherByAdmin = async (rawTeacherId, rawAdminId) => {
    const teacherId = parsePositiveIntId(rawTeacherId, 'Invalid teacher ID.');
    const adminId = parsePositiveIntId(rawAdminId, 'Invalid admin ID.');

    if (teacherId === adminId) {
        const err = new Error('You cannot delete your own account.');
        err.statusCode = 400;
        throw err;
    }

    const { pool } = require('../config/db');
    const [rows] = await pool.query(
        `SELECT u.user_id, u.name, r.role_name
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.user_id
         LEFT JOIN roles r ON r.role_id = ur.role_id
         WHERE u.user_id = ?`,
        [teacherId]
    );

    if (!rows.length) {
        const err = new Error('Teacher not found.');
        err.statusCode = 404;
        throw err;
    }

    const isTeacher = rows.some((r) => String(r.role_name).toUpperCase() === 'TEACHER');
    if (!isTeacher) {
        const err = new Error('Target user is not a teacher.');
        err.statusCode = 400;
        throw err;
    }

    await pool.query('DELETE FROM users WHERE user_id = ?', [teacherId]);
    return { user_id: teacherId, deleted: true };
};

module.exports = {
    MAX_INT,
    USER_STATUS_VALUES,
    COURSE_STATUS_VALUES,
    COURSE_LEVELS,
    ASSIGNABLE_ROLE_VALUES,
    parsePositiveIntId,
    parsePagination,
    resolvePrimaryRole,
    getUnifiedDashboard,
    listAdminCourses,
    listAdminStudents,
    listAdminTeachers,
    createTeacherByAdmin,
    createAdminByAdmin,
    deleteTeacherByAdmin,
    updateUserAccessByAdmin,
    updateUserRoleByAdmin,
    updateCourseStatusByAdmin
};
