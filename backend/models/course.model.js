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

const getCourseHierarchy = async (courseId, { includeUnpublished = true } = {}, executor = pool) => {
    const course = await findCourseById(courseId, executor);
    if (!course) {
        return null;
    }

    const [moduleRows] = await executor.execute(
        `SELECT module_id, course_id, title, position, created_at
         FROM modules
         WHERE course_id = ?
         ORDER BY position ASC, module_id ASC`,
        [courseId]
    );

    const lessonFilter = includeUnpublished ? '' : 'AND l.is_published = 1';
    const [lessonRows] = await executor.execute(
        `SELECT
            l.lesson_id,
            l.module_id,
            l.title,
            l.description,
            l.video_asset_id,
            l.duration_seconds,
            l.position,
            l.is_published,
            va.provider AS video_provider,
            va.provider_asset_id AS video_provider_asset_id,
            va.playback_id AS video_playback_id,
            va.thumbnail_url AS video_thumbnail_url,
            va.processing_status AS video_processing_status,
            va.created_at AS video_created_at
         FROM lessons l
         INNER JOIN modules m ON m.module_id = l.module_id
         LEFT JOIN video_assets va ON va.video_asset_id = l.video_asset_id
         WHERE m.course_id = ?
           ${lessonFilter}
         ORDER BY l.position ASC, l.lesson_id ASC`,
        [courseId]
    );

    const lessonIds = lessonRows.map((row) => row.lesson_id);
    const materialsByLesson = new Map();

    if (lessonIds.length > 0) {
        const placeholders = lessonIds.map(() => '?').join(',');
        const [materialRows] = await executor.query(
            `SELECT material_id, lesson_id, title, file_url, file_type, file_size, uploaded_at
             FROM materials
             WHERE lesson_id IN (${placeholders})
             ORDER BY uploaded_at DESC, material_id DESC`,
            lessonIds
        );

        for (const mat of materialRows) {
            if (!materialsByLesson.has(mat.lesson_id)) {
                materialsByLesson.set(mat.lesson_id, []);
            }
            materialsByLesson.get(mat.lesson_id).push({
                material_id: mat.material_id,
                lesson_id: mat.lesson_id,
                title: mat.title,
                file_url: mat.file_url,
                file_type: mat.file_type,
                file_size: Number(mat.file_size || 0),
                uploaded_at: mat.uploaded_at,
                download_url: `/api/materials/${mat.material_id}/download`
            });
        }
    }

    const lessonsByModule = new Map();
    for (const row of lessonRows) {
        if (!lessonsByModule.has(row.module_id)) {
            lessonsByModule.set(row.module_id, []);
        }
        lessonsByModule.get(row.module_id).push({
            lesson_id: row.lesson_id,
            module_id: row.module_id,
            title: row.title,
            description: row.description,
            video_asset_id: row.video_asset_id,
            duration_seconds: Number(row.duration_seconds || 0),
            position: row.position,
            is_published: Boolean(row.is_published),
            video: row.video_asset_id
                ? {
                      video_asset_id: row.video_asset_id,
                      provider: row.video_provider,
                      playback_id: row.video_playback_id,
                      thumbnail_url: row.video_thumbnail_url,
                      processing_status: row.video_processing_status,
                      playback_url: `/api/videos/${row.video_asset_id}/stream`,
                      created_at: row.video_created_at
                  }
                : null,
            materials: materialsByLesson.get(row.lesson_id) || []
        });
    }

    const modules = moduleRows.map((mod) => ({
        module_id: mod.module_id,
        course_id: mod.course_id,
        title: mod.title,
        position: mod.position,
        created_at: mod.created_at,
        lessons: lessonsByModule.get(mod.module_id) || []
    }));

    return {
        ...course,
        modules
    };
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

const deleteCourseById = async (courseId, executor = pool) => {
    const [result] = await executor.query(
        'DELETE FROM courses WHERE course_id = ?',
        [courseId]
    );
    return result.affectedRows;
};

module.exports = {
    COURSE_LEVELS,
    findCourseById,
    findCourseByIdForUpdate,
    findUserAuthContext,
    isActiveCourseInstructor,
    insertCourse,
    assignCourseInstructor,
    getCourseHierarchy,
    updateCourseById,
    deleteCourseById,
    upsertCourseLevel,
    upsertCourseCategory,
    createCourseAuditLog
};
