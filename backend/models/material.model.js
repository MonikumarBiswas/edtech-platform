const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { pool } = require('../config/db');

const findLessonWithCourse = async (lessonId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT l.lesson_id,
                l.module_id,
                l.title AS lesson_title,
                l.is_published,
                m.course_id,
                c.status AS course_status
         FROM lessons l
         INNER JOIN modules m ON m.module_id = l.module_id
         INNER JOIN courses c ON c.course_id = m.course_id
         WHERE l.lesson_id = ?
         LIMIT 1`,
        [lessonId]
    );

    return rows[0] ?? null;
};

const isStudentEnrolled = async (courseId, userId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT 1
         FROM enrollments
         WHERE course_id = ?
           AND user_id = ?
           AND UPPER(status) = 'ACTIVE'
         LIMIT 1`,
        [courseId, userId]
    );

    return rows.length > 0;
};

const createMaterial = async (
    { lessonId, title, fileUrl, fileType, fileSize },
    executor = pool
) => {
    const [result] = await executor.execute(
        `INSERT INTO materials (lesson_id, title, file_url, file_type, file_size)
         VALUES (?, ?, ?, ?, ?)`,
        [lessonId, title, fileUrl, fileType, fileSize]
    );

    return result.insertId;
};

const findMaterialById = async (materialId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT material_id, lesson_id, title, file_url, file_type, file_size, uploaded_at
         FROM materials
         WHERE material_id = ?
         LIMIT 1`,
        [materialId]
    );

    return rows[0] ?? null;
};

const findMaterialsByLessonId = async (lessonId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT material_id, lesson_id, title, file_url, file_type, file_size, uploaded_at
         FROM materials
         WHERE lesson_id = ?
         ORDER BY uploaded_at DESC, material_id DESC`,
        [lessonId]
    );

    return rows;
};

const findMaterialWithContextById = async (materialId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT mt.material_id,
                mt.lesson_id,
                mt.title,
                mt.file_url,
                mt.file_type,
                mt.file_size,
                mt.uploaded_at,
                l.module_id,
                l.is_published,
                m.course_id,
                c.status AS course_status
         FROM materials mt
         INNER JOIN lessons l ON l.lesson_id = mt.lesson_id
         INNER JOIN modules m ON m.module_id = l.module_id
         INNER JOIN courses c ON c.course_id = m.course_id
         WHERE mt.material_id = ?
         LIMIT 1`,
        [materialId]
    );

    return rows[0] ?? null;
};

const deleteMaterialById = async (materialId, executor = pool) => {
    const [result] = await executor.execute(
        `DELETE FROM materials
         WHERE material_id = ?`,
        [materialId]
    );

    return result.affectedRows;
};

module.exports = {
    findLessonWithCourse,
    isStudentEnrolled,
    createMaterial,
    findMaterialById,
    findMaterialsByLessonId,
    findMaterialWithContextById,
    deleteMaterialById
};
