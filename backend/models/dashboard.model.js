const { pool } = require('../config/db');

const SAFE_USER_PROFILE_FIELDS = `
    u.user_id,
    u.name,
    u.email,
    u.phone,
    u.profile_picture,
    u.status,
    u.email_verified_at,
    u.phone_verified_at,
    u.created_at,
    u.updated_at
`;

const escapeLikePattern = (value) =>
    String(value).replace(/[\\%_]/g, '\\$&');

const getUserProfileWithDetails = async (userId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT ${SAFE_USER_PROFILE_FIELDS},
                tp.qualification,
                tp.biography
         FROM users u
         LEFT JOIN teacher_profiles tp ON tp.user_id = u.user_id
         WHERE u.user_id = ?
         LIMIT 1`,
        [userId]
    );

    return rows[0] ?? null;
};

const getTeacherCourseStats = async (teacherId, executor = pool) => {
    const [rows] = await executor.execute(
        `SELECT
            COUNT(*) AS total_courses,
            SUM(CASE WHEN UPPER(c.status) = 'PUBLISHED' THEN 1 ELSE 0 END) AS published_courses,
            SUM(CASE WHEN UPPER(c.status) = 'DRAFT' THEN 1 ELSE 0 END) AS draft_courses,
            SUM(CASE WHEN UPPER(c.status) = 'ARCHIVED' THEN 1 ELSE 0 END) AS archived_courses
         FROM course_instructors ci
         INNER JOIN courses c ON c.course_id = ci.course_id
         WHERE ci.teacher_id = ?
           AND ci.removed_at IS NULL`,
        [teacherId]
    );

    const row = rows[0] || {};
    return {
        total_courses: Number(row.total_courses || 0),
        published_courses: Number(row.published_courses || 0),
        draft_courses: Number(row.draft_courses || 0),
        archived_courses: Number(row.archived_courses || 0)
    };
};

const getTeacherCourses = async (
    teacherId,
    { status = null, level = null, search = null, sort = 'newest', limit = 20, offset = 0 } = {},
    executor = pool
) => {
    const conditions = ['ci.teacher_id = ?', 'ci.removed_at IS NULL'];
    const params = [teacherId];

    if (status) {
        conditions.push('UPPER(c.status) = ?');
        params.push(status);
    }

    if (level) {
        conditions.push('cl.level = ?');
        params.push(level);
    }

    if (search) {
        const pattern = `%${escapeLikePattern(search)}%`;
        conditions.push("(c.course_name LIKE ? ESCAPE '\\\\' OR cl.level LIKE ? ESCAPE '\\\\')");
        params.push(pattern, pattern);
    }

    const orderBy =
        sort === 'name_asc'
            ? 'LOWER(c.course_name) ASC, c.course_id DESC'
            : sort === 'name_desc'
                ? 'LOWER(c.course_name) DESC, c.course_id DESC'
                : 'c.created_at DESC, c.course_id DESC';

    const whereClause = conditions.join(' AND ');

    const [countRows] = await executor.query(
        `SELECT COUNT(*) AS total
         FROM course_instructors ci
         INNER JOIN courses c ON c.course_id = ci.course_id
         LEFT JOIN course_levels cl ON cl.course_id = c.course_id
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
            ci.assigned_at,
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
            ) AS video_url
         FROM course_instructors ci
         INNER JOIN courses c ON c.course_id = ci.course_id
         LEFT JOIN course_levels cl ON cl.course_id = c.course_id
         LEFT JOIN course_categories cc ON cc.course_id = c.course_id
         WHERE ${whereClause}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`,
        [...params, Number(limit), Number(offset)]
    );

    return {
        items: rows,
        total: Number(countRows[0]?.total || 0)
    };
};

const getAdminDashboardStats = async (executor = pool) => {
    const [courseRows] = await executor.execute(
        `SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN UPPER(status) = 'PUBLISHED' THEN 1 ELSE 0 END) AS published,
            SUM(CASE WHEN UPPER(status) = 'DRAFT' THEN 1 ELSE 0 END) AS draft,
            SUM(CASE WHEN UPPER(status) = 'ARCHIVED' THEN 1 ELSE 0 END) AS archived
         FROM courses`
    );

    const [userRoleRows] = await executor.execute(
        `SELECT
            UPPER(r.role_name) AS role_name,
            COUNT(DISTINCT u.user_id) AS total,
            SUM(CASE WHEN LOWER(u.status) = 'active' THEN 1 ELSE 0 END) AS active,
            SUM(CASE WHEN LOWER(u.status) = 'inactive' THEN 1 ELSE 0 END) AS inactive,
            SUM(CASE WHEN LOWER(u.status) = 'suspended' THEN 1 ELSE 0 END) AS suspended
         FROM roles r
         LEFT JOIN user_roles ur ON ur.role_id = r.role_id
         LEFT JOIN users u ON u.user_id = ur.user_id
         WHERE UPPER(r.role_name) IN ('ADMIN', 'TEACHER', 'STUDENT')
         GROUP BY UPPER(r.role_name)`
    );

    const byRole = {
        ADMIN: { total: 0, active: 0, inactive: 0, suspended: 0 },
        TEACHER: { total: 0, active: 0, inactive: 0, suspended: 0 },
        STUDENT: { total: 0, active: 0, inactive: 0, suspended: 0 }
    };

    for (const row of userRoleRows) {
        if (byRole[row.role_name]) {
            byRole[row.role_name] = {
                total: Number(row.total || 0),
                active: Number(row.active || 0),
                inactive: Number(row.inactive || 0),
                suspended: Number(row.suspended || 0)
            };
        }
    }

    const courseRow = courseRows[0] || {};
    return {
        courses: {
            total: Number(courseRow.total || 0),
            published: Number(courseRow.published || 0),
            draft: Number(courseRow.draft || 0),
            archived: Number(courseRow.archived || 0)
        },
        students: byRole.STUDENT,
        teachers: byRole.TEACHER,
        admins: byRole.ADMIN
    };
};

const listCoursesForAdmin = async (
    { status = null, level = null, search = null, sort = 'newest', limit = 20, offset = 0 } = {},
    executor = pool
) => {
    const conditions = [];
    const params = [];

    if (status) {
        conditions.push('UPPER(c.status) = ?');
        params.push(status);
    }

    if (level) {
        conditions.push('cl.level = ?');
        params.push(level);
    }

    if (search) {
        const pattern = `%${escapeLikePattern(search)}%`;
        conditions.push("(c.course_name LIKE ? ESCAPE '\\\\' OR cl.level LIKE ? ESCAPE '\\\\')");
        params.push(pattern, pattern);
    }

    const orderBy =
        sort === 'name_asc'
            ? 'LOWER(c.course_name) ASC, c.course_id DESC'
            : sort === 'name_desc'
                ? 'LOWER(c.course_name) DESC, c.course_id DESC'
                : 'c.created_at DESC, c.course_id DESC';

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRows] = await executor.query(
        `SELECT COUNT(*) AS total
         FROM courses c
         LEFT JOIN course_levels cl ON cl.course_id = c.course_id
         ${whereClause}`,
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
            COUNT(DISTINCT CASE WHEN ci.removed_at IS NULL THEN ci.teacher_id END) AS instructor_count,
            GROUP_CONCAT(
                DISTINCT CASE WHEN ci.removed_at IS NULL THEN tu.name END
                ORDER BY tu.name ASC
                SEPARATOR ', '
            ) AS instructors
         FROM courses c
         LEFT JOIN course_levels cl ON cl.course_id = c.course_id
         LEFT JOIN course_categories cc ON cc.course_id = c.course_id
         LEFT JOIN course_instructors ci ON ci.course_id = c.course_id
         LEFT JOIN users tu ON tu.user_id = ci.teacher_id
         ${whereClause}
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
            ...row,
            instructor_count: Number(row.instructor_count || 0),
            instructors: row.instructors ? row.instructors.split(', ') : []
        })),
        total: Number(countRows[0]?.total || 0)
    };
};

const listUsersByRoleForAdmin = async (
    roleName,
    { status = null, search = null, limit = 20, offset = 0 } = {},
    executor = pool
) => {
    const normalizedRole = String(roleName).toUpperCase();
    const isTeacher = normalizedRole === 'TEACHER';

    const conditions = ['UPPER(r.role_name) = ?'];
    const params = [normalizedRole];

    if (status) {
        conditions.push('LOWER(u.status) = ?');
        params.push(status.toLowerCase());
    }

    if (search) {
        const pattern = `%${escapeLikePattern(search)}%`;
        conditions.push("(u.name LIKE ? ESCAPE '\\\\' OR u.email LIKE ? ESCAPE '\\\\')");
        params.push(pattern, pattern);
    }

    const whereClause = conditions.join(' AND ');

    const [countRows] = await executor.query(
        `SELECT COUNT(DISTINCT u.user_id) AS total
         FROM users u
         INNER JOIN user_roles ur ON ur.user_id = u.user_id
         INNER JOIN roles r ON r.role_id = ur.role_id
         WHERE ${whereClause}`,
        params
    );

    const teacherSelect = isTeacher
        ? `, tp.qualification, tp.biography,
           COUNT(DISTINCT CASE WHEN ci.removed_at IS NULL THEN ci.course_id END) AS course_count`
        : '';

    const teacherJoins = isTeacher
        ? `LEFT JOIN teacher_profiles tp ON tp.user_id = u.user_id
           LEFT JOIN course_instructors ci ON ci.teacher_id = u.user_id`
        : '';

    const teacherGroupBy = isTeacher
        ? `, tp.qualification, tp.biography`
        : '';

    const [rows] = await executor.query(
        `SELECT ${SAFE_USER_PROFILE_FIELDS}${teacherSelect}
         FROM users u
         INNER JOIN user_roles ur ON ur.user_id = u.user_id
         INNER JOIN roles r ON r.role_id = ur.role_id
         ${teacherJoins}
         WHERE ${whereClause}
         GROUP BY
            u.user_id,
            u.name,
            u.email,
            u.phone,
            u.profile_picture,
            u.status,
            u.email_verified_at,
            u.phone_verified_at,
            u.created_at,
            u.updated_at${teacherGroupBy}
         ORDER BY u.created_at DESC, u.user_id DESC
         LIMIT ? OFFSET ?`,
        [...params, Number(limit), Number(offset)]
    );

    return {
        items: isTeacher
            ? rows.map((row) => ({
                  ...row,
                  course_count: Number(row.course_count || 0)
              }))
            : rows,
        total: Number(countRows[0]?.total || 0)
    };
};

const ensureRoleExists = async (roleName, connection) => {
    const normalizedRole = String(roleName).trim().toUpperCase();

    const [existing] = await connection.execute(
        `SELECT role_id, role_name
         FROM roles
         WHERE UPPER(role_name) = ?
         LIMIT 1`,
        [normalizedRole]
    );

    if (existing.length > 0) {
        return existing[0].role_id;
    }

    await connection.execute(
        `INSERT IGNORE INTO roles (role_name) VALUES (?)`,
        [normalizedRole]
    );

    const [created] = await connection.execute(
        `SELECT role_id
         FROM roles
         WHERE UPPER(role_name) = ?
         LIMIT 1`,
        [normalizedRole]
    );

    if (!created[0]) {
        throw new Error(`Failed to resolve role: ${normalizedRole}`);
    }

    return created[0].role_id;
};

const findUserByEmailSimple = async (email, connection = pool) => {
    const [rows] = await connection.execute(
        `SELECT user_id, email, status
         FROM users
         WHERE email = ?
         LIMIT 1`,
        [email]
    );

    return rows[0] ?? null;
};

const findUserForUpdateWithRoles = async (userId, connection) => {
    const [userRows] = await connection.execute(
        `SELECT user_id, name, email, status, token_version
         FROM users
         WHERE user_id = ?
         LIMIT 1
         FOR UPDATE`,
        [userId]
    );

    if (userRows.length === 0) {
        return null;
    }

    const [roleRows] = await connection.execute(
        `SELECT UPPER(r.role_name) AS role_name
         FROM user_roles ur
         INNER JOIN roles r ON r.role_id = ur.role_id
         WHERE ur.user_id = ?`,
        [userId]
    );

    return {
        ...userRows[0],
        roles: [...new Set(roleRows.map((row) => row.role_name).filter(Boolean))]
    };
};

const insertVerifiedUserAccount = async (userData, connection) => {
    const [result] = await connection.execute(
        `INSERT INTO users
         (name, email, password_hash, phone, profile_picture, status, email_verified_at)
         VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
        [
            userData.name,
            userData.email,
            userData.password_hash,
            userData.phone ?? null,
            userData.profile_picture ?? null,
            userData.status ?? 'active'
        ]
    );

    return result.insertId;
};

const assignUserRole = async (userId, roleId, connection) => {
    await connection.execute(
        `INSERT IGNORE INTO user_roles (user_id, role_id)
         VALUES (?, ?)`,
        [userId, roleId]
    );
};

const replaceUserRole = async (userId, roleId, connection) => {
    await connection.execute(
        `DELETE FROM user_roles WHERE user_id = ?`,
        [userId]
    );
    await connection.execute(
        `INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)`,
        [userId, roleId]
    );
    await connection.execute(
        `UPDATE users SET token_version = token_version + 1 WHERE user_id = ?`,
        [userId]
    );
};

const upsertTeacherProfile = async (
    userId,
    { qualification = null, biography = null } = {},
    connection
) => {
    await connection.execute(
        `INSERT INTO teacher_profiles (user_id, qualification, biography)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
            qualification = VALUES(qualification),
            biography = VALUES(biography)`,
        [userId, qualification, biography]
    );
};

const updateUserAccessStatus = async (userId, status, revokeTokens, connection) => {
    const sql = revokeTokens
        ? `UPDATE users
           SET status = ?,
               token_version = token_version + 1
           WHERE user_id = ?`
        : `UPDATE users
           SET status = ?
           WHERE user_id = ?`;

    const [result] = await connection.execute(sql, [status, userId]);
    return result.affectedRows;
};

const createAuditLog = async (
    { userId, action, entityType, entityId, oldValue = null, newValue = null, ipAddress = null },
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
            entityType,
            String(entityId),
            oldValue === null ? null : JSON.stringify(oldValue),
            newValue === null ? null : JSON.stringify(newValue),
            normalizedIp
        ]
    );
};

module.exports = {
    getUserProfileWithDetails,
    getTeacherCourseStats,
    getTeacherCourses,
    getAdminDashboardStats,
    listCoursesForAdmin,
    listUsersByRoleForAdmin,
    ensureRoleExists,
    findUserByEmailSimple,
    findUserForUpdateWithRoles,
    insertVerifiedUserAccount,
    assignUserRole,
    replaceUserRole,
    upsertTeacherProfile,
    updateUserAccessStatus,
    createAuditLog
};
