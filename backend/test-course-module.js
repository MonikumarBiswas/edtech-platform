// Test suite for the Course Update module (TE-04).
// Reuses the existing authenticateUser middleware, app.js, config/db.js, and edutech_db tables.
// Run with environment variables set (via backend/.env or CLI):
//   node test-course-module.js

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');

const envPath = path.resolve(__dirname, '.env');
dotenv.config({ path: envPath });

const REQUIRED_ENV_VARS = [
    'DATABASE_HOST',
    'DATABASE_USER',
    'DATABASE_PASSWORD',
    'DATABASE_NAME',
    'JWT_SECRET'
];

const missingEnvVars = REQUIRED_ENV_VARS.filter(
    (key) => process.env[key] === undefined || process.env[key] === ''
);

if (missingEnvVars.length > 0) {
    const fileExists = fs.existsSync(envPath);
    const fileSize = fileExists ? fs.statSync(envPath).size : 0;
    console.error(`Missing environment variable(s): ${missingEnvVars.join(', ')}`);
    console.error(`Checked .env path: ${envPath} (exists: ${fileExists}, size: ${fileSize} bytes)`);
    if (fileExists && fileSize <= 2) {
        console.error(
            'backend/.env is empty on disk. If you edited it in your editor, save the file (Ctrl+S) and re-run this test.'
        );
    }
    process.exit(1);
}

const app = require('./app');
const { pool } = require('./config/db');
const courseModel = require('./models/course.model');
const courseService = require('./services/course.service');

const makeToken = (payload, options = {}) =>
    jwt.sign(
        {
            ...payload,
            sub: payload.sub ?? String(payload.user_id),
            token_version: payload.token_version ?? 1
        },
        process.env.JWT_SECRET,
        {
            expiresIn: options.expiresIn || '1h',
            algorithm: 'HS256'
        }
    );

const request = (server, method, path, { headers = {}, rawBody = null, json = null } = {}) =>
    new Promise((resolve, reject) => {
        const address = server.address();
        const bodyString = rawBody !== null ? rawBody : json !== null ? JSON.stringify(json) : null;

        const reqHeaders = { ...headers };
        if (bodyString !== null && !reqHeaders['Content-Type']) {
            reqHeaders['Content-Type'] = 'application/json';
        }
        if (bodyString !== null) {
            reqHeaders['Content-Length'] = Buffer.byteLength(bodyString);
        }

        const req = http.request(
            {
                hostname: '127.0.0.1',
                port: address.port,
                path,
                method,
                headers: reqHeaders
            },
            (res) => {
                let data = '';
                res.setEncoding('utf8');
                res.on('data', (chunk) => {
                    data += chunk;
                });
                res.on('end', () => {
                    let parsed = null;
                    try {
                        parsed = JSON.parse(data);
                    } catch {
                        parsed = null;
                    }
                    resolve({
                        status: res.statusCode,
                        headers: res.headers,
                        text: data,
                        body: parsed
                    });
                });
            }
        );

        req.on('error', reject);
        if (bodyString !== null) {
            req.write(bodyString);
        }
        req.end();
    });

const runTests = async () => {
    let server;
    const roleIds = {};
    const createdUserIds = [];
    const createdCourseIds = [];
    const users = {};
    let passed = 0;
    let failed = 0;

    const test = async (name, fn) => {
        try {
            await fn();
            passed += 1;
            console.log(`PASS  ${name}`);
        } catch (error) {
            failed += 1;
            console.error(`FAIL  ${name}`);
            console.error(`      ${error.message}`);
        }
    };

    const createTestUser = async (tag, roleName, status = 'ACTIVE') => {
        const email = `course_test_${tag}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@test.local`;
        const [result] = await pool.execute(
            `INSERT INTO users (email, name, password_hash, status)
             VALUES (?, ?, ?, ?)`,
            [email, `Test ${tag}`, 'test_hash_not_for_login', status]
        );
        const userId = result.insertId;
        createdUserIds.push(userId);

        if (roleName) {
            await pool.execute(
                `INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)`,
                [userId, roleIds[roleName]]
            );
        }

        return {
            user_id: userId,
            email,
            token: makeToken({ user_id: userId, email })
        };
    };

    try {
        // Verify roles exist in edutech_db
        const [roles] = await pool.execute('SELECT role_id, role_name FROM roles');
        for (const row of roles) {
            roleIds[row.role_name.toUpperCase()] = row.role_id;
        }
        assert.ok(roleIds.ADMIN && roleIds.TEACHER && roleIds.STUDENT, 'Required roles must exist in roles table');

        // Seed isolated test users
        users.admin = await createTestUser('admin', 'ADMIN');
        users.ownerTeacher = await createTestUser('owner', 'TEACHER');
        users.otherTeacher = await createTestUser('other', 'TEACHER');
        users.removedTeacher = await createTestUser('removed', 'TEACHER');
        users.inactiveTeacher = await createTestUser('inactive', 'TEACHER', 'SUSPENDED');
        users.student = await createTestUser('student', 'STUDENT');
        users.noRole = await createTestUser('norole', null);

        // Seed test course matching the courses table schema
        const [courseRes] = await pool.execute(
            `INSERT INTO courses (course_name, description, syllabus, duration, price, status)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                'Initial Biology 101',
                'Introductory cell biology',
                'Week 1: Cells\nWeek 2: Genetics',
                '6 weeks',
                '29.99',
                'DRAFT'
            ]
        );
        const testCourseId = courseRes.insertId;
        createdCourseIds.push(testCourseId);

        const [initialRows] = await pool.execute(
            'SELECT created_at, updated_at FROM courses WHERE course_id = ?',
            [testCourseId]
        );
        const initialCreatedAt = new Date(initialRows[0].created_at).getTime();
        const initialUpdatedAt = new Date(initialRows[0].updated_at).getTime();

        // Assign active ownerTeacher, inactiveTeacher, and removedTeacher
        await pool.execute(
            `INSERT INTO course_instructors (course_id, teacher_id, removed_at)
             VALUES (?, ?, NULL), (?, ?, NULL), (?, ?, CURRENT_TIMESTAMP)`,
            [
                testCourseId,
                users.ownerTeacher.user_id,
                testCourseId,
                users.inactiveTeacher.user_id,
                testCourseId,
                users.removedTeacher.user_id
            ]
        );

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });

        // 1. Existing teammate route check
        await test('preserves existing GET / route', async () => {
            const res = await request(server, 'GET', '/');
            assert.equal(res.status, 200);
            assert.equal(res.body.success, true);
            assert.equal(res.body.message, 'LMS Backend is running!');
        });

        // 2. Model layer check
        await test('courseModel.findCourseById returns seeded course', async () => {
            const course = await courseModel.findCourseById(testCourseId);
            assert.ok(course);
            assert.equal(course.course_name, 'Initial Biology 101');
            assert.equal(course.price, '29.99');
            assert.equal(course.status, 'DRAFT');
        });

        await test('courseModel.isActiveCourseInstructor respects removed_at', async () => {
            assert.equal(await courseModel.isActiveCourseInstructor(testCourseId, users.ownerTeacher.user_id), true);
            assert.equal(await courseModel.isActiveCourseInstructor(testCourseId, users.otherTeacher.user_id), false);
            assert.equal(await courseModel.isActiveCourseInstructor(testCourseId, users.removedTeacher.user_id), false);
        });

        // 3. Reused auth middleware checks
        await test('returns 401 when Authorization header is missing', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                json: { course_name: 'No Auth' }
            });
            assert.equal(res.status, 401);
            assert.equal(res.body.success, false);
        });

        await test('returns 401 when JWT token is invalid', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: 'Bearer not.a.valid.jwt' },
                json: { course_name: 'Invalid JWT' }
            });
            assert.equal(res.status, 401);
            assert.equal(res.body.success, false);
        });

        await test('returns 401 when JWT token is expired', async () => {
            const expired = makeToken(
                { user_id: users.ownerTeacher.user_id, email: users.ownerTeacher.email },
                { expiresIn: '-10s' }
            );
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${expired}` },
                json: { course_name: 'Expired JWT' }
            });
            assert.equal(res.status, 401);
            assert.equal(res.body.success, false);
        });

        await test('returns 401 when JWT user_id is invalid', async () => {
            const badToken = makeToken({ user_id: 'invalid', email: 'bad@test.local' });
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${badToken}` },
                json: { course_name: 'Bad Payload' }
            });
            assert.equal(res.status, 401);
            assert.equal(res.body.success, false);
        });

        await test('returns 401 when authenticated user does not exist', async () => {
            const ghostToken = makeToken({ user_id: 999999999, email: 'ghost@test.local' });
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${ghostToken}` },
                json: { course_name: 'Ghost User' }
            });
            assert.equal(res.status, 401);
            assert.equal(res.body.success, false);
        });

        // 4. Course ID and existence checks
        await test('returns 400 when course ID is missing', async () => {
            const res = await request(server, 'PUT', '/api/courses/', {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                json: { course_name: 'Missing ID' }
            });
            assert.equal(res.status, 400);
            assert.equal(res.body.success, false);
        });

        await test('returns 400 for invalid course IDs', async () => {
            for (const id of ['abc', '0', '-5', '1.5', '12abc', '9223372036854775808']) {
                const res = await request(server, 'PUT', `/api/courses/${id}`, {
                    headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                    json: { course_name: 'Invalid ID' }
                });
                assert.equal(res.status, 400, `Expected 400 for courseId=${id}`);
                assert.equal(res.body.success, false);
            }
        });

        await test('returns 404 when course does not exist', async () => {
            const res = await request(server, 'PUT', '/api/courses/999999999', {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                json: { course_name: 'Missing Course' }
            });
            assert.equal(res.status, 404);
            assert.equal(res.body.success, false);
        });

        // 5. Authorization checks
        await test('returns 403 for student', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.student.token}` },
                json: { course_name: 'Student Edit' }
            });
            assert.equal(res.status, 403);
            assert.equal(res.body.success, false);
        });

        await test('returns 403 for user with no roles', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.noRole.token}` },
                json: { course_name: 'NoRole Edit' }
            });
            assert.equal(res.status, 403);
            assert.equal(res.body.success, false);
        });

        await test('returns 403 for unassigned teacher', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.otherTeacher.token}` },
                json: { course_name: 'Other Teacher Edit' }
            });
            assert.equal(res.status, 403);
            assert.equal(res.body.success, false);
        });

        await test('returns 403 for removed teacher', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.removedTeacher.token}` },
                json: { course_name: 'Removed Teacher Edit' }
            });
            assert.equal(res.status, 403);
            assert.equal(res.body.success, false);
        });

        await test('returns 403 for inactive teacher', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.inactiveTeacher.token}` },
                json: { course_name: 'Inactive Teacher Edit' }
            });
            assert.equal(res.status, 403);
            assert.equal(res.body.success, false);
        });

        // 6. Validation checks
        await test('returns 400 for empty payload', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                json: {}
            });
            assert.equal(res.status, 400);
            assert.equal(res.body.success, false);
        });

        await test('returns 400 for restricted/system fields', async () => {
            for (const payload of [
                { course_id: 999 },
                { teacher_id: users.otherTeacher.user_id },
                { owner_id: users.otherTeacher.user_id },
                { instructor_id: users.otherTeacher.user_id },
                { created_at: '2020-01-01 00:00:00' },
                { updated_at: '2020-01-01 00:00:00' }
            ]) {
                const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                    headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                    json: payload
                });
                assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}`);
                assert.equal(res.body.success, false);
                assert.match(res.body.message, /restricted/i);
            }
        });

        await test('returns 400 for unsupported fields', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                json: { category: 'Science', thumbnail: 'img.png' }
            });
            assert.equal(res.status, 400);
            assert.equal(res.body.success, false);
            assert.match(res.body.message, /Unsupported/i);
        });

        await test('returns 400 for invalid field values', async () => {
            const invalidPayloads = [
                { course_name: '' },
                { course_name: '   ' },
                { course_name: null },
                { course_name: 12345 },
                { course_name: 'A'.repeat(256) },
                { description: 123 },
                { syllabus: ['week1'] },
                { duration: 'D'.repeat(101) },
                { duration: false },
                { price: -5 },
                { price: 12.345 },
                { price: 'abc' },
                { price: null },
                { price: true },
                { price: 100000000 },
                { status: '' },
                { status: 'INVALID' },
                { status: 123 }
            ];
            for (const payload of invalidPayloads) {
                const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                    headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                    json: payload
                });
                assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}`);
                assert.equal(res.body.success, false);
            }
        });

        // 7. Successful updates + DB verification + audit log
        await test('assigned teacher performs full update, preserves created_at, writes audit log', async () => {
            await new Promise((r) => setTimeout(r, 1100));

            const payload = {
                course_name: 'Advanced Molecular Biology',
                description: 'Deep dive into DNA replication, transcription, and regulation.',
                syllabus: 'Week 1: DNA Structure\nWeek 2: Transcription\nWeek 3: Translation',
                duration: '12 weeks',
                price: 49.9,
                status: 'PUBLISHED'
            };

            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                json: payload
            });

            assert.equal(res.status, 200);
            assert.equal(res.body.success, true);
            assert.equal(res.body.message, 'Course updated successfully');
            assert.equal(res.body.data.course_id, testCourseId);
            assert.equal(res.body.data.course_name, payload.course_name);
            assert.equal(res.body.data.description, payload.description);
            assert.equal(res.body.data.syllabus, payload.syllabus);
            assert.equal(res.body.data.duration, payload.duration);
            assert.equal(res.body.data.price, '49.90');
            assert.equal(res.body.data.status, 'PUBLISHED');

            assert.equal(new Date(res.body.data.created_at).getTime(), initialCreatedAt);
            assert.ok(new Date(res.body.data.updated_at).getTime() >= initialUpdatedAt);

            const [logs] = await pool.execute(
                `SELECT action, entity_type, entity_id, old_value, new_value
                 FROM audit_logs
                 WHERE user_id = ? AND entity_type = 'COURSE' AND entity_id = ?
                 ORDER BY log_id DESC LIMIT 1`,
                [users.ownerTeacher.user_id, String(testCourseId)]
            );
            assert.equal(logs.length, 1);
            assert.equal(logs[0].action, 'COURSE_UPDATED');
        });

        await test('supports partial update without overwriting omitted fields', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                json: { price: '0', status: 'archived' }
            });
            assert.equal(res.status, 200);
            assert.equal(res.body.data.course_name, 'Advanced Molecular Biology');
            assert.equal(res.body.data.duration, '12 weeks');
            assert.equal(res.body.data.price, '0.00');
            assert.equal(res.body.data.status, 'ARCHIVED');
        });

        await test('prevents SQL injection via parameterized queries', async () => {
            const injection = "Biology'; DROP TABLE courses; --";
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                json: { course_name: injection }
            });
            assert.equal(res.status, 200);
            assert.equal(res.body.data.course_name, injection);

            const [rows] = await pool.execute('SELECT course_name FROM courses WHERE course_id = ?', [
                testCourseId
            ]);
            assert.equal(rows[0].course_name, injection);
        });

        await test('allows clearing nullable fields with null', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` },
                json: { description: null, syllabus: null, duration: null }
            });
            assert.equal(res.status, 200);
            assert.equal(res.body.data.description, null);
            assert.equal(res.body.data.syllabus, null);
            assert.equal(res.body.data.duration, null);
        });

        await test('allows administrator to update any course', async () => {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.admin.token}` },
                json: { course_name: 'Admin Approved Biology', status: 'PUBLISHED' }
            });
            assert.equal(res.status, 200);
            assert.equal(res.body.data.course_name, 'Admin Approved Biology');
            assert.equal(res.body.data.status, 'PUBLISHED');
        });

        await test('does not create duplicate audit log on no-op update', async () => {
            const [before] = await pool.execute(
                `SELECT COUNT(*) AS cnt FROM audit_logs WHERE user_id = ? AND entity_id = ?`,
                [users.admin.user_id, String(testCourseId)]
            );
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                headers: { Authorization: `Bearer ${users.admin.token}` },
                json: { course_name: 'Admin Approved Biology', status: 'PUBLISHED' }
            });
            assert.equal(res.status, 200);
            const [after] = await pool.execute(
                `SELECT COUNT(*) AS cnt FROM audit_logs WHERE user_id = ? AND entity_id = ?`,
                [users.admin.user_id, String(testCourseId)]
            );
            assert.equal(after[0].cnt, before[0].cnt);
        });

        await test('courseService.validateAndBuildUpdatePayload rejects invalid inputs directly', async () => {
            assert.throws(() => courseService.validateAndBuildUpdatePayload(null));
            assert.throws(() => courseService.validateAndBuildUpdatePayload([]));
        });
    } finally {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }

        if (createdUserIds.length > 0) {
            const p = createdUserIds.map(() => '?').join(',');
            await pool.execute(`DELETE FROM audit_logs WHERE user_id IN (${p})`, createdUserIds);
        }

        if (createdCourseIds.length > 0) {
            const p = createdCourseIds.map(() => '?').join(',');
            await pool.execute(`DELETE FROM courses WHERE course_id IN (${p})`, createdCourseIds);
        }

        if (createdUserIds.length > 0) {
            const p = createdUserIds.map(() => '?').join(',');
            await pool.execute(`DELETE FROM users WHERE user_id IN (${p})`, createdUserIds);
        }

        await pool.end();
    }

    console.log(`\nSummary: ${passed} passed, ${failed} failed`);
    if (failed > 0) {
        process.exit(1);
    }
};

runTests().catch((error) => {
    console.error('Fatal test runner error:', error);
    process.exit(1);
});
