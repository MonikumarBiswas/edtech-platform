const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { pool } = require('../config/db');

const COURSE_LEVELS = [
    'HSC',
    'Honours 1st Year',
    'Honours 2nd Year',
    'Honours 3rd Year',
    'Honours 4th Year'
];

const COURSE_COLUMNS =
    'c.course_id, c.course_name, c.description, c.syllabus, c.duration, cl.level, cc.category, c.price, c.status, c.created_at, c.updated_at';

const ALLOWED_UPDATE_COLUMNS = new Set([
    'course_name',
    'description',
    'syllabus',
    'duration',
    'price',
    'status'
]);

const findCourseById = async (courseId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT ${COURSE_COLUMNS}
         FROM courses c
         LEFT JOIN course_levels cl ON cl.course_id = c.course_id
         LEFT JOIN course_categories cc ON cc.course_id = c.course_id
         WHERE c.course_id = ?
         LIMIT 1`,
        [courseId]
    );

    return rows[0] ?? null;
};

const findCourseByIdForUpdate = async (courseId, connection) => {
    const [rows] = await connection.execute(
        `SELECT ${COURSE_COLUMNS}
         FROM courses c
         LEFT JOIN course_levels cl ON cl.course_id = c.course_id
         LEFT JOIN course_categories cc ON cc.course_id = c.course_id
         WHERE c.course_id = ?
         LIMIT 1
         FOR UPDATE`,
        [courseId]
    );

    return rows[0] ?? null;
};

const upsertCourseLevel = async (courseId, level, executor = pool) => {
    await executor.execute(
        `INSERT INTO course_levels (course_id, level)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE level = VALUES(level)`,
        [courseId, level]
    );
};

const upsertCourseCategory = async (courseId, category, executor = pool) => {
    await executor.execute(
        `INSERT INTO course_categories (course_id, category)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE category = VALUES(category)`,
        [courseId, category]
    );
};

const findUserAuthContext = async (userId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT u.user_id, u.status, r.role_name
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.user_id
         LEFT JOIN roles r ON r.role_id = ur.role_id
         WHERE u.user_id = ?`,
        [userId]
    );

    if (rows.length === 0) {
        return null;
    }

    const roles = rows
        .map((row) => row.role_name)
        .filter((role) => typeof role === 'string' && role.length > 0)
        .map((role) => role.toUpperCase());

    return {
        user_id: rows[0].user_id,
        status: rows[0].status,
        roles: [...new Set(roles)]
    };
};

const isActiveCourseInstructor = async (courseId, teacherId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT 1
         FROM course_instructors
         WHERE course_id = ?
           AND teacher_id = ?
           AND removed_at IS NULL
         LIMIT 1`,
        [courseId, teacherId]
    );

    return rows.length > 0;
};

const updateCourseById = async (courseId, updateData, connection) => {
    const setClauses = [];
    const values = [];

    for (const [column, value] of Object.entries(updateData)) {
        if (!ALLOWED_UPDATE_COLUMNS.has(column)) {
            throw new Error(`Disallowed column in update: ${column}`);
        }
        setClauses.push(`${column} = ?`);
        values.push(value);
    }

    if (setClauses.length === 0) {
        return 0;
    }

    values.push(courseId);

    const [result] = await connection.execute(
        `UPDATE courses
         SET ${setClauses.join(', ')}
         WHERE course_id = ?`,
        values
    );

    return result.affectedRows;
};

const insertCourse = async (courseData, connection) => {
    const [result] = await connection.execute(
        `INSERT INTO courses (course_name, description, syllabus, duration, price, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
            courseData.course_name,
            courseData.description ?? null,
            courseData.syllabus ?? null,
            courseData.duration ?? null,
            courseData.price ?? '0.00',
            courseData.status ?? 'DRAFT'
        ]
    );

    return result.insertId;
};

const assignCourseInstructor = async (courseId, teacherId, connection) => {
    await connection.execute(
        `INSERT INTO course_instructors (course_id, teacher_id, assigned_at, removed_at)
         VALUES (?, ?, UTC_TIMESTAMP(), NULL)
         ON DUPLICATE KEY UPDATE removed_at = NULL, assigned_at = UTC_TIMESTAMP()`,
        [courseId, teacherId]
    );
};

const createCourseIntroMedia = async (
    { courseId, uploadedBy, thumbnailUrl = null, videoUrl = null, videoFilename = null, materials = [] },
    connection
) => {
    const hasMaterials = Array.isArray(materials) && materials.length > 0;
    if (!thumbnailUrl && !videoUrl && !hasMaterials) {
        return { videoAssetId: null, moduleId: null, lessonId: null, materialsCount: 0 };
    }

    let videoAssetId = null;
    if (thumbnailUrl || videoUrl) {
        const [assetRes] = await connection.execute(
            `INSERT INTO video_assets
             (uploaded_by, provider, provider_asset_id, playback_id, thumbnail_url, processing_status)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                uploadedBy,
                'LOCAL',
                videoFilename,
                videoUrl,
                thumbnailUrl,
                'READY'
            ]
        );
        videoAssetId = assetRes.insertId;
    }

    const [moduleRes] = await connection.execute(
        `INSERT INTO modules (course_id, title, position)
         VALUES (?, ?, 1)`,
        [courseId, 'Course Introduction']
    );
    const moduleId = moduleRes.insertId;

    const [lessonRes] = await connection.execute(
        `INSERT INTO lessons (module_id, title, description, video_asset_id, duration_seconds, position, is_published)
         VALUES (?, ?, ?, ?, 0, 1, 1)`,
        [
            moduleId,
            'Course Overview & Materials',
            'Course preview media and downloadable study materials.',
            videoAssetId
        ]
    );
    const lessonId = lessonRes.insertId;

    for (const mat of materials) {
        await connection.execute(
            `INSERT INTO materials (lesson_id, title, file_url, file_type, file_size)
             VALUES (?, ?, ?, ?, ?)`,
            [lessonId, mat.title, mat.fileUrl, mat.fileType, mat.fileSize]
        );
    }

    return { videoAssetId, moduleId, lessonId, materialsCount: materials.length };
};

const createCourseAuditLog = async (
    { userId, courseId, action = 'COURSE_UPDATED', oldValue, newValue, ipAddress },
    connection
) => {
    const normalizedIp =
        typeof ipAddress === 'string' ? ipAddress.slice(0, 45) : null;

    await connection.execute(
        `INSERT INTO audit_logs
         (user_id, action, entity_type, entity_id, old_value, new_value, ip_address)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
            userId,
            action,
            'COURSE',
            String(courseId),
            oldValue === null ? null : JSON.stringify(oldValue),
            newValue === null ? null : JSON.stringify(newValue),
            normalizedIp
        ]
    );
};

module.exports = {
    COURSE_LEVELS,
    findCourseById,
    findCourseByIdForUpdate,
    findUserAuthContext,
    isActiveCourseInstructor,
    insertCourse,
    assignCourseInstructor,
    createCourseIntroMedia,
    updateCourseById,
    upsertCourseLevel,
    upsertCourseCategory,
    createCourseAuditLog
};
