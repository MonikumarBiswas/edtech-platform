/**
 * Self-contained test suite for the unified Dashboard & Admin module.
 * Uses Node's built-in test runner and in-memory stubs (no live DB required).
 *
 * Run:
 *   node --test test-dashboard-module.js
 */

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');

// Configure deterministic env vars before loading app/db
process.env.DATABASE_HOST = process.env.DATABASE_HOST || '127.0.0.1';
process.env.DATABASE_USER = process.env.DATABASE_USER || 'test_user';
process.env.DATABASE_NAME = process.env.DATABASE_NAME || 'edutech_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-for-dashboard-suite';
process.env.EMAIL_USER = process.env.EMAIL_USER || 'test@edtech.test';
process.env.EMAIL_APP_PASSWORD = process.env.EMAIL_APP_PASSWORD || 'test-app-password';

const express = require('express');
const { pool } = require('./config/db');
const { dashboardRoutes, adminRoutes } = require('./routes/dashboard.routes');

const app = express();
app.use(express.json({ limit: '10kb' }));
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/admin', adminRoutes);
app.use((err, req, res, next) => {
    const statusCode = Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode <= 599
        ? err.statusCode
        : 500;
    res.status(statusCode).json({
        success: false,
        message: statusCode === 500 ? 'Internal server error.' : err.message
    });
});

// In-memory state reset before each test
let dbState;
let server;

const makeToken = (userId, tokenVersion = 0) =>
    jwt.sign(
        { sub: String(userId), token_version: tokenVersion },
        process.env.JWT_SECRET,
        { algorithm: 'HS256', expiresIn: '1h' }
    );

const request = (method, path, { token = null, body = null } = {}) =>
    new Promise((resolve, reject) => {
        const addr = server.address();
        const payload = body !== null ? JSON.stringify(body) : null;
        const headers = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        if (payload !== null) {
            headers['Content-Type'] = 'application/json';
            headers['Content-Length'] = Buffer.byteLength(payload);
        }

        const req = http.request(
            { hostname: '127.0.0.1', port: addr.port, path, method, headers },
            (res) => {
                let raw = '';
                res.on('data', (chunk) => { raw += chunk; });
                res.on('end', () => {
                    try {
                        resolve({ status: res.statusCode, body: JSON.parse(raw) });
                    } catch {
                        resolve({ status: res.statusCode, body: raw });
                    }
                });
            }
        );
        req.on('error', reject);
        if (payload !== null) req.write(payload);
        req.end();
    });

const makeFakeConnection = () => ({
    beginTransaction: async () => {},
    commit: async () => { dbState.committed = true; },
    rollback: async () => { dbState.rolledBack = true; },
    release: () => { dbState.released = true; },
    execute: async (sql, params) => {
        const normalized = sql.replace(/\s+/g, ' ').trim();

        // ensureRoleExists SELECT
        if (normalized.startsWith('SELECT role_id, role_name FROM roles')) {
            const roleName = params[0];
            const found = dbState.roles.find((r) => r.role_name === roleName);
            return [found ? [found] : []];
        }
        if (normalized.startsWith('INSERT IGNORE INTO roles')) {
            const roleName = params[0];
            if (!dbState.roles.find((r) => r.role_name === roleName)) {
                dbState.roles.push({ role_id: dbState.roles.length + 1, role_name: roleName });
            }
            return [{ affectedRows: 1 }];
        }
        if (normalized.startsWith('SELECT role_id FROM roles')) {
            const found = dbState.roles.find((r) => r.role_name === params[0]);
            return [found ? [{ role_id: found.role_id }] : []];
        }

        // insertVerifiedUserAccount
        if (normalized.startsWith('INSERT INTO users')) {
            const [name, email, password_hash, phone, profile_picture, status] = params;
            if (dbState.users.some((u) => u.email === email)) {
                const err = new Error('Duplicate entry');
                err.code = 'ER_DUP_ENTRY';
                throw err;
            }
            const user_id = dbState.nextUserId++;
            const user = {
                user_id,
                name,
                email,
                password_hash,
                phone,
                profile_picture,
                status,
                email_verified_at: '2026-12-23T00:00:00.000Z',
                phone_verified_at: null,
                token_version: 0,
                created_at: '2026-12-23T00:00:00.000Z',
                updated_at: '2026-12-23T00:00:00.000Z',
                roles: []
            };
            dbState.users.push(user);
            return [{ insertId: user_id }];
        }

        // assignUserRole
        if (normalized.startsWith('INSERT IGNORE INTO user_roles')) {
            const [userId, roleId] = params;
            const user = dbState.users.find((u) => u.user_id === userId);
            const role = dbState.roles.find((r) => r.role_id === roleId);
            if (user && role && !user.roles.includes(role.role_name)) {
                user.roles.push(role.role_name);
            }
            return [{ affectedRows: 1 }];
        }

        // upsertTeacherProfile
        if (normalized.startsWith('INSERT INTO teacher_profiles')) {
            const [userId, qualification, biography] = params;
            dbState.teacherProfiles.set(userId, { qualification, biography });
            return [{ affectedRows: 1 }];
        }

        // getUserProfileWithDetails
        if (normalized.includes('FROM users u LEFT JOIN teacher_profiles tp')) {
            const user = dbState.users.find((u) => u.user_id === params[0]);
            if (!user) return [[]];
            const tp = dbState.teacherProfiles.get(user.user_id) || {};
            const { password_hash, token_version, roles, ...safe } = user;
            return [[{
                ...safe,
                qualification: tp.qualification ?? null,
                biography: tp.biography ?? null
            }]];
        }

        // findUserForUpdateWithRoles
        if (normalized.startsWith('SELECT user_id, name, email, status, token_version FROM users')) {
            const user = dbState.users.find((u) => u.user_id === params[0]);
            return [user ? [user] : []];
        }
        if (normalized.includes('FROM user_roles ur INNER JOIN roles r')) {
            const user = dbState.users.find((u) => u.user_id === params[0]);
            return [(user?.roles || []).map((role_name) => ({ role_name }))];
        }

        // updateUserAccessStatus
        if (normalized.startsWith('UPDATE users SET status = ?')) {
            const [status, userId] = params;
            const user = dbState.users.find((u) => u.user_id === userId);
            if (!user) return [{ affectedRows: 0 }];
            user.status = status;
            if (normalized.includes('token_version = token_version + 1')) {
                user.token_version += 1;
            }
            return [{ affectedRows: 1 }];
        }

        // findCourseByIdForUpdate
        if (normalized.includes('FROM courses c LEFT JOIN course_levels cl') && normalized.includes('WHERE c.course_id = ?')) {
            const course = dbState.courses.find((c) => c.course_id === params[0]);
            return [course ? [{ ...course }] : []];
        }

        // updateCourseById
        if (normalized.startsWith('UPDATE courses SET status = ?')) {
            const [status, courseId] = params;
            const course = dbState.courses.find((c) => c.course_id === courseId);
            if (!course) return [{ affectedRows: 0 }];
            course.status = status;
            return [{ affectedRows: 1 }];
        }

        // createAuditLog
        if (normalized.startsWith('INSERT INTO audit_logs')) {
            dbState.auditLogs.push({
                user_id: params[0],
                action: params[1],
                entity_type: params[2],
                entity_id: params[3],
                old_value: params[4] ? JSON.parse(params[4]) : null,
                new_value: params[5] ? JSON.parse(params[5]) : null,
                ip_address: params[6]
            });
            return [{ insertId: dbState.auditLogs.length }];
        }

        throw new Error(`Unhandled mocked SQL: ${normalized}`);
    }
});

const resetDbState = () => {
    dbState = {
        nextUserId: 10,
        committed: false,
        rolledBack: false,
        released: false,
        roles: [
            { role_id: 1, role_name: 'ADMIN' },
            { role_id: 2, role_name: 'TEACHER' },
            { role_id: 3, role_name: 'STUDENT' }
        ],
        users: [
            {
                user_id: 1,
                name: 'Root Admin',
                email: 'admin@edtech.test',
                password_hash: 'hashed-secret',
                phone: '01700000001',
                profile_picture: null,
                status: 'active',
                email_verified_at: '2026-12-23T00:00:00.000Z',
                phone_verified_at: null,
                token_version: 0,
                created_at: '2026-12-20T00:00:00.000Z',
                updated_at: '2026-12-20T00:00:00.000Z',
                roles: ['ADMIN']
            },
            {
                user_id: 2,
                name: 'Teacher Alice',
                email: 'alice@edtech.test',
                password_hash: 'hashed-secret',
                phone: '01700000002',
                profile_picture: null,
                status: 'active',
                email_verified_at: '2026-12-23T00:00:00.000Z',
                phone_verified_at: null,
                token_version: 0,
                created_at: '2026-12-21T00:00:00.000Z',
                updated_at: '2026-12-21T00:00:00.000Z',
                roles: ['TEACHER']
            },
            {
                user_id: 3,
                name: 'Student Bob',
                email: 'bob@edtech.test',
                password_hash: 'hashed-secret',
                phone: '01700000003',
                profile_picture: null,
                status: 'active',
                email_verified_at: '2026-12-23T00:00:00.000Z',
                phone_verified_at: null,
                token_version: 0,
                created_at: '2026-12-22T00:00:00.000Z',
                updated_at: '2026-12-22T00:00:00.000Z',
                roles: ['STUDENT']
            },
            {
                user_id: 4,
                name: 'No Role User',
                email: 'norole@edtech.test',
                password_hash: 'hashed-secret',
                phone: null,
                profile_picture: null,
                status: 'active',
                email_verified_at: '2026-12-23T00:00:00.000Z',
                phone_verified_at: null,
                token_version: 0,
                created_at: '2026-12-22T00:00:00.000Z',
                updated_at: '2026-12-22T00:00:00.000Z',
                roles: []
            }
        ],
        teacherProfiles: new Map([
            [2, { qualification: 'MSc CS', biography: 'Backend instructor' }]
        ]),
        courses: [
            {
                course_id: 101,
                course_name: 'Node.js Mastery',
                description: 'Backend course',
                syllabus: 'Express, MySQL',
                duration: '8 weeks',
                price: '49.99',
                status: 'PUBLISHED',
                teacher_id: 2,
                removed_at: null,
                created_at: '2026-12-21T00:00:00.000Z',
                updated_at: '2026-12-21T00:00:00.000Z'
            },
            {
                course_id: 102,
                course_name: 'React Basics',
                description: 'Frontend course',
                syllabus: 'Hooks, State',
                duration: '6 weeks',
                price: '39.99',
                status: 'DRAFT',
                teacher_id: 99, // another teacher
                removed_at: null,
                created_at: '2026-12-22T00:00:00.000Z',
                updated_at: '2026-12-22T00:00:00.000Z'
            }
        ],
        auditLogs: []
    };
};

// Keep originals for clean teardown
const originals = {
    getConnection: pool.getConnection,
    execute: pool.execute,
    query: pool.query
};

before(async () => {
    resetDbState();

    // Stub pool.getConnection and pool.execute/query so auth middleware, role middleware,
    // course.model, and dashboard.model all run their REAL SQL-calling functions against dbState.
    pool.getConnection = async () => makeFakeConnection();

    pool.execute = async (sql, params) => {
        const normalized = sql.replace(/\s+/g, ' ').trim();

        // authenticateUser -> findUserByIdForAuth
        if (normalized.startsWith('SELECT user_id, email, name, status, email_verified_at, token_version FROM users')) {
            const user = dbState.users.find((u) => u.user_id === params[0]);
            if (!user) return [[]];
            return [[{
                user_id: user.user_id,
                email: user.email,
                name: user.name,
                status: user.status,
                email_verified_at: user.email_verified_at,
                token_version: user.token_version
            }]];
        }

        // course.model -> findUserAuthContext
        if (normalized.startsWith('SELECT u.user_id, u.status, r.role_name FROM users u')) {
            const user = dbState.users.find((u) => u.user_id === params[0]);
            if (!user) return [[]];
            if (user.roles.length === 0) {
                return [[{ user_id: user.user_id, status: user.status, role_name: null }]];
            }
            return [user.roles.map((role_name) => ({
                user_id: user.user_id,
                status: user.status,
                role_name
            }))];
        }

        // dashboard.model -> getUserProfileWithDetails
        if (normalized.includes('FROM users u LEFT JOIN teacher_profiles tp')) {
            const user = dbState.users.find((u) => u.user_id === params[0]);
            if (!user) return [[]];
            const tp = dbState.teacherProfiles.get(user.user_id) || {};
            const { password_hash, token_version, roles, ...safe } = user;
            return [[{
                ...safe,
                qualification: tp.qualification ?? null,
                biography: tp.biography ?? null
            }]];
        }

        // dashboard.model -> getTeacherCourseStats
        if (normalized.includes('SUM(CASE WHEN UPPER(c.status) = \'PUBLISHED\'') && normalized.includes('ci.teacher_id = ?')) {
            const mine = dbState.courses.filter((c) => c.teacher_id === params[0] && !c.removed_at);
            return [[{
                total_courses: mine.length,
                published_courses: mine.filter((c) => c.status === 'PUBLISHED').length,
                draft_courses: mine.filter((c) => c.status === 'DRAFT').length,
                archived_courses: mine.filter((c) => c.status === 'ARCHIVED').length
            }]];
        }

        // dashboard.model -> getAdminDashboardStats (courses)
        if (normalized.includes('FROM courses') && normalized.includes('SUM(CASE WHEN UPPER(status)')) {
            return [[{
                total: dbState.courses.length,
                published: dbState.courses.filter((c) => c.status === 'PUBLISHED').length,
                draft: dbState.courses.filter((c) => c.status === 'DRAFT').length,
                archived: dbState.courses.filter((c) => c.status === 'ARCHIVED').length
            }]];
        }

        // dashboard.model -> getAdminDashboardStats (roles)
        if (normalized.includes('FROM roles r LEFT JOIN user_roles ur')) {
            return [['ADMIN', 'TEACHER', 'STUDENT'].map((role) => {
                const members = dbState.users.filter((u) => u.roles.includes(role));
                return {
                    role_name: role,
                    total: members.length,
                    active: members.filter((u) => u.status === 'active').length,
                    inactive: members.filter((u) => u.status === 'inactive').length,
                    suspended: members.filter((u) => u.status === 'suspended').length
                };
            })];
        }

        // dashboard.model -> findUserByEmailSimple
        if (normalized.startsWith('SELECT user_id, email, status FROM users WHERE email = ?')) {
            const user = dbState.users.find((u) => u.email === params[0]);
            return [user ? [{ user_id: user.user_id, email: user.email, status: user.status }] : []];
        }

        throw new Error(`Unhandled mocked execute SQL: ${normalized}`);
    };

    pool.query = async (sql, params) => {
        const normalized = sql.replace(/\s+/g, ' ').trim();

        // Teacher courses count
        if (normalized.startsWith('SELECT COUNT(*) AS total FROM course_instructors ci')) {
            const teacherId = params[0];
            const items = dbState.courses.filter((c) => c.teacher_id === teacherId && !c.removed_at);
            return [[{ total: items.length }]];
        }

        // Teacher courses list
        if (normalized.includes('FROM course_instructors ci INNER JOIN courses c')) {
            const teacherId = params[0];
            const items = dbState.courses
                .filter((c) => c.teacher_id === teacherId && !c.removed_at)
                .map(({ teacher_id, removed_at, ...c }) => ({
                    ...c,
                    assigned_at: '2026-12-21T00:00:00.000Z'
                }));
            return [items];
        }

        // Admin courses count
        if (normalized.startsWith('SELECT COUNT(*) AS total FROM courses c')) {
            return [[{ total: dbState.courses.length }]];
        }

        // Admin courses list
        if (normalized.includes('FROM courses c LEFT JOIN course_levels cl ON cl.course_id = c.course_id LEFT JOIN course_categories cc ON cc.course_id = c.course_id LEFT JOIN course_instructors ci')) {
            const items = dbState.courses.map(({ teacher_id, removed_at, ...c }) => {
                const instructor = dbState.users.find((u) => u.user_id === teacher_id);
                return {
                    ...c,
                    instructor_count: instructor && !removed_at ? 1 : 0,
                    instructors: instructor && !removed_at ? instructor.name : null
                };
            });
            return [items];
        }

        // Admin users by role count
        if (normalized.startsWith('SELECT COUNT(DISTINCT u.user_id) AS total FROM users u')) {
            const roleName = params[0];
            const items = dbState.users.filter((u) => u.roles.includes(roleName));
            return [[{ total: items.length }]];
        }

        // Admin users by role list
        if (normalized.includes('INNER JOIN user_roles ur ON ur.user_id = u.user_id')) {
            const roleName = params[0];
            const items = dbState.users
                .filter((u) => u.roles.includes(roleName))
                .map((u) => {
                    const { password_hash, token_version, roles, ...safe } = u;
                    if (roleName === 'TEACHER') {
                        const tp = dbState.teacherProfiles.get(u.user_id) || {};
                        const course_count = dbState.courses.filter(
                            (c) => c.teacher_id === u.user_id && !c.removed_at
                        ).length;
                        return {
                            ...safe,
                            qualification: tp.qualification ?? null,
                            biography: tp.biography ?? null,
                            course_count
                        };
                    }
                    return safe;
                });
            return [items];
        }

        throw new Error(`Unhandled mocked query SQL: ${normalized}`);
    };

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
});

after(async () => {
    pool.getConnection = originals.getConnection;
    pool.execute = originals.execute;
    pool.query = originals.query;
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
});

beforeEach(() => {
    resetDbState();
});

describe('Unified GET /api/dashboard', () => {
    it('returns 401 when unauthenticated', async () => {
        const res = await request('GET', '/api/dashboard');
        assert.equal(res.status, 401);
        assert.equal(res.body.success, false);
    });

    it('returns STUDENT basic profile only (no password_hash, no courses/admin data)', async () => {
        const res = await request('GET', '/api/dashboard', { token: makeToken(3) });
        assert.equal(res.status, 200);
        assert.equal(res.body.data.role, 'STUDENT');
        assert.deepEqual(res.body.data.roles, ['STUDENT']);
        assert.equal(res.body.data.profile.email, 'bob@edtech.test');
        assert.equal(res.body.data.profile.password_hash, undefined);
        assert.equal(res.body.data.courses, undefined);
        assert.equal(res.body.data.students, undefined);
    });

    it('returns TEACHER profile + ONLY his own assigned courses', async () => {
        const res = await request('GET', '/api/dashboard', { token: makeToken(2) });
        assert.equal(res.status, 200);
        assert.equal(res.body.data.role, 'TEACHER');
        assert.equal(res.body.data.profile.qualification, 'MSc CS');
        assert.equal(res.body.data.courses.items.length, 1);
        assert.equal(res.body.data.courses.items[0].course_id, 101);
        assert.equal(res.body.data.stats.total_courses, 1);
    });

    it('returns ADMIN dashboard with stats, all courses, all students, and all teachers', async () => {
        const res = await request('GET', '/api/dashboard', { token: makeToken(1) });
        assert.equal(res.status, 200);
        assert.equal(res.body.data.role, 'ADMIN');
        assert.equal(res.body.data.stats.courses.total, 2);
        assert.equal(res.body.data.courses.items.length, 2);
        assert.equal(res.body.data.students.items.length, 1);
        assert.equal(res.body.data.teachers.items.length, 1);
    });

    it('returns 403 when user has no assigned role', async () => {
        const res = await request('GET', '/api/dashboard', { token: makeToken(4) });
        assert.equal(res.status, 403);
    });
});

describe('Admin-only authorization & provisioning', () => {
    it('blocks students and teachers from /api/admin/* endpoints', async () => {
        const studentRes = await request('GET', '/api/admin/students', { token: makeToken(3) });
        assert.equal(studentRes.status, 403);

        const teacherRes = await request('POST', '/api/admin/teachers', {
            token: makeToken(2),
            body: { name: 'X', email: 'x@edtech.test', password: 'Password123!' }
        });
        assert.equal(teacherRes.status, 403);
    });

    it('allows admin to sign up a teacher with teacher_profiles and audit log', async () => {
        const res = await request('POST', '/api/admin/teachers', {
            token: makeToken(1),
            body: {
                name: 'New Teacher',
                email: 'NEW.TEACHER@edtech.test',
                password: 'StrongPassword123!',
                phone: '01711112222',
                qualification: 'PhD Math',
                biography: 'Mathematics professor'
            }
        });

        assert.equal(res.status, 201);
        assert.equal(res.body.data.email, 'new.teacher@edtech.test');
        assert.deepEqual(res.body.data.roles, ['TEACHER']);
        assert.equal(res.body.data.qualification, 'PhD Math');
        assert.equal(res.body.data.password_hash, undefined);
        assert.equal(dbState.committed, true);
        assert.equal(dbState.auditLogs.length, 1);
        assert.equal(dbState.auditLogs[0].action, 'TEACHER_CREATED');
        assert.equal(dbState.auditLogs[0].new_value.password, undefined);
    });

    it('allows existing admin to add another admin', async () => {
        const res = await request('POST', '/api/admin/admins', {
            token: makeToken(1),
            body: {
                name: 'Second Admin',
                email: 'admin2@edtech.test',
                password: 'StrongPassword123!'
            }
        });

        assert.equal(res.status, 201);
        assert.deepEqual(res.body.data.roles, ['ADMIN']);
        assert.equal(res.body.data.password_hash, undefined);
        assert.equal(dbState.auditLogs[0].action, 'ADMIN_CREATED');
    });

    it('rejects duplicate email and unexpected fields (e.g. role injection)', async () => {
        const dupRes = await request('POST', '/api/admin/teachers', {
            token: makeToken(1),
            body: {
                name: 'Dup',
                email: 'alice@edtech.test',
                password: 'StrongPassword123!'
            }
        });
        assert.equal(dupRes.status, 409);

        const injectRes = await request('POST', '/api/admin/teachers', {
            token: makeToken(1),
            body: {
                name: 'Injected',
                email: 'inj@edtech.test',
                password: 'StrongPassword123!',
                role: 'ADMIN'
            }
        });
        assert.equal(injectRes.status, 400);
    });
});

describe('Admin access control & course status control', () => {
    it('denying student access sets status=suspended and bumps token_version (revoking JWT)', async () => {
        const res = await request('PATCH', '/api/admin/users/3/access', {
            token: makeToken(1),
            body: { status: 'suspended' }
        });

        assert.equal(res.status, 200);
        assert.equal(res.body.data.status, 'suspended');
        assert.equal(res.body.data.tokens_revoked, true);

        const bob = dbState.users.find((u) => u.user_id === 3);
        assert.equal(bob.token_version, 1);

        // Old token is now rejected by authenticateUser
        const afterRes = await request('GET', '/api/dashboard', { token: makeToken(3, 0) });
        assert.equal(afterRes.status, 403);
    });

    it('prevents admin from locking themselves out or modifying another admin via access route', async () => {
        const selfRes = await request('PATCH', '/api/admin/users/1/access', {
            token: makeToken(1),
            body: { status: 'suspended' }
        });
        assert.equal(selfRes.status, 400);

        // Create second admin
        const created = await request('POST', '/api/admin/admins', {
            token: makeToken(1),
            body: { name: 'Admin 2', email: 'a2@edtech.test', password: 'StrongPassword123!' }
        });
        const otherAdminId = created.body.data.user_id;

        const otherRes = await request('PATCH', `/api/admin/users/${otherAdminId}/access`, {
            token: makeToken(1),
            body: { status: 'inactive' }
        });
        assert.equal(otherRes.status, 403);
    });

    it('validates INT IDs and rejects BIGINT overflow', async () => {
        const res = await request('PATCH', '/api/admin/users/999999999999/access', {
            token: makeToken(1),
            body: { status: 'suspended' }
        });
        assert.equal(res.status, 400);
    });

    it('allows admin to update course status and logs audit entry', async () => {
        const res = await request('PATCH', '/api/admin/courses/102/status', {
            token: makeToken(1),
            body: { status: 'published' }
        });

        assert.equal(res.status, 200);
        assert.equal(res.body.data.status, 'PUBLISHED');
        assert.equal(dbState.auditLogs[0].action, 'COURSE_STATUS_UPDATED');
        assert.deepEqual(dbState.auditLogs[0].old_value, { status: 'DRAFT' });
        assert.deepEqual(dbState.auditLogs[0].new_value, { status: 'PUBLISHED' });
    });
});
