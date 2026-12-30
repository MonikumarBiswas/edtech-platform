require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });
const assert = require('assert');
const http = require('http');
const app = require('./app');
const { pool } = require('./config/db');
const jwt = require('jsonwebtoken');

let server;
let baseUrl;

const requestJson = (method, path, { token, body } = {}) =>
    new Promise((resolve, reject) => {
        const url = new URL(`${baseUrl}${path}`);
        const payload = body !== undefined ? JSON.stringify(body) : null;
        const req = http.request(
            url,
            {
                method,
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {})
                }
            },
            (res) => {
                let data = '';
                res.on('data', (chunk) => (data += chunk));
                res.on('end', () => {
                    let parsed = null;
                    try {
                        parsed = JSON.parse(data);
                    } catch {
                        parsed = data;
                    }
                    resolve({ status: res.statusCode, body: parsed });
                });
            }
        );
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
    });

const run = async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    const ts = Date.now();
    let teacherAId, teacherBId, studentId, openCourseId, protCourseId;
    try {
    // Create Teacher A, Teacher B, Student
    const [tA] = await pool.query(
        `INSERT INTO users (name, email, password_hash, status) VALUES (?, ?, 'hash', 'ACTIVE')`,
        [`Teacher A ${ts}`, `ta_${ts}@test.com`]
    );
    const [tB] = await pool.query(
        `INSERT INTO users (name, email, password_hash, status) VALUES (?, ?, 'hash', 'ACTIVE')`,
        [`Teacher B ${ts}`, `tb_${ts}@test.com`]
    );
    const [st] = await pool.query(
        `INSERT INTO users (name, email, password_hash, status) VALUES (?, ?, 'hash', 'ACTIVE')`,
        [`Student ${ts}`, `st_${ts}@test.com`]
    );

    const teacherAId = tA.insertId;
    const teacherBId = tB.insertId;
    const studentId = st.insertId;

    const [roles] = await pool.query(`SELECT role_id, role_name FROM roles WHERE role_name IN ('TEACHER', 'STUDENT')`);
    const roleMap = Object.fromEntries(roles.map((r) => [r.role_name, r.role_id]));

    await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES (?, ?), (?, ?), (?, ?)`, [
        teacherAId, roleMap.TEACHER,
        teacherBId, roleMap.TEACHER,
        studentId, roleMap.STUDENT
    ]);

    const tokenA = jwt.sign({ sub: teacherAId, email: `ta_${ts}@test.com`, roles: ['TEACHER'] }, process.env.JWT_SECRET);
    const tokenB = jwt.sign({ sub: teacherBId, email: `tb_${ts}@test.com`, roles: ['TEACHER'] }, process.env.JWT_SECRET);
    const tokenS = jwt.sign({ sub: studentId, email: `st_${ts}@test.com`, roles: ['STUDENT'] }, process.env.JWT_SECRET);

    // 1. Teacher creates OPEN course (no accessToken)
    const openRes = await requestJson('POST', '/api/courses', {
        token: tokenA,
        body: { course_name: `Open Course ${ts}`, category: 'Botany', level: 'HSC', status: 'PUBLISHED', price: 0 }
    });
    assert.strictEqual(openRes.status, 201);
    const openCourseId = openRes.body.data.course_id;
    console.log('PASS  Teacher creates OPEN course without accessToken');

    // 2. Authenticated student accesses OPEN course directly
    const openAccess = await requestJson('GET', `/api/courses/${openCourseId}`, { token: tokenS });
    assert.strictEqual(openAccess.status, 200);
    console.log('PASS  Authenticated student accesses OPEN course directly');

    // 3. Teacher creates TOKEN_REQUIRED course
    const protRes = await requestJson('POST', '/api/courses', {
        token: tokenA,
        body: {
            course_name: `Protected Course ${ts}`,
            category: 'Botany',
            level: 'HSC',
            status: 'PUBLISHED',
            price: 500,
            accessToken: 'SECRET123'
        }
    });
    assert.strictEqual(protRes.status, 201);
    const protCourseId = protRes.body.data.course_id;
    console.log('PASS  Teacher creates TOKEN_REQUIRED course with accessToken');

    // 4. Student tries to access protected course without token -> 403
    const noTokenRes = await requestJson('GET', `/api/courses/${protCourseId}`, { token: tokenS });
    assert.strictEqual(noTokenRes.status, 403);
    console.log('PASS  Student blocked from protected course without token (403)');

    // 5. Student submits incorrect token -> 403
    const badTokenRes = await requestJson('POST', `/api/courses/${protCourseId}/access`, {
        token: tokenS,
        body: { accessToken: 'WRONG' }
    });
    assert.strictEqual(badTokenRes.status, 403);
    console.log('PASS  Student rejected with incorrect accessToken (403)');

    // 6. Student submits correct token -> 200
    const goodTokenRes = await requestJson('POST', `/api/courses/${protCourseId}/access`, {
        token: tokenS,
        body: { accessToken: 'SECRET123' }
    });
    assert.strictEqual(goodTokenRes.status, 200);
    assert.strictEqual(goodTokenRes.body.data.has_access, true);
    console.log('PASS  Student granted access with correct accessToken');

    // 7. Student revisits protected course without re-entering token -> 200
    const revisitRes = await requestJson('GET', `/api/courses/${protCourseId}`, { token: tokenS });
    assert.strictEqual(revisitRes.status, 200);
    console.log('PASS  Student revisits protected course without re-entering token');

    // 8. Accessed courses appear in student accessed courses without duplicates
    const listRes = await requestJson('GET', '/api/courses/student/accessed', { token: tokenS });
    assert.strictEqual(listRes.status, 200);
    assert.strictEqual(listRes.body.data.length, 2);
    console.log('PASS  Previously accessed courses listed without duplicates');

    // 9. Teacher B cannot modify Teacher A's course access settings -> 403
    const forbidRes = await requestJson('PUT', `/api/courses/${protCourseId}/access`, {
        token: tokenB,
        body: { accessToken: 'HACKED' }
    });
    assert.strictEqual(forbidRes.status, 403);
    console.log('PASS  Another teacher cannot modify course access settings (403)');

    // 10. Teacher A removes token -> course becomes OPEN
    const removeRes = await requestJson('DELETE', `/api/courses/${protCourseId}/access`, { token: tokenA });
    assert.strictEqual(removeRes.status, 200);
    assert.strictEqual(removeRes.body.data.access_type, 'OPEN');
    console.log('PASS  Teacher removes accessToken and course becomes OPEN');

    // Cleanup
    } finally {
        if (openCourseId || protCourseId) {
            await pool.query('DELETE FROM courses WHERE course_id IN (?, ?)', [openCourseId || 0, protCourseId || 0]).catch(() => {});
        }
        if (teacherAId || teacherBId || studentId) {
            await pool.query('DELETE FROM users WHERE user_id IN (?, ?, ?)', [teacherAId || 0, teacherBId || 0, studentId || 0]).catch(() => {});
        }
        server?.close();
        await pool.end().catch(() => {});
    }
    console.log('\nAll 10 Course Access Management tests passed!');
};

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
