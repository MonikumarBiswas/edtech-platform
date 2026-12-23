const { pool } = require('../config/db');

const findLessonWithCourse = async (lessonId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT l.lesson_id,
                l.module_id,
                l.title AS lesson_title,
                l.video_asset_id,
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

const findLessonWithCourseForUpdate = async (lessonId, connection) => {
    const [rows] = await connection.execute(
        `SELECT l.lesson_id,
                l.module_id,
                l.title AS lesson_title,
                l.video_asset_id,
                l.is_published,
                m.course_id,
                c.status AS course_status
         FROM lessons l
         INNER JOIN modules m ON m.module_id = l.module_id
         INNER JOIN courses c ON c.course_id = m.course_id
         WHERE l.lesson_id = ?
         LIMIT 1
         FOR UPDATE`,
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

const createVideoAsset = async (
    { uploadedBy, providerAssetId, playbackId },
    executor = pool
) => {
    const [result] = await executor.execute(
        `INSERT INTO video_assets
            (uploaded_by, provider, provider_asset_id, playback_id,
             thumbnail_url, processing_status)
         VALUES (?, 'LOCAL', ?, ?, NULL, 'READY')`,
        [uploadedBy, providerAssetId, playbackId]
    );

    return result.insertId;
};

const findVideoAssetById = async (videoAssetId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT video_asset_id, uploaded_by, provider, provider_asset_id,
                playback_id, thumbnail_url, processing_status, created_at
         FROM video_assets
         WHERE video_asset_id = ?
         LIMIT 1`,
        [videoAssetId]
    );

    return rows[0] ?? null;
};

const findVideoAssetWithContextById = async (videoAssetId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT va.video_asset_id, va.uploaded_by, va.provider,
                va.provider_asset_id, va.playback_id, va.thumbnail_url,
                va.processing_status, va.created_at,
                l.lesson_id, l.module_id, l.is_published,
                m.course_id, c.status AS course_status
         FROM video_assets va
         INNER JOIN lessons l ON l.video_asset_id = va.video_asset_id
         INNER JOIN modules m ON m.module_id = l.module_id
         INNER JOIN courses c ON c.course_id = m.course_id
         WHERE va.video_asset_id = ?
         LIMIT 1`,
        [videoAssetId]
    );

    return rows[0] ?? null;
};

const findVideoAssetByLessonId = async (lessonId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT va.video_asset_id, va.uploaded_by, va.provider,
                va.provider_asset_id, va.playback_id, va.thumbnail_url,
                va.processing_status, va.created_at
         FROM lessons l
         INNER JOIN video_assets va ON va.video_asset_id = l.video_asset_id
         WHERE l.lesson_id = ?
         LIMIT 1`,
        [lessonId]
    );

    return rows[0] ?? null;
};

const associateVideoWithLesson = async (lessonId, videoAssetId, executor = pool) => {
    const [result] = await executor.execute(
        `UPDATE lessons
         SET video_asset_id = ?
         WHERE lesson_id = ?`,
        [videoAssetId, lessonId]
    );

    return result.affectedRows;
};

const detachVideoFromLesson = async (lessonId, executor = pool) => {
    const [result] = await executor.execute(
        `UPDATE lessons
         SET video_asset_id = NULL
         WHERE lesson_id = ?`,
        [lessonId]
    );

    return result.affectedRows;
};

const countVideoReferences = async (videoAssetId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT COUNT(*) AS reference_count
         FROM lessons
         WHERE video_asset_id = ?`,
        [videoAssetId]
    );

    return Number(rows[0].reference_count);
};

const deleteVideoAsset = async (videoAssetId, executor = pool) => {
    const [result] = await executor.execute(
        `DELETE FROM video_assets
         WHERE video_asset_id = ?`,
        [videoAssetId]
    );

    return result.affectedRows;
};

module.exports = {
    findLessonWithCourse,
    findLessonWithCourseForUpdate,
    isStudentEnrolled,
    createVideoAsset,
    findVideoAssetById,
    findVideoAssetWithContextById,
    findVideoAssetByLessonId,
    associateVideoWithLesson,
    detachVideoFromLesson,
    countVideoReferences,
    deleteVideoAsset
};
