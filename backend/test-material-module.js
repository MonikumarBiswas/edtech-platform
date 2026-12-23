// Comprehensive test suite for the Course Materials Management Module.
// Uses real dummy files, real MySQL (edutech_db), real Express app, and cleans up DB + files afterward.
// Run from project root or backend/:
//   node backend/test-material-module.js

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
    console.error(`Missing environment variable(s): ${missingEnvVars.join(', ')}`);
    console.error(`Checked .env path: ${envPath}`);
    process.exit(1);
}

const app = require('./app');
const { pool } = require('./config/db');
const localStorageService = require('./services/storage/localStorageService');
const materialService = require('./services/material.service');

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

const buildMultipartBody = ({ fieldName = 'file', filename, contentType, contentBuffer, fields = {} }) => {
    const boundary = `----EDUplatTestBoundary${Date.now()}${Math.random().toString(16).slice(2)}`;
    const chunks = [];

    for (const [k, v] of Object.entries(fields)) {
        chunks.push(
            Buffer.from(
                `--${boundary}\r\n` +
                    `Content-Disposition: form-data; name="${k}"\r\n\r\n` +
                    `${v}\r\n`
            )
        );
    }

    if (contentBuffer !== undefined && filename !== undefined) {
        chunks.push(
            Buffer.from(
                `--${boundary}\r\n` +
                    `Content-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\n` +
                    `Content-Type: ${contentType || 'application/octet-stream'}\r\n\r\n`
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

const request = (server, method, urlPath, { headers = {}, body = null } = {}) =>
    new Promise((resolve, reject) => {
        const address = server.address();
        const reqHeaders = { ...headers };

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

// Minimal valid dummy file buffers for content/magic-byte verification
const DUMMY_PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'ascii');
const DUMMY_OLE2 = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]);
const DUMMY_DOCX = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from('[Content_Types].xmlword/document.xml')
]);
const DUMMY_PPTX = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from('[Content_Types].xmlppt/slides/slide1.xml')
]);
const DUMMY_ZIP = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from('notes.txt')
]);
const DUMMY_TXT = Buffer.from('Lesson 1 study notes: cell structure and DNA.', 'utf8');

const runTests = async () => {
    let server;
    const roleIds = {};
    const createdUserIds = [];
    const createdCourseIds = [];
    const uploadedFileUrls = [];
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
        const email = `mat_test_${tag}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@test.local`;
        const [result] = await pool.execute(
            `INSERT INTO users (email, name, password_hash, status) VALUES (?, ?, ?, ?)`,
            [email, `Material Test ${tag}`, 'test_hash_not_for_login', status]
        );
        const userId = result.insertId;
        createdUserIds.push(userId);

        if (roleName) {
            await pool.execute(`INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)`, [
                userId,
                roleIds[roleName]
            ]);
        }

        return {
            user_id: userId,
            email,
            token: makeToken({ user_id: userId, email })
        };
    };

    const uploadViaHttp = (lessonId, token, multipartOpts) => {
        const { boundary, body } = buildMultipartBody(multipartOpts);
        const headers = {
            'Content-Type': `multipart/form-data; boundary=${boundary}`
        };
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }
        return request(server, 'POST', `/api/lessons/${lessonId}/materials`, { headers, body });
    };

    try {
        const [roles] = await pool.execute('SELECT role_id, role_name FROM roles');
        for (const row of roles) {
            roleIds[row.role_name.toUpperCase()] = row.role_id;
        }
        assert.ok(roleIds.ADMIN && roleIds.TEACHER && roleIds.STUDENT, 'Required roles must exist');

        // Create test users
        users.admin = await createTestUser('admin', 'ADMIN');
        users.ownerTeacher = await createTestUser('owner', 'TEACHER');
        users.otherTeacher = await createTestUser('other', 'TEACHER');
        users.removedTeacher = await createTestUser('removed', 'TEACHER');
        users.enrolledStudent = await createTestUser('enrolled', 'STUDENT');
        users.unenrolledStudent = await createTestUser('unenrolled', 'STUDENT');

        // Create PUBLISHED course + module + 1 published lesson + 1 unpublished lesson
        const [courseRes] = await pool.execute(
            `INSERT INTO courses (course_name, description, price, status)
             VALUES (?, ?, ?, ?)`,
            ['Biology Materials Test Course', 'Test course', '0.00', 'PUBLISHED']
        );
        const courseId = courseRes.insertId;
        createdCourseIds.push(courseId);

        await pool.execute(
            `INSERT INTO course_instructors (course_id, teacher_id, removed_at)
             VALUES (?, ?, NULL), (?, ?, CURRENT_TIMESTAMP)`,
            [courseId, users.ownerTeacher.user_id, courseId, users.removedTeacher.user_id]
        );

        await pool.execute(
            `INSERT INTO enrollments (user_id, course_id, enrollment_source, status)
             VALUES (?, ?, ?, ?)`,
            [users.enrolledStudent.user_id, courseId, 'TEST', 'ACTIVE']
        );

        const [modRes] = await pool.execute(
            `INSERT INTO modules (course_id, title, position) VALUES (?, ?, ?)`,
            [courseId, 'Module 1: Foundations', 1]
        );
        const moduleId = modRes.insertId;

        const [pubLessonRes] = await pool.execute(
            `INSERT INTO lessons (module_id, title, position, is_published) VALUES (?, ?, ?, ?)`,
            [moduleId, 'Published Lesson', 1, 1]
        );
        const publishedLessonId = pubLessonRes.insertId;

        const [draftLessonRes] = await pool.execute(
            `INSERT INTO lessons (module_id, title, position, is_published) VALUES (?, ?, ?, ?)`,
            [moduleId, 'Draft Lesson', 2, 0]
        );
        const draftLessonId = draftLessonRes.insertId;

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });

        let pdfMaterialId;
        let pdfFileUrl;

        // 1. Storage security tests
        await test('localStorageService blocks path traversal attempts', async () => {
            for (const badPath of [
                '../secret.txt',
                'uploads/course-materials/../../.env',
                '/etc/passwd',
                'uploads/course-materials/sub/file.pdf',
                'uploads/course-materials/bad\0.pdf',
                'uploads\\course-materials\\file.pdf'
            ]) {
                assert.throws(() => localStorageService.resolveSafePath(badPath));
            }
        });

        // 2. Upload valid PDF + verify DB + filesystem
        await test('owner teacher uploads a valid PDF and stores metadata + UUID file', async () => {
            const res = await uploadViaHttp(publishedLessonId, users.ownerTeacher.token, {
                filename: '../../evil-name.pdf',
                contentType: 'application/pdf',
                contentBuffer: DUMMY_PDF,
                fields: { title: 'Chapter 1 Notes' }
            });

            assert.equal(res.status, 201);
            assert.equal(res.body.success, true);
            assert.equal(res.body.data.lesson_id, publishedLessonId);
            assert.equal(res.body.data.title, 'Chapter 1 Notes');
            assert.equal(res.body.data.file_type, 'application/pdf');
            assert.equal(res.body.data.file_size, DUMMY_PDF.length);
            assert.match(res.body.data.file_url, /^uploads\/course-materials\/[0-9a-f-]{36}\.pdf$/);
            assert.ok(!res.body.data.file_url.includes('evil-name'));
            assert.equal(
                res.body.data.download_url,
                `/api/materials/${res.body.data.material_id}/download`
            );

            pdfMaterialId = res.body.data.material_id;
            pdfFileUrl = res.body.data.file_url;
            uploadedFileUrls.push(pdfFileUrl);

            const absPath = localStorageService.resolveSafePath(pdfFileUrl);
            assert.equal(fs.existsSync(absPath), true);
            assert.deepEqual(fs.readFileSync(absPath), DUMMY_PDF);
        });

        // 3. Ensure uploads directory is NOT publicly exposed
        await test('uploads directory is not exposed as a public static path', async () => {
            const res = await request(server, 'GET', `/${pdfFileUrl}`);
            assert.equal(res.status, 404);
        });

        // 4. Upload DOCX, PPTX, DOC, PPT, TXT, ZIP
        await test('uploads valid DOCX, PPTX, DOC, PPT, TXT, and ZIP files', async () => {
            const cases = [
                { filename: 'guide.docx', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: DUMMY_DOCX, expectedMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
                { filename: 'slides.pptx', contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: DUMMY_PPTX, expectedMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
                { filename: 'legacy.doc', contentType: 'application/msword', buffer: DUMMY_OLE2, expectedMime: 'application/msword' },
                { filename: 'legacy.ppt', contentType: 'application/vnd.ms-powerpoint', buffer: DUMMY_OLE2, expectedMime: 'application/vnd.ms-powerpoint' },
                { filename: 'notes.txt', contentType: 'text/plain', buffer: DUMMY_TXT, expectedMime: 'text/plain' },
                { filename: 'archive.zip', contentType: 'application/zip', buffer: DUMMY_ZIP, expectedMime: 'application/zip' }
            ];

            for (const c of cases) {
                const res = await uploadViaHttp(publishedLessonId, users.ownerTeacher.token, {
                    filename: c.filename,
                    contentType: c.contentType,
                    contentBuffer: c.buffer
                });
                assert.equal(res.status, 201, `Failed uploading ${c.filename}: ${res.text}`);
                assert.equal(res.body.data.file_type, c.expectedMime);
                uploadedFileUrls.push(res.body.data.file_url);
            }
        });

        // 5. Validation & security rejections
        await test('rejects unsupported file extension (.exe)', async () => {
            const res = await uploadViaHttp(publishedLessonId, users.ownerTeacher.token, {
                filename: 'malware.exe',
                contentType: 'application/octet-stream',
                contentBuffer: Buffer.from('MZfakeexe')
            });
            assert.equal(res.status, 400);
            assert.equal(res.body.success, false);
        });

        await test('rejects spoofed PDF content (wrong magic bytes)', async () => {
            const res = await uploadViaHttp(publishedLessonId, users.ownerTeacher.token, {
                filename: 'fake.pdf',
                contentType: 'application/pdf',
                contentBuffer: Buffer.from('<html><script>alert(1)</script></html>')
            });
            assert.equal(res.status, 400);
            assert.match(res.body.message, /PDF/i);
        });

        await test('rejects spoofed DOCX content (plain ZIP without word/)', async () => {
            const res = await uploadViaHttp(publishedLessonId, users.ownerTeacher.token, {
                filename: 'fake.docx',
                contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                contentBuffer: DUMMY_ZIP
            });
            assert.equal(res.status, 400);
            assert.match(res.body.message, /DOCX/i);
        });

        await test('rejects binary content disguised as .txt', async () => {
            const res = await uploadViaHttp(publishedLessonId, users.ownerTeacher.token, {
                filename: 'binary.txt',
                contentType: 'text/plain',
                contentBuffer: Buffer.from([0x00, 0xff, 0xfe, 0x01])
            });
            assert.equal(res.status, 400);
            assert.match(res.body.message, /TXT/i);
        });

        await test('rejects file larger than 20 MB with 413', async () => {
            const oversized = Buffer.alloc(20 * 1024 * 1024 + 1024, 0x41);
            oversized.write('%PDF-', 0, 'ascii');
            const res = await uploadViaHttp(publishedLessonId, users.ownerTeacher.token, {
                filename: 'huge.pdf',
                contentType: 'application/pdf',
                contentBuffer: oversized
            });
            assert.equal(res.status, 413);
            assert.equal(res.body.success, false);
        });

        await test('rejects missing file upload with 400', async () => {
            const res = await uploadViaHttp(publishedLessonId, users.ownerTeacher.token, {
                fields: { title: 'No File Attached' }
            });
            assert.equal(res.status, 400);
            assert.equal(res.body.success, false);
        });

        await test('rejects upload to nonexistent lesson with 404', async () => {
            const res = await uploadViaHttp(999999999, users.ownerTeacher.token, {
                filename: 'test.pdf',
                contentType: 'application/pdf',
                contentBuffer: DUMMY_PDF
            });
            assert.equal(res.status, 404);
            assert.equal(res.body.success, false);
        });

        await test('rejects invalid lesson ID with 400', async () => {
            const res = await uploadViaHttp('not-a-number', users.ownerTeacher.token, {
                filename: 'test.pdf',
                contentType: 'application/pdf',
                contentBuffer: DUMMY_PDF
            });
            assert.equal(res.status, 400);
            assert.equal(res.body.success, false);
        });

        // 6. Auth & Authorization checks
        await test('rejects unauthenticated access with 401', async () => {
            const res1 = await request(server, 'GET', `/api/lessons/${publishedLessonId}/materials`);
            const res2 = await request(server, 'GET', `/api/materials/${pdfMaterialId}`);
            const res3 = await request(server, 'GET', `/api/materials/${pdfMaterialId}/download`);
            const res4 = await request(server, 'DELETE', `/api/materials/${pdfMaterialId}`);
            assert.equal(res1.status, 401);
            assert.equal(res2.status, 401);
            assert.equal(res3.status, 401);
            assert.equal(res4.status, 401);
        });

        await test('prevents student, unassigned teacher, and removed teacher from uploading', async () => {
            for (const u of [users.enrolledStudent, users.otherTeacher, users.removedTeacher]) {
                const res = await uploadViaHttp(publishedLessonId, u.token, {
                    filename: 'blocked.pdf',
                    contentType: 'application/pdf',
                    contentBuffer: DUMMY_PDF
                });
                assert.equal(res.status, 403);
            }
        });

        // 7. Retrieve list & single material + student access rules
        await test('enrolled student can list, view, and download published lesson material', async () => {
            const listRes = await request(server, 'GET', `/api/lessons/${publishedLessonId}/materials`, {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` }
            });
            assert.equal(listRes.status, 200);
            assert.equal(listRes.body.data.length, 7);

            const itemRes = await request(server, 'GET', `/api/materials/${pdfMaterialId}`, {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` }
            });
            assert.equal(itemRes.status, 200);
            assert.equal(itemRes.body.data.material_id, pdfMaterialId);

            const dlRes = await request(server, 'GET', `/api/materials/${pdfMaterialId}/download`, {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` }
            });
            assert.equal(dlRes.status, 200);
            assert.equal(dlRes.headers['content-type'], 'application/pdf');
            assert.equal(dlRes.headers['x-content-type-options'], 'nosniff');
            assert.match(dlRes.headers['content-disposition'], /^attachment;/);
            assert.deepEqual(dlRes.buffer, DUMMY_PDF);
        });

        await test('unenrolled student cannot list, view, or download course materials', async () => {
            const r1 = await request(server, 'GET', `/api/lessons/${publishedLessonId}/materials`, {
                headers: { Authorization: `Bearer ${users.unenrolledStudent.token}` }
            });
            const r2 = await request(server, 'GET', `/api/materials/${pdfMaterialId}`, {
                headers: { Authorization: `Bearer ${users.unenrolledStudent.token}` }
            });
            const r3 = await request(server, 'GET', `/api/materials/${pdfMaterialId}/download`, {
                headers: { Authorization: `Bearer ${users.unenrolledStudent.token}` }
            });
            assert.equal(r1.status, 403);
            assert.equal(r2.status, 403);
            assert.equal(r3.status, 403);
        });

        await test('enrolled student cannot access unpublished lesson materials, while teacher can', async () => {
            const upRes = await uploadViaHttp(draftLessonId, users.ownerTeacher.token, {
                filename: 'draft.pdf',
                contentType: 'application/pdf',
                contentBuffer: DUMMY_PDF
            });
            assert.equal(upRes.status, 201);
            const draftMatId = upRes.body.data.material_id;
            uploadedFileUrls.push(upRes.body.data.file_url);

            const studentRes = await request(server, 'GET', `/api/materials/${draftMatId}`, {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` }
            });
            assert.equal(studentRes.status, 403);

            const teacherRes = await request(server, 'GET', `/api/materials/${draftMatId}`, {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` }
            });
            assert.equal(teacherRes.status, 200);
        });

        // 8. Delete authorization + DB & FS deletion consistency
        await test('prevents student and unassigned teacher from deleting material', async () => {
            const r1 = await request(server, 'DELETE', `/api/materials/${pdfMaterialId}`, {
                headers: { Authorization: `Bearer ${users.enrolledStudent.token}` }
            });
            const r2 = await request(server, 'DELETE', `/api/materials/${pdfMaterialId}`, {
                headers: { Authorization: `Bearer ${users.otherTeacher.token}` }
            });
            assert.equal(r1.status, 403);
            assert.equal(r2.status, 403);
        });

        await test('returns 404 when downloading a material whose file is missing on disk', async () => {
            const upRes = await uploadViaHttp(publishedLessonId, users.ownerTeacher.token, {
                filename: 'missing.pdf',
                contentType: 'application/pdf',
                contentBuffer: DUMMY_PDF
            });
            assert.equal(upRes.status, 201);
            const missingMatId = upRes.body.data.material_id;
            const missingUrl = upRes.body.data.file_url;
            uploadedFileUrls.push(missingUrl);

            // Simulate missing file on filesystem
            await localStorageService.deleteFile(missingUrl);

            const dlRes = await request(server, 'GET', `/api/materials/${missingMatId}/download`, {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` }
            });
            assert.equal(dlRes.status, 404);
            assert.equal(dlRes.body.success, false);
        });

        await test('owner teacher deletes material from both MySQL and filesystem', async () => {
            const absPath = localStorageService.resolveSafePath(pdfFileUrl);
            assert.equal(fs.existsSync(absPath), true);

            const delRes = await request(server, 'DELETE', `/api/materials/${pdfMaterialId}`, {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` }
            });
            assert.equal(delRes.status, 200);
            assert.equal(delRes.body.success, true);
            assert.equal(delRes.body.data.file_deleted, true);

            assert.equal(fs.existsSync(absPath), false);

            const [rows] = await pool.execute('SELECT * FROM materials WHERE material_id = ?', [
                pdfMaterialId
            ]);
            assert.equal(rows.length, 0);

            const dlAfter = await request(server, 'GET', `/api/materials/${pdfMaterialId}/download`, {
                headers: { Authorization: `Bearer ${users.ownerTeacher.token}` }
            });
            assert.equal(dlAfter.status, 404);
        });

        await test('admin can upload and delete materials for any course', async () => {
            const upRes = await uploadViaHttp(publishedLessonId, users.admin.token, {
                filename: 'admin.txt',
                contentType: 'text/plain',
                contentBuffer: DUMMY_TXT
            });
            assert.equal(upRes.status, 201);
            const matId = upRes.body.data.material_id;
            uploadedFileUrls.push(upRes.body.data.file_url);

            const delRes = await request(server, 'DELETE', `/api/materials/${matId}`, {
                headers: { Authorization: `Bearer ${users.admin.token}` }
            });
            assert.equal(delRes.status, 200);
            assert.equal(delRes.body.data.file_deleted, true);
        });

        await test('cleans up orphan file if DB insert fails (via injectable storage adapter)', async () => {
            let deletedUrl = null;
            const tooLongFileUrl = `uploads/course-materials/${'x'.repeat(1020)}.pdf`;
            const fakeStorage = {
                async saveFile() {
                    return {
                        storageKey: 'orphan.pdf',
                        fileUrl: tooLongFileUrl
                    };
                },
                async deleteFile(url) {
                    deletedUrl = url;
                    return true;
                }
            };

            await assert.rejects(() =>
                materialService.uploadMaterial(
                    publishedLessonId,
                    users.ownerTeacher.user_id,
                    {
                        originalname: 'orphan.pdf',
                        mimetype: 'application/pdf',
                        buffer: DUMMY_PDF
                    },
                    'Orphan Cleanup Test',
                    fakeStorage
                )
            );
            assert.equal(deletedUrl, tooLongFileUrl);
        });
    } finally {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }

        // Remove all uploaded dummy files from disk
        for (const fileUrl of uploadedFileUrls) {
            try {
                await localStorageService.deleteFile(fileUrl);
            } catch {
                // ignore cleanup errors
            }
        }

        // Delete enrollments first (ON DELETE RESTRICT to courses & users)
        if (createdCourseIds.length > 0) {
            const p = createdCourseIds.map(() => '?').join(',');
            await pool.execute(`DELETE FROM enrollments WHERE course_id IN (${p})`, createdCourseIds);
            // Cascading delete removes modules -> lessons -> materials & course_instructors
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
