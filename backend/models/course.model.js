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

module.exports = {
    findCourseById,
    findCourseByIdForUpdate,
    updateCourseById
};
