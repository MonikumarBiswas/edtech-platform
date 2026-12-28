// End-to-end integration test suite for:
// 1. Metadata-only Course Creation (no files/modules/lessons at creation)
// 2. Hierarchical Course -> Modules -> Lessons -> Materials & Videos CRUD
// 3. Local MP4 video upload, metadata retrieval, HTTP 206 Range streaming, replacement, and deletion
// 4. Strict Role-Based Access Control (TEACHER ownership, removed_at, student, IDOR protection)
// 5. Full MySQL and local filesystem cleanup
//
// Run from project root:
//   node backend/test-hierarchical-content.js

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const app = require('./app');
const { pool } = require('./config/db');
const localStorageService = require('./services/storage/localStorageService');
const localVideoStorageService = require('./services/storage/localVideoStorageService');

const makeToken = (userId, options = {}) =>
    jwt.sign({ sub: String(userId), token_version: 0 }, process.env.JWT_SECRET, {
        algorithm: 'HS256',
        expiresIn: options.expiresIn || '1h'
    });

const request = (server, method, urlPath, { headers = {}, json = null, rawBody = null } = {}) =>
    new Promise((resolve, reject) => {
        const address = server.address();
        const body =
            rawBody !== null
                ? rawBody
                : json !== null
                    ? Buffer.from(JSON.stringify(json), 'utf8')
                    : null;

        const reqHeaders = { ...headers };
        if (json !== null && !reqHeaders['Content-Type']) {
            reqHeaders['Content-Type'] = 'application/json';
        }
        if (body !== null && reqHeaders['Content-Length'] === undefined) {
            reqHeaders['Content-Length'] = Buffer.byteLength(body);
        }

        const req = http.request(
            {
                hostname: '127.0.0.1',
                port: address.port,
                path: urlPath,
                method,
                headers: reqHeaders
            },
            (res) => {
                const chunks = [];
                res.on('data', (chunk) => chunks.push(chunk));
                res.on('end', () => {
                    const buffer = Buffer.concat(chunks);
                    const text = buffer.toString('utf8');
                    let parsed = null;
                    try {
                        parsed = JSON.parse(text);
                    } catch {
                        parsed = null;
                    }
                    resolve({
                        status: res.statusCode,
                        headers: res.headers,
                        buffer,
                        text,
                        body: parsed
                    });
                });
            }
        );

        req.on('error', reject);
        if (body !== null) {
            req.write(body);
        }
        req.end();
    });

const buildMultipartBody = ({ fieldName, filename, contentType, contentBuffer, fields = {} }) => {
    const boundary = `----EDUplatHierBoundary${Date.now()}${Math.random().toString(16).slice(2)}`;
    const chunks = [];

    for (const [k, v] of Object.entries(fields)) {
        chunks.push(
            Buffer.from(
                `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`
            )
        );
    }

    if (contentBuffer !== undefined && filename !== undefined) {
        chunks.push(
            Buffer.from(
                `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`
            )
        );
        chunks.push(contentBuffer);
        chunks.push(Buffer.from('\r\n'));
    }

    chunks.push(Buffer.from(`--${boundary}--\r\n`));

    return {
        boundary,
        body: Buffer.concat(chunks)
    };
};

// Minimal valid MP4 header ('ftypisom') + dummy media bytes for Range streaming verification
const DUMMY_MP4_HEADER = Buffer.from([
    0x00, 0x00, 0x00, 0x18, // box size 24
    0x66, 0x74, 0x79, 0x70, // 'ftyp'
    0x69, 0x73, 0x6f, 0x6d, // 'isom'
    0x00, 0x00, 0x02, 0x00,
    0x69, 0x73, 0x6f, 0x6d,
    0x6d, 0x70, 0x34, 0x31
]);
const DUMMY_MP4_BODY = Buffer.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 'ascii');
const DUMMY_MP4 = Buffer.concat([DUMMY_MP4_HEADER, DUMMY_MP4_BODY]);

const DUMMY_MP4_REPLACEMENT = Buffer.concat([
    DUMMY_MP4_HEADER,
    Buffer.from('REPLACEMENT_STREAM_DATA_1234567890', 'ascii')
]);

const DUMMY_PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'ascii');

const runTests = async () => {
    let server;
    const roleIds = {};
    const createdUserIds = [];
    const createdCourseIds = [];
    const trackedMaterialFiles = [];
    const trackedVideoFiles = [];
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

    const createTestUser = async (tag, roleName, status = 'active') => {
        const email = `hier_${tag}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@test.local`;
        const [result] = await pool.execute(
            `INSERT INTO users (email, name, password_hash, status, email_verified_at, token_version)
             VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), 0)`,
            [email, `Hier ${tag}`, 'test_hash', status]
        );
        const userId = result.insertId;
        createdUserIds.push(userId);
        if (roleName) {
            await pool.execute(`INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)`, [
                userId,
                roleIds[roleName]
            ]);
        }
        return { user_id: userId, email, token: makeToken(userId) };
    };

    try {
        const [roles] = await pool.execute('SELECT role_id, role_name FROM roles');
        for (const r of roles) roleIds[r.role_name.toUpperCase()] = r.role_id;
        assert.ok(roleIds.ADMIN && roleIds.TEACHER && roleIds.STUDENT);

        users.teacherA = await createTestUser('teacherA', 'TEACHER');
        users.teacherB = await createTestUser('teacherB', 'TEACHER');
        users.removedTeacher = await createTestUser('removed', 'TEACHER');
        users.enrolledStudent = await createTestUser('enrolledStudent', 'STUDENT');
        users.otherStudent = await createTestUser('otherStudent', 'STUDENT');
        users.admin = await createTestUser('admin', 'ADMIN');

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });

        let courseAId;
        let courseBId;
        let modA1Id;
        let modA2Id;
        let modB1Id;
        let lessonA1Id;
        let lessonA2Id;
        let lessonB1Id;
        let materialA1Id;
        let materialA1FileUrl;
        let videoAssetId;
        let videoProviderAssetId;

        // 1. Metadata-only course creation
        await test('teacher creates a course with basic metadata only (no files/modules/lessons)', async () => {
            const res = await request(server, 'POST', '/api/courses', {
                headers: { Authorization: `Bearer ${users.teacherA.token}` },
                json: {
                    course_name: 'Hierarchical Cell Biology',
                    category: 'Cell Biology',
                    level: 'HSC',
                    duration: '8 weeks',
                    price: 450,
                    status: 'PUBLISHED',
                    description: 'Structured hierarchical course',
                    syllabus: 'Module 1 & 2'
                }
            });
            assert.equal(res.status, 201);
            assert.equal(res.body.success, true);
            assert.equal(res.body.data.course_name, 'Hierarchical Cell Biology');
            courseAId = res.body.data.course_id;
            createdCourseIds.push(courseAId);

            // Verify no auto-created modules/lessons exist yet
            const [mods] = await pool.execute('SELECT * FROM modules WHERE course_id = ?', [courseAId]);
            assert.equal(mods.length, 0);
        });

        await test('rejects course creation when materials/video/modules/lessons are included', async () => {
            for (const extra of [
                { materials: ['file.pdf'] },
                { video: 'intro.mp4' },
                { modules: [{ title: 'Mod 1' }] },
                { lessons: [{ title: 'Lesson 1' }] }
            ]) {
                const res = await request(server, 'POST', '/api/courses', {
                    headers: { Authorization: `Bearer ${users.teacherA.token}` },
                    json: { course_name: 'Blocked Content', ...extra }
                });
                assert.equal(res.status, 400);
            }
        });

        await test('rejects course creation by student or admin or unauthenticated user', async () => {
            const r1 = await request(server, 'POST', '/api/courses', { json: { course_name: 'No Auth' } });
            const r2 = await request(server, 'POST', '/api/courses', {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` },
                json: { course_name: 'Student Course' }
            });
            const r3 = await request(server, 'POST', '/api/courses', {
                headers: { Authorization: `Bearer ${users.admin.token}` },
                json: { course_name: 'Admin Course' }
            });
            assert.equal(r1.status, 401);
            assert.equal(r2.status, 403);
            assert.equal(r3.status, 403);
        });

        // Create Teacher B's separate course for cross-teacher / IDOR testing
        await test('teacher B creates their own course and teacher A sees only their own via GET /api/teacher/courses', async () => {
            const res = await request(server, 'POST', '/api/courses', {
                headers: { Authorization: `Bearer ${users.teacherB.token}` },
                json: { course_name: 'Teacher B Genetics', status: 'PUBLISHED' }
            });
            assert.equal(res.status, 201);
            courseBId = res.body.data.course_id;
            createdCourseIds.push(courseBId);

            const listRes = await request(server, 'GET', '/api/teacher/courses', {
                headers: { Authorization: `Bearer ${users.teacherA.token}` }
            });
            assert.equal(listRes.status, 200);
            const ids = listRes.body.data.items.map((c) => c.course_id);
            assert.ok(ids.includes(courseAId));
            assert.ok(!ids.includes(courseBId));
        });

        // Assign removedTeacher with removed_at != NULL on Course A and enroll enrolledStudent
        await pool.execute(
            `INSERT INTO course_instructors (course_id, teacher_id, removed_at) VALUES (?, ?, CURRENT_TIMESTAMP)`,
            [courseAId, users.removedTeacher.user_id]
        );
        await pool.execute(
            `INSERT INTO enrollments (user_id, course_id, enrollment_source, status) VALUES (?, ?, 'TEST', 'ACTIVE')`,
            [users.enrolledStudent.user_id, courseAId]
        );

        // 2. Module management
        await test('teacher A creates multiple modules, lists, and updates module in Course A', async () => {
            const m1 = await request(server, 'POST', `/api/courses/${courseAId}/modules`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` },
                json: { title: 'Module 1: Cell Structure', position: 1 }
            });
            assert.equal(m1.status, 201);
            modA1Id = m1.body.data.module_id;

            const m2 = await request(server, 'POST', `/api/courses/${courseAId}/modules`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` },
                json: { title: 'Module 2: Organelles' }
            });
            assert.equal(m2.status, 201);
            assert.equal(m2.body.data.position, 2);
            modA2Id = m2.body.data.module_id;

            const list = await request(server, 'GET', `/api/courses/${courseAId}/modules`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` }
            });
            assert.equal(list.status, 200);
            assert.equal(list.body.data.length, 2);

            const upd = await request(server, 'PUT', `/api/courses/${courseAId}/modules/${modA1Id}`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` },
                json: { title: 'Module 1: Cell Architecture', position: 1 }
            });
            assert.equal(upd.status, 200);
            assert.equal(upd.body.data.title, 'Module 1: Cell Architecture');

            // Teacher B creates module in Course B
            const mb = await request(server, 'POST', `/api/courses/${courseBId}/modules`, {
                headers: { Authorization: `Bearer ${users.teacherB.token}` },
                json: { title: 'Course B Module' }
            });
            assert.equal(mb.status, 201);
            modB1Id = mb.body.data.module_id;
        });

        // 3. Lesson management
        await test('teacher A creates multiple lessons, lists, and updates lesson in Module 1', async () => {
            const l1 = await request(server, 'POST', `/api/courses/${courseAId}/modules/${modA1Id}/lessons`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` },
                json: {
                    title: 'Lesson 1: Plasma Membrane',
                    description: 'Phospholipid bilayer',
                    position: 1,
                    duration_seconds: 600,
                    is_published: true
                }
            });
            assert.equal(l1.status, 201);
            lessonA1Id = l1.body.data.lesson_id;

            const l2 = await request(server, 'POST', `/api/courses/${courseAId}/modules/${modA1Id}/lessons`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` },
                json: {
                    title: 'Lesson 2: Draft Quiz Prep',
                    duration_seconds: 300,
                    is_published: false
                }
            });
            assert.equal(l2.status, 201);
            assert.equal(l2.body.data.position, 2);
            lessonA2Id = l2.body.data.lesson_id;

            const list = await request(server, 'GET', `/api/courses/${courseAId}/modules/${modA1Id}/lessons`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` }
            });
            assert.equal(list.status, 200);
            assert.equal(list.body.data.length, 2);

            const upd = await request(
                server,
                'PUT',
                `/api/courses/${courseAId}/modules/${modA1Id}/lessons/${lessonA1Id}`,
                {
                    headers: { Authorization: `Bearer ${users.teacherA.token}` },
                    json: { title: 'Lesson 1: Fluid Mosaic Model', duration_seconds: 720 }
                }
            );
            assert.equal(upd.status, 200);
            assert.equal(upd.body.data.title, 'Lesson 1: Fluid Mosaic Model');
            assert.equal(upd.body.data.duration_seconds, 720);

            const lb = await request(server, 'POST', `/api/courses/${courseBId}/modules/${modB1Id}/lessons`, {
                headers: { Authorization: `Bearer ${users.teacherB.token}` },
                json: { title: 'Course B Lesson 1', is_published: true }
            });
            assert.equal(lb.status, 201);
            lessonB1Id = lb.body.data.lesson_id;
        });

        // 4. Hierarchical Lesson Materials upload, update, download, delete
        await test('teacher A uploads, updates, downloads, and views material inside lesson', async () => {
            const { boundary, body } = buildMultipartBody({
                fieldName: 'file',
                filename: 'membrane-notes.pdf',
                contentType: 'application/pdf',
                contentBuffer: DUMMY_PDF,
                fields: { title: 'Membrane Notes' }
            });
            const up = await request(
                server,
                'POST',
                `/api/courses/${courseAId}/modules/${modA1Id}/lessons/${lessonA1Id}/materials`,
                {
                    headers: {
                        Authorization: `Bearer ${users.teacherA.token}`,
                        'Content-Type': `multipart/form-data; boundary=${boundary}`
                    },
                    rawBody: body
                }
            );
            assert.equal(up.status, 201);
            materialA1Id = up.body.data.material_id;
            materialA1FileUrl = up.body.data.file_url;
            trackedMaterialFiles.push(materialA1FileUrl);

            const upd = await request(
                server,
                'PUT',
                `/api/courses/${courseAId}/modules/${modA1Id}/lessons/${lessonA1Id}/materials/${materialA1Id}`,
                {
                    headers: { Authorization: `Bearer ${users.teacherA.token}` },
                    json: { title: 'Membrane Notes (Updated)' }
                }
            );
            assert.equal(upd.status, 200);
            assert.equal(upd.body.data.title, 'Membrane Notes (Updated)');

            const dl = await request(
                server,
                'GET',
                `/api/courses/${courseAId}/modules/${modA1Id}/lessons/${lessonA1Id}/materials/${materialA1Id}/download`,
                { headers: { Authorization: `Bearer ${users.enrolledStudent.token}` } }
            );
            assert.equal(dl.status, 200);
            assert.deepEqual(dl.buffer, DUMMY_PDF);
        });

        // 5. Lesson Video upload, validation, DB verification, HTTP Range streaming, replacement
        await test('rejects invalid video formats and spoofed MP4 without leaving files on disk', async () => {
            const filesBefore = fs.readdirSync(localVideoStorageService.VIDEO_STORAGE_ROOT);

            const badExt = buildMultipartBody({
                fieldName: 'video',
                filename: 'clip.avi',
                contentType: 'video/x-msvideo',
                contentBuffer: DUMMY_MP4
            });
            const r1 = await request(server, 'POST', `/api/lessons/${lessonA1Id}/video`, {
                headers: {
                    Authorization: `Bearer ${users.teacherA.token}`,
                    'Content-Type': `multipart/form-data; boundary=${badExt.boundary}`
                },
                rawBody: badExt.body
            });
            assert.equal(r1.status, 400);

            const spoofedMp4 = buildMultipartBody({
                fieldName: 'video',
                filename: 'fake.mp4',
                contentType: 'video/mp4',
                contentBuffer: Buffer.from('NOT_AN_MP4_FILE_CONTENT_123456')
            });
            const r2 = await request(server, 'POST', `/api/lessons/${lessonA1Id}/video`, {
                headers: {
                    Authorization: `Bearer ${users.teacherA.token}`,
                    'Content-Type': `multipart/form-data; boundary=${spoofedMp4.boundary}`
                },
                rawBody: spoofedMp4.body
            });
            assert.equal(r2.status, 400);
            assert.match(r2.body.message, /MP4/i);

            const filesAfter = fs.readdirSync(localVideoStorageService.VIDEO_STORAGE_ROOT);
            assert.deepEqual(filesAfter, filesBefore);
        });

        await test('teacher A uploads valid MP4 video, verifies video_assets, lesson link, and local file', async () => {
            const mp = buildMultipartBody({
                fieldName: 'video',
                filename: 'lecture1.mp4',
                contentType: 'video/mp4',
                contentBuffer: DUMMY_MP4
            });
            const res = await request(
                server,
                'POST',
                `/api/courses/${courseAId}/modules/${modA1Id}/lessons/${lessonA1Id}/video`,
                {
                    headers: {
                        Authorization: `Bearer ${users.teacherA.token}`,
                        'Content-Type': `multipart/form-data; boundary=${mp.boundary}`
                    },
                    rawBody: mp.body
                }
            );
            assert.equal(res.status, 201);
            assert.equal(res.body.data.provider, 'LOCAL');
            assert.equal(res.body.data.processing_status, 'READY');
            assert.equal(res.body.data.thumbnail_url, null);
            videoAssetId = res.body.data.video_asset_id;
            videoProviderAssetId = res.body.data.provider_asset_id;
            trackedVideoFiles.push(videoProviderAssetId);

            // Verify physical path is NOT exposed
            assert.ok(!videoProviderAssetId.includes('/home/'));
            assert.match(videoProviderAssetId, /^[0-9a-f-]{36}\.mp4$/);

            // Verify file exists inside backend/uploads/course-videos/
            const absPath = localVideoStorageService.resolveSafeVideoPath(videoProviderAssetId);
            assert.equal(fs.existsSync(absPath), true);

            // Verify DB lesson linkage and GET /api/lessons/:lessonId/video
            const [lessonRows] = await pool.execute(
                'SELECT video_asset_id FROM lessons WHERE lesson_id = ?',
                [lessonA1Id]
            );
            assert.equal(lessonRows[0].video_asset_id, videoAssetId);

            const metaRes = await request(server, 'GET', `/api/lessons/${lessonA1Id}/video`, {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` }
            });
            assert.equal(metaRes.status, 200);
            assert.equal(metaRes.body.data.video_asset_id, videoAssetId);
            assert.equal(metaRes.body.data.playback_url, `/api/videos/${videoAssetId}/stream`);
        });

        await test('streams video with HTTP 206 Range requests (forward, backward, full 200, 416, and ?token= browser playback)', async () => {
            // Full 200 stream
            const full = await request(server, 'GET', `/api/videos/${videoAssetId}/stream`, {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` }
            });
            assert.equal(full.status, 200);
            assert.equal(full.headers['accept-ranges'], 'bytes');
            assert.equal(full.headers['content-type'], 'video/mp4');
            assert.deepEqual(full.buffer, DUMMY_MP4);

            // Forward seek: bytes=0-9
            const r1 = await request(server, 'GET', `/api/videos/${videoAssetId}/stream`, {
                headers: {
                    Authorization: `Bearer ${users.enrolledStudent.token}`,
                    Range: 'bytes=0-9'
                }
            });
            assert.equal(r1.status, 206);
            assert.equal(r1.headers['content-range'], `bytes 0-9/${DUMMY_MP4.length}`);
            assert.equal(r1.headers['content-length'], '10');
            assert.deepEqual(r1.buffer, DUMMY_MP4.subarray(0, 10));

            // Mid-file seek + backward seek via browser ?token= fallback
            const r2 = await request(
                server,
                'GET',
                `/api/videos/${videoAssetId}/stream?token=${encodeURIComponent(users.enrolledStudent.token)}`,
                { headers: { Range: 'bytes=24-33' } }
            );
            assert.equal(r2.status, 206);
            assert.equal(r2.headers['content-range'], `bytes 24-33/${DUMMY_MP4.length}`);
            assert.deepEqual(r2.buffer, DUMMY_MP4.subarray(24, 34));

            // Unsatisfiable range -> 416
            const r416 = await request(server, 'GET', `/api/videos/${videoAssetId}/stream`, {
                headers: {
                    Authorization: `Bearer ${users.enrolledStudent.token}`,
                    Range: 'bytes=99999-100000'
                }
            });
            assert.equal(r416.status, 416);
        });

        await test('replacing lesson video cleans up previous video_assets row and local file', async () => {
            const oldAbsPath = localVideoStorageService.resolveSafeVideoPath(videoProviderAssetId);
            assert.equal(fs.existsSync(oldAbsPath), true);

            const mp = buildMultipartBody({
                fieldName: 'video',
                filename: 'lecture1-v2.mp4',
                contentType: 'video/mp4',
                contentBuffer: DUMMY_MP4_REPLACEMENT
            });
            const res = await request(server, 'POST', `/api/lessons/${lessonA1Id}/video`, {
                headers: {
                    Authorization: `Bearer ${users.teacherA.token}`,
                    'Content-Type': `multipart/form-data; boundary=${mp.boundary}`
                },
                rawBody: mp.body
            });
            assert.equal(res.status, 201);
            assert.notEqual(res.body.data.video_asset_id, videoAssetId);

            // Old file & DB row removed
            assert.equal(fs.existsSync(oldAbsPath), false);
            const [oldRows] = await pool.execute('SELECT * FROM video_assets WHERE video_asset_id = ?', [
                videoAssetId
            ]);
            assert.equal(oldRows.length, 0);

            videoAssetId = res.body.data.video_asset_id;
            videoProviderAssetId = res.body.data.provider_asset_id;
            trackedVideoFiles.push(videoProviderAssetId);
        });

        // 6. RBAC & IDOR verification
        await test('prevents Teacher B and removed teacher from managing Teacher A course content', async () => {
            for (const actor of [users.teacherB, users.removedTeacher]) {
                const mRes = await request(server, 'POST', `/api/courses/${courseAId}/modules`, {
                    headers: { Authorization: `Bearer ${actor.token}` },
                    json: { title: 'Hijack Module' }
                });
                const lRes = await request(
                    server,
                    'PUT',
                    `/api/courses/${courseAId}/modules/${modA1Id}/lessons/${lessonA1Id}`,
                    {
                        headers: { Authorization: `Bearer ${actor.token}` },
                        json: { title: 'Hijack Lesson' }
                    }
                );
                const vDel = await request(server, 'DELETE', `/api/lessons/${lessonA1Id}/video`, {
                    headers: { Authorization: `Bearer ${actor.token}` }
                });
                assert.equal(mRes.status, 403);
                assert.equal(lRes.status, 403);
                assert.equal(vDel.status, 403);
            }
        });

        await test('blocks unenrolled student from viewing course details or streaming video', async () => {
            const cRes = await request(server, 'GET', `/api/courses/${courseAId}`, {
                headers: { Authorization: `Bearer ${users.otherStudent.token}` }
            });
            const sRes = await request(server, 'GET', `/api/videos/${videoAssetId}/stream`, {
                headers: { Authorization: `Bearer ${users.otherStudent.token}` }
            });
            assert.equal(cRes.status, 403);
            assert.equal(sRes.status, 403);
        });

        await test('blocks cross-course / cross-module IDOR attacks and invalid IDs', async () => {
            // Module B accessed under Course A -> 404
            const idorMod = await request(server, 'PUT', `/api/courses/${courseAId}/modules/${modB1Id}`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` },
                json: { title: 'Cross Course' }
            });
            assert.equal(idorMod.status, 404);

            // Lesson B accessed under Course A / Module A1 -> 404
            const idorLesson = await request(
                server,
                'PUT',
                `/api/courses/${courseAId}/modules/${modA1Id}/lessons/${lessonB1Id}`,
                {
                    headers: { Authorization: `Bearer ${users.teacherA.token}` },
                    json: { title: 'Cross Module' }
                }
            );
            assert.equal(idorLesson.status, 404);

            // Material from Lesson A1 accessed under Lesson A2 -> 404
            const idorMat = await request(
                server,
                'DELETE',
                `/api/courses/${courseAId}/modules/${modA1Id}/lessons/${lessonA2Id}/materials/${materialA1Id}`,
                { headers: { Authorization: `Bearer ${users.teacherA.token}` } }
            );
            assert.equal(idorMat.status, 404);

            // Invalid IDs -> 400
            const badId = await request(server, 'GET', `/api/courses/abc/modules`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` }
            });
            assert.equal(badId.status, 400);
        });

        await test('student cannot create/update/delete modules, lessons, materials, or videos', async () => {
            const r1 = await request(server, 'POST', `/api/courses/${courseAId}/modules`, {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` },
                json: { title: 'Student Module' }
            });
            const r2 = await request(server, 'DELETE', `/api/courses/${courseAId}/modules/${modA1Id}`, {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` }
            });
            const r3 = await request(server, 'DELETE', `/api/lessons/${lessonA1Id}/video`, {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` }
            });
            assert.equal(r1.status, 403);
            assert.equal(r2.status, 403);
            assert.equal(r3.status, 403);
        });

        // 7. Deletion & cascading local file cleanup
        await test('deleting a video removes lesson link, video_assets row, and local file', async () => {
            const absVideo = localVideoStorageService.resolveSafeVideoPath(videoProviderAssetId);
            assert.equal(fs.existsSync(absVideo), true);

            const del = await request(server, 'DELETE', `/api/lessons/${lessonA1Id}/video`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` }
            });
            assert.equal(del.status, 200);
            assert.equal(del.body.data.file_deleted, true);
            assert.equal(fs.existsSync(absVideo), false);

            const [lRows] = await pool.execute('SELECT video_asset_id FROM lessons WHERE lesson_id = ?', [
                lessonA1Id
            ]);
            assert.equal(lRows[0].video_asset_id, null);
        });

        await test('deleting a module cascades DB cleanup and removes attached lesson material/video files from disk', async () => {
            // Upload a new MP4 to Lesson A2 inside Module A1 before deleting Module A1
            const mp = buildMultipartBody({
                fieldName: 'video',
                filename: 'cascade-test.mp4',
                contentType: 'video/mp4',
                contentBuffer: DUMMY_MP4
            });
            const vRes = await request(server, 'POST', `/api/lessons/${lessonA2Id}/video`, {
                headers: {
                    Authorization: `Bearer ${users.teacherA.token}`,
                    'Content-Type': `multipart/form-data; boundary=${mp.boundary}`
                },
                rawBody: mp.body
            });
            assert.equal(vRes.status, 201);
            const cascadeVidId = vRes.body.data.video_asset_id;
            const cascadeVidFile = vRes.body.data.provider_asset_id;
            trackedVideoFiles.push(cascadeVidFile);

            const absMat = localStorageService.resolveSafePath(materialA1FileUrl);
            const absVid = localVideoStorageService.resolveSafeVideoPath(cascadeVidFile);
            assert.equal(fs.existsSync(absMat), true);
            assert.equal(fs.existsSync(absVid), true);

            const delMod = await request(server, 'DELETE', `/api/courses/${courseAId}/modules/${modA1Id}`, {
                headers: { Authorization: `Bearer ${users.teacherA.token}` }
            });
            assert.equal(delMod.status, 200);

            assert.equal(fs.existsSync(absMat), false);
            assert.equal(fs.existsSync(absVid), false);

            const [vRows] = await pool.execute('SELECT * FROM video_assets WHERE video_asset_id = ?', [
                cascadeVidId
            ]);
            assert.equal(vRows.length, 0);
        });
    } finally {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }

        for (const f of trackedMaterialFiles) {
            await localStorageService.deleteFile(f).catch(() => {});
        }
        for (const v of trackedVideoFiles) {
            await localVideoStorageService.deleteVideoFile(v).catch(() => {});
        }

        if (createdCourseIds.length > 0) {
            const p = createdCourseIds.map(() => '?').join(',');
            await pool.execute(`DELETE FROM enrollments WHERE course_id IN (${p})`, createdCourseIds);
            await pool.execute(`DELETE FROM courses WHERE course_id IN (${p})`, createdCourseIds);
        }

        if (createdUserIds.length > 0) {
            const p = createdUserIds.map(() => '?').join(',');
            await pool.execute(`DELETE FROM audit_logs WHERE user_id IN (${p})`, createdUserIds);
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
