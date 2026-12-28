const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { pool } = require('../config/db');

const createVideoAsset = async (
    {
        uploadedBy,
        provider = 'LOCAL',
        providerAssetId,
        playbackId = null,
        thumbnailUrl = null,
        processingStatus = 'READY'
    },
    executor = pool
) => {
    const [result] = await executor.execute(
        `INSERT INTO video_assets
         (uploaded_by, provider, provider_asset_id, playback_id, thumbnail_url, processing_status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [uploadedBy, provider, providerAssetId, playbackId, thumbnailUrl, processingStatus]
    );

    return result.insertId;
};

const updateVideoPlaybackId = async (videoAssetId, playbackId, executor = pool) => {
    await executor.execute(
        `UPDATE video_assets
         SET playback_id = ?
         WHERE video_asset_id = ?`,
        [playbackId, videoAssetId]
    );
};

const linkVideoToLesson = async (lessonId, videoAssetId, executor = pool) => {
    const [result] = await executor.execute(
        `UPDATE lessons
         SET video_asset_id = ?
         WHERE lesson_id = ?`,
        [videoAssetId, lessonId]
    );
    return result.affectedRows;
};

const unlinkVideoFromLesson = async (lessonId, executor = pool) => {
    const [result] = await executor.execute(
        `UPDATE lessons
         SET video_asset_id = NULL
         WHERE lesson_id = ?`,
        [lessonId]
    );
    return result.affectedRows;
};

const findLessonVideoContext = async (lessonId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT l.lesson_id,
                l.module_id,
                l.title AS lesson_title,
                l.video_asset_id,
                l.duration_seconds,
                l.is_published,
                m.course_id,
                c.status AS course_status,
                va.uploaded_by,
                va.provider,
                va.provider_asset_id,
                va.playback_id,
                va.thumbnail_url,
                va.processing_status,
                va.created_at AS video_created_at
         FROM lessons l
         INNER JOIN modules m ON m.module_id = l.module_id
         INNER JOIN courses c ON c.course_id = m.course_id
         LEFT JOIN video_assets va ON va.video_asset_id = l.video_asset_id
         WHERE l.lesson_id = ?
         LIMIT 1`,
        [lessonId]
    );

    return rows[0] ?? null;
};

const findLessonForUpdate = async (lessonId, connection) => {
    const [rows] = await connection.execute(
        `SELECT lesson_id, module_id, video_asset_id
         FROM lessons
         WHERE lesson_id = ?
         LIMIT 1
         FOR UPDATE`,
        [lessonId]
    );
    return rows[0] ?? null;
};

const findVideoAssetById = async (videoAssetId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT video_asset_id,
                uploaded_by,
                provider,
                provider_asset_id,
                playback_id,
                thumbnail_url,
                processing_status,
                created_at
         FROM video_assets
         WHERE video_asset_id = ?
         LIMIT 1`,
        [videoAssetId]
    );
    return rows[0] ?? null;
};

const findLessonsReferencingVideoAsset = async (videoAssetId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT l.lesson_id,
                l.is_published,
                m.course_id,
                c.status AS course_status
         FROM lessons l
         INNER JOIN modules m ON m.module_id = l.module_id
         INNER JOIN courses c ON c.course_id = m.course_id
         WHERE l.video_asset_id = ?`,
        [videoAssetId]
    );
    return rows;
};

const countLessonsUsingVideoAsset = async (videoAssetId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT COUNT(*) AS cnt
         FROM lessons
         WHERE video_asset_id = ?`,
        [videoAssetId]
    );
    return Number(rows[0]?.cnt || 0);
};

const deleteVideoAssetById = async (videoAssetId, executor = pool) => {
    const [result] = await executor.execute(
        `DELETE FROM video_assets
         WHERE video_asset_id = ?`,
        [videoAssetId]
    );
    return result.affectedRows;
};

module.exports = {
    createVideoAsset,
    updateVideoPlaybackId,
    linkVideoToLesson,
    unlinkVideoFromLesson,
    findLessonVideoContext,
    findLessonForUpdate,
    findVideoAssetById,
    findLessonsReferencingVideoAsset,
    countLessonsUsingVideoAsset,
    deleteVideoAssetById
};
