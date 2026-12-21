const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { pool } = require('../config/db');

const COURSE_COLUMNS =
    'course_id, course_name, description, syllabus, duration, price, status, created_at, updated_at';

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
         FROM courses
         WHERE course_id = ?
         LIMIT 1`,
        [courseId]
    );

    return rows[0] ?? null;
};

const findCourseByIdForUpdate = async (courseId, connection) => {
    const [rows] = await connection.execute(
        `SELECT ${COURSE_COLUMNS}
         FROM courses
         WHERE course_id = ?
         LIMIT 1
         FOR UPDATE`,
        [courseId]
    );

    return rows[0] ?? null;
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

const createCourseAuditLog = async (
    { userId, courseId, oldValue, newValue, ipAddress },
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
            'COURSE_UPDATED',
            'COURSE',
            String(courseId),
            JSON.stringify(oldValue),
            JSON.stringify(newValue),
            normalizedIp
        ]
    );
};

module.exports = {
    findCourseById,
    findCourseByIdForUpdate,
    findUserAuthContext,
    isActiveCourseInstructor,
    updateCourseById,
    createCourseAuditLog
};
