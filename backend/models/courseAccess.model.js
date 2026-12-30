const { pool } = require('../config/db');

const findCourseAccessConfig = async (courseId, executor = pool) => {
    const [rows] = await executor.query(
        `SELECT id, course_id, access_type, token_hash, created_at, updated_at
         FROM course_access_tokens
         WHERE course_id = ?
         LIMIT 1`,
        [courseId]
    );
    return rows[0] || null;
};

const upsertCourseAccessConfig = async (courseId, accessType, tokenHash, executor = pool) => {
    await executor.query(
        `INSERT INTO course_access_tokens (course_id, access_type, token_hash)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
            access_type = VALUES(access_type),
            token_hash = VALUES(token_hash),
            updated_at = CURRENT_TIMESTAMP`,
        [courseId, accessType, tokenHash]
    );
    return findCourseAccessConfig(courseId, executor);
};

const hasStudentCourseAccessRecord = async (courseId, studentId, executor = pool) => {
    const [rows] = await executor.query(
        `SELECT id
         FROM student_course_accesses
         WHERE course_id = ? AND student_id = ?
         LIMIT 1`,
        [courseId, studentId]
    );
    return Boolean(rows[0]);
};

const upsertStudentCourseAccess = async (courseId, studentId, executor = pool) => {
    await executor.query(
        `INSERT INTO student_course_accesses (student_id, course_id, first_accessed_at, last_accessed_at)
         VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE
            last_accessed_at = CURRENT_TIMESTAMP`,
        [studentId, courseId]
    );
};

const findStudentAccessedCourses = async (studentId, executor = pool) => {
    const [rows] = await executor.query(
        `SELECT
            c.course_id,
            c.course_name,
            c.description,
            c.duration,
            c.price,
            c.status,
            cc.category,
            cl.level,
            COALESCE(cat.access_type, 'OPEN') AS access_type,
            sca.first_accessed_at,
            sca.last_accessed_at,
            (
                SELECT u.name
                FROM course_instructors ci
                JOIN users u ON u.user_id = ci.teacher_id
                WHERE ci.course_id = c.course_id AND ci.removed_at IS NULL
                ORDER BY ci.assigned_at ASC
                LIMIT 1
            ) AS teacher_name
         FROM student_course_accesses sca
         JOIN courses c ON c.course_id = sca.course_id
         LEFT JOIN course_categories cc ON cc.course_id = c.course_id
         LEFT JOIN course_levels cl ON cl.course_id = c.course_id
         LEFT JOIN course_access_tokens cat ON cat.course_id = c.course_id
         WHERE sca.student_id = ?
         ORDER BY sca.last_accessed_at DESC`,
        [studentId]
    );
    return rows;
};

module.exports = {
    findCourseAccessConfig,
    upsertCourseAccessConfig,
    hasStudentCourseAccessRecord,
    upsertStudentCourseAccess,
    findStudentAccessedCourses
};
