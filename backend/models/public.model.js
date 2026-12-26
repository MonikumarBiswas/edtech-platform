const { pool } = require('../config/db');

const escapeLikePattern = (value) =>
    String(value).replace(/[\\%_]/g, '\\$&');

const listPublicCourses = async (
    { search = null, level = null, category = null, teacherId = null, priceType = null, sort = 'newest', limit = 12, offset = 0 } = {},
    executor = pool
) => {
    const conditions = ["UPPER(c.status) = 'PUBLISHED'"];
    const params = [];

    if (level) {
        conditions.push('cl.level = ?');
        params.push(level);
    }

    if (category) {
        conditions.push('LOWER(cc.category) = ?');
        params.push(String(category).trim().toLowerCase());
    }

    if (search) {
        const pattern = `%${escapeLikePattern(search)}%`;
        conditions.push(
            "(c.course_name LIKE ? ESCAPE '\\\\' OR cl.level LIKE ? ESCAPE '\\\\' OR cc.category LIKE ? ESCAPE '\\\\' OR c.description LIKE ? ESCAPE '\\\\' OR c.syllabus LIKE ? ESCAPE '\\\\')"
        );
        params.push(pattern, pattern, pattern, pattern, pattern);
    }

    if (teacherId) {
        conditions.push(
            `EXISTS (
                SELECT 1
                FROM course_instructors ci_filter
                WHERE ci_filter.course_id = c.course_id
                  AND ci_filter.teacher_id = ?
                  AND ci_filter.removed_at IS NULL
            )`
        );
        params.push(teacherId);
    }

    if (priceType === 'free') {
        conditions.push('COALESCE(c.price, 0) = 0');
    } else if (priceType === 'paid') {
        conditions.push('COALESCE(c.price, 0) > 0');
    }

    const whereClause = conditions.join(' AND ');

    let orderBy = 'c.created_at DESC, c.course_id DESC';
    if (sort === 'price_asc') orderBy = 'COALESCE(c.price, 0) ASC, c.course_id DESC';
    else if (sort === 'price_desc') orderBy = 'COALESCE(c.price, 0) DESC, c.course_id DESC';
    else if (sort === 'name_asc') orderBy = 'LOWER(c.course_name) ASC, c.course_id DESC';
    else if (sort === 'name_desc') orderBy = 'LOWER(c.course_name) DESC, c.course_id DESC';

    const [countRows] = await executor.query(
        `SELECT COUNT(*) AS total
         FROM courses c
         LEFT JOIN course_levels cl ON cl.course_id = c.course_id
         LEFT JOIN course_categories cc ON cc.course_id = c.course_id
         WHERE ${whereClause}`,
        params
    );

    const [rows] = await executor.query(
        `SELECT
            c.course_id,
            c.course_name,
            c.description,
            c.syllabus,
            c.duration,
            cl.level,
            cc.category,
            c.price,
            c.status,
            c.created_at,
            c.updated_at,
            (
                SELECT va.thumbnail_url
                FROM modules pm
                INNER JOIN lessons pl ON pl.module_id = pm.module_id
                INNER JOIN video_assets va ON va.video_asset_id = pl.video_asset_id
                WHERE pm.course_id = c.course_id AND va.thumbnail_url IS NOT NULL
                ORDER BY va.video_asset_id DESC
                LIMIT 1
            ) AS thumbnail_url,
            (
                SELECT va.playback_id
                FROM modules pm
                INNER JOIN lessons pl ON pl.module_id = pm.module_id
                INNER JOIN video_assets va ON va.video_asset_id = pl.video_asset_id
                WHERE pm.course_id = c.course_id AND va.playback_id IS NOT NULL
                ORDER BY va.video_asset_id DESC
                LIMIT 1
            ) AS video_url,
            GROUP_CONCAT(
                DISTINCT CASE WHEN ci.removed_at IS NULL THEN tu.name END
                ORDER BY tu.name ASC
                SEPARATOR '||'
            ) AS instructor_names,
            GROUP_CONCAT(
                DISTINCT CASE WHEN ci.removed_at IS NULL THEN tu.user_id END
                ORDER BY tu.name ASC
                SEPARATOR ','
            ) AS instructor_ids
         FROM courses c
         LEFT JOIN course_levels cl ON cl.course_id = c.course_id
         LEFT JOIN course_categories cc ON cc.course_id = c.course_id
         LEFT JOIN course_instructors ci ON ci.course_id = c.course_id
         LEFT JOIN users tu ON tu.user_id = ci.teacher_id AND LOWER(tu.status) = 'active'
         WHERE ${whereClause}
         GROUP BY
            c.course_id,
            c.course_name,
            c.description,
            c.syllabus,
            c.duration,
            cl.level,
            cc.category,
            c.price,
            c.status,
            c.created_at,
            c.updated_at
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`,
        [...params, Number(limit), Number(offset)]
    );

    return {
        items: rows.map((row) => ({
            course_id: row.course_id,
            course_name: row.course_name,
            description: row.description,
            syllabus: row.syllabus,
            duration: row.duration,
            level: row.level,
            category: row.category || null,
            price: row.price,
            status: row.status,
            thumbnail_url: row.thumbnail_url || null,
            video_url: row.video_url || null,
            created_at: row.created_at,
            updated_at: row.updated_at,
            instructors: row.instructor_names ? row.instructor_names.split('||').filter(Boolean) : [],
            instructor_ids: row.instructor_ids
                ? row.instructor_ids.split(',').map(Number).filter((n) => Number.isSafeInteger(n) && n > 0)
                : []
        })),
        total: Number(countRows[0]?.total || 0)
    };
};

const getPublicCourseById = async (courseId, executor = pool) => {
    const [courseRows] = await executor.execute(
        `SELECT
            c.course_id,
            c.course_name,
            c.description,
            c.syllabus,
            c.duration,
            cl.level,
            cc.category,
            c.price,
            c.status,
            c.created_at,
            c.updated_at
         FROM courses c
         LEFT JOIN course_levels cl ON cl.course_id = c.course_id
         LEFT JOIN course_categories cc ON cc.course_id = c.course_id
         WHERE c.course_id = ?
           AND UPPER(c.status) = 'PUBLISHED'
         LIMIT 1`,
        [courseId]
    );

    if (courseRows.length === 0) {
        return null;
    }

    const [instructorRows] = await executor.execute(
        `SELECT
            u.user_id,
            u.name,
            u.profile_picture,
            tp.qualification,
            tp.biography
         FROM course_instructors ci
         INNER JOIN users u ON u.user_id = ci.teacher_id
         LEFT JOIN teacher_profiles tp ON tp.user_id = u.user_id
         WHERE ci.course_id = ?
           AND ci.removed_at IS NULL
           AND LOWER(u.status) = 'active'
         ORDER BY u.name ASC`,
        [courseId]
    );

    const [moduleRows] = await executor.execute(
        `SELECT
            m.module_id,
            m.title,
            m.position,
            l.lesson_id,
            l.title AS lesson_title,
            l.description AS lesson_description,
            l.duration_seconds,
            l.position AS lesson_position,
            l.is_published,
            va.thumbnail_url,
            va.playback_id AS video_url
         FROM modules m
         LEFT JOIN lessons l ON l.module_id = m.module_id AND l.is_published = 1
         LEFT JOIN video_assets va ON va.video_asset_id = l.video_asset_id
         WHERE m.course_id = ?
         ORDER BY m.position ASC, m.module_id ASC, l.position ASC, l.lesson_id ASC`,
        [courseId]
    );

    const modulesMap = new Map();
    const lessonIds = [];
    let coverThumbnail = null;
    let previewVideo = null;
    for (const row of moduleRows) {
        if (!coverThumbnail && row.thumbnail_url) coverThumbnail = row.thumbnail_url;
        if (!previewVideo && row.video_url) previewVideo = row.video_url;
        if (!modulesMap.has(row.module_id)) {
            modulesMap.set(row.module_id, {
                module_id: row.module_id,
                title: row.title,
                position: row.position,
                lessons: []
            });
        }
        if (row.lesson_id) {
            lessonIds.push(row.lesson_id);
            modulesMap.get(row.module_id).lessons.push({
                lesson_id: row.lesson_id,
                title: row.lesson_title,
                description: row.lesson_description,
                duration_seconds: Number(row.duration_seconds || 0),
                position: row.lesson_position,
                thumbnail_url: row.thumbnail_url || null,
                video_url: row.video_url || null,
                materials: []
            });
        }
    }

    if (lessonIds.length > 0) {
        const placeholders = lessonIds.map(() => '?').join(',');
        const [materialRows] = await executor.query(
            `SELECT material_id, lesson_id, title, file_type, file_size, uploaded_at
             FROM materials
             WHERE lesson_id IN (${placeholders})
             ORDER BY uploaded_at DESC, material_id DESC`,
            lessonIds
        );

        const matByLesson = new Map();
        for (const m of materialRows) {
            if (!matByLesson.has(m.lesson_id)) matByLesson.set(m.lesson_id, []);
            matByLesson.get(m.lesson_id).push({
                material_id: m.material_id,
                lesson_id: m.lesson_id,
                title: m.title,
                file_type: m.file_type,
                file_size: Number(m.file_size || 0),
                uploaded_at: m.uploaded_at,
                download_url: `/api/materials/${m.material_id}/download`
            });
        }

        for (const mod of modulesMap.values()) {
            for (const lesson of mod.lessons) {
                lesson.materials = matByLesson.get(lesson.lesson_id) || [];
            }
        }
    }

    return {
        ...courseRows[0],
        thumbnail_url: coverThumbnail,
        video_url: previewVideo,
        instructors: instructorRows,
        modules: [...modulesMap.values()]
    };
};

const listPublicTeachers = async ({ search = null, limit = 12, offset = 0 } = {}, executor = pool) => {
    const conditions = ["UPPER(r.role_name) = 'TEACHER'", "LOWER(u.status) = 'active'"];
    const params = [];

    if (search) {
        const pattern = `%${escapeLikePattern(search)}%`;
        conditions.push(
            "(u.name LIKE ? ESCAPE '\\\\' OR tp.qualification LIKE ? ESCAPE '\\\\')"
        );
        params.push(pattern, pattern);
    }

    const whereClause = conditions.join(' AND ');

    const [countRows] = await executor.query(
        `SELECT COUNT(DISTINCT u.user_id) AS total
         FROM users u
         INNER JOIN user_roles ur ON ur.user_id = u.user_id
         INNER JOIN roles r ON r.role_id = ur.role_id
         LEFT JOIN teacher_profiles tp ON tp.user_id = u.user_id
         WHERE ${whereClause}`,
        params
    );

    const [rows] = await executor.query(
        `SELECT
            u.user_id,
            u.name,
            u.profile_picture,
            tp.qualification,
            tp.biography,
            COUNT(DISTINCT CASE WHEN ci.removed_at IS NULL AND UPPER(c.status) = 'PUBLISHED' THEN c.course_id END) AS course_count
         FROM users u
         INNER JOIN user_roles ur ON ur.user_id = u.user_id
         INNER JOIN roles r ON r.role_id = ur.role_id
         LEFT JOIN teacher_profiles tp ON tp.user_id = u.user_id
         LEFT JOIN course_instructors ci ON ci.teacher_id = u.user_id
         LEFT JOIN courses c ON c.course_id = ci.course_id
         WHERE ${whereClause}
         GROUP BY u.user_id, u.name, u.profile_picture, tp.qualification, tp.biography
         ORDER BY course_count DESC, u.name ASC
         LIMIT ? OFFSET ?`,
        [...params, Number(limit), Number(offset)]
    );

    return {
        items: rows.map((row) => ({
            user_id: row.user_id,
            name: row.name,
            profile_picture: row.profile_picture,
            qualification: row.qualification || null,
            biography: row.biography || null,
            course_count: Number(row.course_count || 0)
        })),
        total: Number(countRows[0]?.total || 0)
    };
};

const getPublicStats = async (executor = pool) => {
    const [[courseRow]] = await executor.execute(
        `SELECT COUNT(*) AS total_courses FROM courses WHERE UPPER(status) = 'PUBLISHED'`
    );
    const [[studentRow]] = await executor.execute(
        `SELECT COUNT(DISTINCT u.user_id) AS total_students
         FROM users u
         INNER JOIN user_roles ur ON ur.user_id = u.user_id
         INNER JOIN roles r ON r.role_id = ur.role_id
         WHERE UPPER(r.role_name) = 'STUDENT' AND LOWER(u.status) = 'active'`
    );
    const [[teacherRow]] = await executor.execute(
        `SELECT COUNT(DISTINCT u.user_id) AS total_teachers
         FROM users u
         INNER JOIN user_roles ur ON ur.user_id = u.user_id
         INNER JOIN roles r ON r.role_id = ur.role_id
         WHERE UPPER(r.role_name) = 'TEACHER' AND LOWER(u.status) = 'active'`
    );
    const [[materialRow]] = await executor.execute(
        `SELECT COUNT(*) AS total_materials FROM materials`
    );

    return {
        total_courses: Number(courseRow?.total_courses || 0),
        total_students: Number(studentRow?.total_students || 0),
        total_teachers: Number(teacherRow?.total_teachers || 0),
        total_materials: Number(materialRow?.total_materials || 0)
    };
};

const listPublicCategories = async (executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT
            cc.category,
            COUNT(DISTINCT c.course_id) AS course_count
         FROM course_categories cc
         INNER JOIN courses c ON c.course_id = cc.course_id
         WHERE UPPER(c.status) = 'PUBLISHED'
         GROUP BY cc.category
         ORDER BY LOWER(cc.category) ASC`
    );

    return rows.map((row) => ({
        category: row.category,
        course_count: Number(row.course_count || 0)
    }));
};

module.exports = {
    listPublicCourses,
    getPublicCourseById,
    listPublicTeachers,
    listPublicCategories,
    getPublicStats
};
