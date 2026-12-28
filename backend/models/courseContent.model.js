const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { pool } = require('../config/db');

// =====================================================
// MODULES
// =====================================================

const createModule = async ({ courseId, title, position }, executor = pool) => {
    const [result] = await executor.execute(
        `INSERT INTO modules (course_id, title, position)
         VALUES (?, ?, ?)`,
        [courseId, title, position]
    );
    return result.insertId;
};

const findModuleByIdInCourse = async (moduleId, courseId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT module_id, course_id, title, position, created_at
         FROM modules
         WHERE module_id = ? AND course_id = ?
         LIMIT 1`,
        [moduleId, courseId]
    );
    return rows[0] ?? null;
};

const findModulesByCourseId = async (courseId, { includeUnpublished = true } = {}, executor = pool) => {
    const [moduleRows] = await executor.execute(
        `SELECT module_id, course_id, title, position, created_at
         FROM modules
         WHERE course_id = ?
         ORDER BY position ASC, module_id ASC`,
        [courseId]
    );

    if (moduleRows.length === 0) {
        return [];
    }

    const lessonFilter = includeUnpublished ? '' : 'AND l.is_published = 1';
    const [lessonRows] = await executor.execute(
        `SELECT l.lesson_id,
                l.module_id,
                l.title,
                l.description,
                l.video_asset_id,
                l.duration_seconds,
                l.position,
                l.is_published,
                va.processing_status AS video_processing_status,
                va.thumbnail_url AS video_thumbnail_url,
                va.playback_id AS video_playback_id
         FROM lessons l
         INNER JOIN modules m ON m.module_id = l.module_id
         LEFT JOIN video_assets va ON va.video_asset_id = l.video_asset_id
         WHERE m.course_id = ?
           ${lessonFilter}
         ORDER BY l.position ASC, l.lesson_id ASC`,
        [courseId]
    );

    const lessonsByModule = new Map();
    for (const l of lessonRows) {
        if (!lessonsByModule.has(l.module_id)) {
            lessonsByModule.set(l.module_id, []);
        }
        lessonsByModule.get(l.module_id).push({
            lesson_id: l.lesson_id,
            module_id: l.module_id,
            title: l.title,
            description: l.description,
            video_asset_id: l.video_asset_id,
            duration_seconds: Number(l.duration_seconds || 0),
            position: l.position,
            is_published: Boolean(l.is_published),
            video: l.video_asset_id
                ? {
                      video_asset_id: l.video_asset_id,
                      processing_status: l.video_processing_status,
                      thumbnail_url: l.video_thumbnail_url,
                      playback_url: `/api/videos/${l.video_asset_id}/stream`
                  }
                : null
        });
    }

    return moduleRows.map((m) => ({
        module_id: m.module_id,
        course_id: m.course_id,
        title: m.title,
        position: m.position,
        created_at: m.created_at,
        lessons: lessonsByModule.get(m.module_id) || []
    }));
};

const getNextModulePosition = async (courseId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT COALESCE(MAX(position), 0) + 1 AS next_position
         FROM modules
         WHERE course_id = ?`,
        [courseId]
    );
    return Number(rows[0]?.next_position || 1);
};

const updateModuleByIdInCourse = async (moduleId, courseId, fields, executor = pool) => {
    const allowed = new Set(['title', 'position']);
    const setClauses = [];
    const values = [];

    for (const [key, val] of Object.entries(fields)) {
        if (!allowed.has(key)) {
            throw new Error(`Disallowed module column: ${key}`);
        }
        setClauses.push(`${key} = ?`);
        values.push(val);
    }

    if (setClauses.length === 0) return 0;
    values.push(moduleId, courseId);

    const [result] = await executor.execute(
        `UPDATE modules
         SET ${setClauses.join(', ')}
         WHERE module_id = ? AND course_id = ?`,
        values
    );
    return result.affectedRows;
};

const deleteModuleByIdInCourse = async (moduleId, courseId, executor = pool) => {
    const [result] = await executor.execute(
        `DELETE FROM modules
         WHERE module_id = ? AND course_id = ?`,
        [moduleId, courseId]
    );
    return result.affectedRows;
};

// =====================================================
// LESSONS
// =====================================================

const createLesson = async (
    { moduleId, title, description, durationSeconds, position, isPublished },
    executor = pool
) => {
    const [result] = await executor.execute(
        `INSERT INTO lessons (module_id, title, description, duration_seconds, position, is_published)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [moduleId, title, description ?? null, durationSeconds ?? 0, position, isPublished ? 1 : 0]
    );
    return result.insertId;
};

const findLessonByIdInModule = async (lessonId, moduleId, courseId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT l.lesson_id,
                l.module_id,
                m.course_id,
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
         WHERE l.lesson_id = ? AND l.module_id = ? AND m.course_id = ?
         LIMIT 1`,
        [lessonId, moduleId, courseId]
    );

    const row = rows[0];
    if (!row) return null;

    return {
        lesson_id: row.lesson_id,
        module_id: row.module_id,
        course_id: row.course_id,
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
            : null
    };
};

const findLessonsByModuleId = async (moduleId, { includeUnpublished = true } = {}, executor = pool) => {
    const lessonFilter = includeUnpublished ? '' : 'AND l.is_published = 1';
    const [lessonRows] = await executor.execute(
        `SELECT l.lesson_id,
                l.module_id,
                l.title,
                l.description,
                l.video_asset_id,
                l.duration_seconds,
                l.position,
                l.is_published,
                va.provider AS video_provider,
                va.playback_id AS video_playback_id,
                va.thumbnail_url AS video_thumbnail_url,
                va.processing_status AS video_processing_status,
                va.created_at AS video_created_at
         FROM lessons l
         LEFT JOIN video_assets va ON va.video_asset_id = l.video_asset_id
         WHERE l.module_id = ?
           ${lessonFilter}
         ORDER BY l.position ASC, l.lesson_id ASC`,
        [moduleId]
    );

    if (lessonRows.length === 0) return [];

    const lessonIds = lessonRows.map((l) => l.lesson_id);
    const placeholders = lessonIds.map(() => '?').join(',');
    const [materialRows] = await executor.query(
        `SELECT material_id, lesson_id, title, file_url, file_type, file_size, uploaded_at
         FROM materials
         WHERE lesson_id IN (${placeholders})
         ORDER BY uploaded_at DESC, material_id DESC`,
        lessonIds
    );

    const materialsByLesson = new Map();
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

    return lessonRows.map((row) => ({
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
    }));
};

const getNextLessonPosition = async (moduleId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT COALESCE(MAX(position), 0) + 1 AS next_position
         FROM lessons
         WHERE module_id = ?`,
        [moduleId]
    );
    return Number(rows[0]?.next_position || 1);
};

const updateLessonByIdInModule = async (lessonId, moduleId, fields, executor = pool) => {
    const allowed = new Set(['title', 'description', 'duration_seconds', 'position', 'is_published']);
    const setClauses = [];
    const values = [];

    for (const [key, val] of Object.entries(fields)) {
        if (!allowed.has(key)) {
            throw new Error(`Disallowed lesson column: ${key}`);
        }
        setClauses.push(`${key} = ?`);
        values.push(val);
    }

    if (setClauses.length === 0) return 0;
    values.push(lessonId, moduleId);

    const [result] = await executor.execute(
        `UPDATE lessons
         SET ${setClauses.join(', ')}
         WHERE lesson_id = ? AND module_id = ?`,
        values
    );
    return result.affectedRows;
};

const deleteLessonByIdInModule = async (lessonId, moduleId, executor = pool) => {
    const [result] = await executor.execute(
        `DELETE FROM lessons
         WHERE lesson_id = ? AND module_id = ?`,
        [lessonId, moduleId]
    );
    return result.affectedRows;
};

// =====================================================
// CLEANUP HELPERS FOR CASCADING FILE DELETION
// =====================================================

const findMediaForModule = async (moduleId, executor = pool) => {
    const [materialRows] = await executor.execute(
        `SELECT mt.material_id, mt.file_url
         FROM materials mt
         INNER JOIN lessons l ON l.lesson_id = mt.lesson_id
         WHERE l.module_id = ?`,
        [moduleId]
    );

    const [videoRows] = await executor.execute(
        `SELECT DISTINCT va.video_asset_id, va.provider, va.provider_asset_id
         FROM lessons l
         INNER JOIN video_assets va ON va.video_asset_id = l.video_asset_id
         WHERE l.module_id = ?`,
        [moduleId]
    );

    return { materials: materialRows, videos: videoRows };
};

const findMediaForLesson = async (lessonId, executor = pool) => {
    const [materialRows] = await executor.execute(
        `SELECT material_id, file_url
         FROM materials
         WHERE lesson_id = ?`,
        [lessonId]
    );

    const [videoRows] = await executor.execute(
        `SELECT va.video_asset_id, va.provider, va.provider_asset_id
         FROM lessons l
         INNER JOIN video_assets va ON va.video_asset_id = l.video_asset_id
         WHERE l.lesson_id = ?`,
        [lessonId]
    );

    return { materials: materialRows, videos: videoRows };
};

module.exports = {
    createModule,
    findModuleByIdInCourse,
    findModulesByCourseId,
    getNextModulePosition,
    updateModuleByIdInCourse,
    deleteModuleByIdInCourse,
    createLesson,
    findLessonByIdInModule,
    findLessonsByModuleId,
    getNextLessonPosition,
    updateLessonByIdInModule,
    deleteLessonByIdInModule,
    findMediaForModule,
    findMediaForLesson
};
