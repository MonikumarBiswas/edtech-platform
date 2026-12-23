// Integration tests for local course video upload and range streaming.
// Run from the backend directory:
//   node test-video-module.js

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');

const envPath = path.resolve(__dirname, '.env');
dotenv.config({ path: envPath });

const requiredEnvVars = [
    'DATABASE_HOST',
    'DATABASE_USER',
    'DATABASE_PASSWORD',
    'DATABASE_NAME',
    'JWT_SECRET'
];

const missingEnvVars = requiredEnvVars.filter(
    (key) => process.env[key] === undefined || process.env[key] === ''
);

if (missingEnvVars.length > 0) {
    console.error(`Missing environment variable(s): ${missingEnvVars.join(', ')}`);
    process.exit(1);
}

process.env.VIDEO_MAX_FILE_SIZE_BYTES = '65536';

const app = require('./app');
const { pool } = require('./config/db');
const videoStorage = require('./services/storage/videoStorageService');

const makeToken = (userId, tokenVersion = 1) =>
    jwt.sign(
        { sub: String(userId), token_version: tokenVersion },
        process.env.JWT_SECRET,
        { expiresIn: '1h', algorithm: 'HS256' }
    );

const buildMultipartBody = ({ fieldName, filename, contentType, contentBuffer }) => {
    const boundary = `----EduTechVideoTest${Date.now()}${Math.random().toString(16).slice(2)}`;
    const head = Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\n` +
        `Content-Type: ${contentType}\r\n\r\n`
    );
    const tail = Buffer.from(`\r\n--${boundary}--\r\n`);

    return {
        boundary,
        body: contentBuffer
            ? Buffer.concat([head, contentBuffer, tail])
            : Buffer.from(`--${boundary}--\r\n`)
    };
};

const request = (server, method, urlPath, { headers = {}, body = null } = {}) =>
    new Promise((resolve, reject) => {
        const address = server.address();
        const reqHeaders = { ...headers };

        if (body !== null && reqHeaders['Content-Length'] === undefined) {
            reqHeaders['Content-Length'] = body.length;
        }

        const req = http.request({
            hostname: '127.0.0.1',
            port: address.port,
            path: urlPath,
            method,
            headers: reqHeaders
        }, (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => {
                const buffer = Buffer.concat(chunks);
                let parsed = null;
                try {
                    parsed = JSON.parse(buffer.toString('utf8'));
                } catch {
                    parsed = null;
                }
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    buffer,
                    body: parsed
                });
            });
        });

        req.on('error', reject);
        if (body !== null) {
            req.write(body);
        }
        req.end();
    });

const DUMMY_MP4 = Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x18]),
    Buffer.from('ftyp'),
    Buffer.from('mp42'),
    Buffer.from([0x00, 0x00, 0x00, 0x00]),
    Buffer.from('mp42')
]);

const runTests = async () => {
    let server;
    let passed = 0;
    let failed = 0;
    const createdUserIds = [];
    const createdCourseIds = [];
    const uploadedStorageKeys = [];
    const roleIds = {};
    let users = {};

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

    const createUser = async (tag, roleName) => {
        const email = `video_test_${tag}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
        const [result] = await pool.execute(
            `INSERT INTO users
                (email, name, password_hash, status)
             VALUES (?, ?, ?, 'active')`,
            [email, `Video Test ${tag}`, 'test_hash_not_for_login']
        );

        const userId = result.insertId;
        createdUserIds.push(userId);

        await pool.execute(
            `INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)`,
            [userId, roleIds[roleName]]
        );

        return {
            user_id: userId,
            token: makeToken(userId)
        };
    };

    const uploadVideo = (lessonId, token, options) => {
        const multipart = buildMultipartBody(options);
        const headers = {
            'Content-Type': `multipart/form-data; boundary=${multipart.boundary}`
        };
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }
        return request(server, 'POST', `/api/lessons/${lessonId}/video`, {
            headers,
            body: multipart.body
        });
    };

    try {
        const [roles] = await pool.execute('SELECT role_id, role_name FROM roles');
        for (const row of roles) {
            roleIds[row.role_name.toUpperCase()] = row.role_id;
        }

        assert.ok(roleIds.ADMIN && roleIds.TEACHER && roleIds.STUDENT);

        users.owner = await createUser('owner', 'TEACHER');
        users.other = await createUser('other', 'TEACHER');
        users.student = await createUser('student', 'STUDENT');
        users.admin = await createUser('admin', 'ADMIN');

        const [courseResult] = await pool.execute(
            `INSERT INTO courses (course_name, description, price, status)
             VALUES (?, ?, ?, 'PUBLISHED')`,
            ['Video Test Course', 'Local video integration test', '0.00']
        );
        const courseId = courseResult.insertId;
        createdCourseIds.push(courseId);

        await pool.execute(
            `INSERT INTO course_instructors (course_id, teacher_id, removed_at)
             VALUES (?, ?, NULL)`,
            [courseId, users.owner.user_id]
        );

        await pool.execute(
            `INSERT INTO enrollments (user_id, course_id, enrollment_source, status)
             VALUES (?, ?, 'TEST', 'ACTIVE')`,
            [users.student.user_id, courseId]
        );

        const [moduleResult] = await pool.execute(
            `INSERT INTO modules (course_id, title, position)
             VALUES (?, 'Video Test Module', 1)`,
            [courseId]
        );
        const moduleId = moduleResult.insertId;

        const [lessonResult] = await pool.execute(
            `INSERT INTO lessons (module_id, title, position, is_published)
             VALUES (?, 'Video Test Lesson', 1, TRUE)`,
            [moduleId]
        );
        const lessonId = lessonResult.insertId;

        server = await new Promise((resolve) => {
            const runningServer = app.listen(0, '127.0.0.1', () => resolve(runningServer));
        });

        let videoAssetId;
        let firstStorageKey;

        await test('owner teacher uploads MP4 and lesson/database metadata are linked', async () => {
            const response = await uploadVideo(lessonId, users.owner.token, {
                fieldName: 'video',
                filename: 'lesson.mp4',
                contentType: 'video/mp4',
                contentBuffer: DUMMY_MP4
            });

            assert.equal(response.status, 201);
            assert.equal(response.body.success, true);
            assert.equal(response.body.data.provider, 'LOCAL');
            assert.equal(response.body.data.processing_status, 'READY');
            assert.equal(response.body.data.thumbnail_url, null);
            assert.equal(
                response.body.data.playback_url,
                `/api/videos/${response.body.data.video_asset_id}/stream`
            );

            videoAssetId = response.body.data.video_asset_id;

            const [assetRows] = await pool.execute(
                `SELECT * FROM video_assets WHERE video_asset_id = ?`,
                [videoAssetId]
            );
            assert.equal(assetRows.length, 1);
            assert.equal(assetRows[0].provider, 'LOCAL');
            assert.equal(assetRows[0].processing_status, 'READY');
            firstStorageKey = assetRows[0].provider_asset_id;
            uploadedStorageKeys.push(firstStorageKey);

            const uploadedAbsolutePath = videoStorage.resolveSafePath(firstStorageKey);
            assert.equal(
                fs.existsSync(uploadedAbsolutePath),
                true,
                `Uploaded video file missing: ${uploadedAbsolutePath}`
            );

            const [lessonRows] = await pool.execute(
                `SELECT video_asset_id FROM lessons WHERE lesson_id = ?`,
                [lessonId]
            );
            assert.equal(lessonRows[0].video_asset_id, videoAssetId);
        });

        await test('GET lesson video returns metadata and playback URL', async () => {
            const response = await request(
                server,
                'GET',
                `/api/lessons/${lessonId}/video`,
                { headers: { Authorization: `Bearer ${users.owner.token}` } }
            );
            assert.equal(response.status, 200);
            assert.equal(response.body.data.video_asset_id, videoAssetId);
        });

        await test('stream supports full and range HTTP responses', async () => {
            const full = await request(
                server,
                'GET',
                `/api/videos/${videoAssetId}/stream`,
                { headers: { Authorization: `Bearer ${users.owner.token}` } }
            );
            assert.equal(full.status, 200);
            assert.equal(full.headers['accept-ranges'], 'bytes');
            assert.equal(full.headers['content-length'], String(DUMMY_MP4.length));

            const range = await request(
                server,
                'GET',
                `/api/videos/${videoAssetId}/stream`,
                {
                    headers: {
                        Authorization: `Bearer ${users.owner.token}`,
                        Range: 'bytes=0-7'
                    }
                }
            );
            assert.equal(range.status, 206);
            assert.equal(range.headers['accept-ranges'], 'bytes');
            assert.equal(range.headers['content-range'], `bytes 0-7/${DUMMY_MP4.length}`);
            assert.equal(range.headers['content-length'], '8');
            assert.equal(range.buffer.length, 8);
        });

        await test('unauthorized student and unassigned teacher cannot upload', async () => {
            const studentResponse = await uploadVideo(lessonId, users.student.token, {
                fieldName: 'video',
                filename: 'student.mp4',
                contentType: 'video/mp4',
                contentBuffer: DUMMY_MP4
            });
            assert.equal(studentResponse.status, 403);

            const teacherResponse = await uploadVideo(lessonId, users.other.token, {
                fieldName: 'video',
                filename: 'other.mp4',
                contentType: 'video/mp4',
                contentBuffer: DUMMY_MP4
            });
            assert.equal(teacherResponse.status, 403);
        });

        await test('invalid extension, MIME type, and oversized file are rejected', async () => {
            const extensionResponse = await uploadVideo(lessonId, users.owner.token, {
                fieldName: 'video',
                filename: 'lesson.mov',
                contentType: 'video/mp4',
                contentBuffer: DUMMY_MP4
            });
            assert.equal(extensionResponse.status, 400);

            const mimeResponse = await uploadVideo(lessonId, users.owner.token, {
                fieldName: 'video',
                filename: 'lesson.mp4',
                contentType: 'application/octet-stream',
                contentBuffer: DUMMY_MP4
            });
            assert.equal(mimeResponse.status, 400);

            const oversizedResponse = await uploadVideo(lessonId, users.owner.token, {
                fieldName: 'video',
                filename: 'large.mp4',
                contentType: 'video/mp4',
                contentBuffer: Buffer.alloc(65537)
            });
            assert.equal(oversizedResponse.status, 413);
        });

        await test('missing video and invalid MP4 content are rejected', async () => {
            const missingMultipart = buildMultipartBody({
                fieldName: 'title',
                filename: 'ignored.txt',
                contentType: 'text/plain',
                contentBuffer: Buffer.from('ignored')
            });
            const missingResponse = await request(
                server,
                'POST',
                `/api/lessons/${lessonId}/video`,
                {
                    headers: {
                        Authorization: `Bearer ${users.owner.token}`,
                        'Content-Type': `multipart/form-data; boundary=${missingMultipart.boundary}`
                    },
                    body: missingMultipart.body
                }
            );
            assert.equal(missingResponse.status, 400);

            const invalidResponse = await uploadVideo(lessonId, users.owner.token, {
                fieldName: 'video',
                filename: 'fake.mp4',
                contentType: 'video/mp4',
                contentBuffer: Buffer.from('not an mp4 file')
            });
            assert.equal(invalidResponse.status, 400);
        });

        await test('authorized replacement removes old asset and local file', async () => {
            const replacement = await uploadVideo(lessonId, users.owner.token, {
                fieldName: 'video',
                filename: 'replacement.mp4',
                contentType: 'video/mp4',
                contentBuffer: DUMMY_MP4
            });
            assert.equal(replacement.status, 201);

            const replacementAssetId = replacement.body.data.video_asset_id;
            assert.notEqual(replacementAssetId, videoAssetId);

            const [oldAssetRows] = await pool.execute(
                `SELECT 1 FROM video_assets WHERE video_asset_id = ?`,
                [videoAssetId]
            );
            assert.equal(oldAssetRows.length, 0);
            assert.equal(fs.existsSync(videoStorage.resolveSafePath(firstStorageKey)), false);

            videoAssetId = replacementAssetId;
            const [replacementRows] = await pool.execute(
                `SELECT provider_asset_id FROM video_assets WHERE video_asset_id = ?`,
                [videoAssetId]
            );
            uploadedStorageKeys.push(replacementRows[0].provider_asset_id);
        });

        await test('delete removes lesson link, database record, and local file', async () => {
            const [before] = await pool.execute(
                `SELECT provider_asset_id FROM video_assets WHERE video_asset_id = ?`,
                [videoAssetId]
            );
            const storageKey = before[0].provider_asset_id;

            const response = await request(
                server,
                'DELETE',
                `/api/lessons/${lessonId}/video`,
                { headers: { Authorization: `Bearer ${users.owner.token}` } }
            );
            assert.equal(response.status, 200);
            assert.equal(response.body.data.database_deleted, true);
            assert.equal(response.body.data.file_deleted, true);

            const [assetRows] = await pool.execute(
                `SELECT 1 FROM video_assets WHERE video_asset_id = ?`,
                [videoAssetId]
            );
            assert.equal(assetRows.length, 0);

            const [lessonRows] = await pool.execute(
                `SELECT video_asset_id FROM lessons WHERE lesson_id = ?`,
                [lessonId]
            );
            assert.equal(lessonRows[0].video_asset_id, null);
            assert.equal(fs.existsSync(videoStorage.resolveSafePath(storageKey)), false);
        });

        await test('admin can upload and delete a lesson video', async () => {
            const upload = await uploadVideo(lessonId, users.admin.token, {
                fieldName: 'video',
                filename: 'admin.mp4',
                contentType: 'video/mp4',
                contentBuffer: DUMMY_MP4
            });
            assert.equal(upload.status, 201);

            const adminAssetId = upload.body.data.video_asset_id;
            const [assetRows] = await pool.execute(
                `SELECT provider_asset_id FROM video_assets WHERE video_asset_id = ?`,
                [adminAssetId]
            );
            uploadedStorageKeys.push(assetRows[0].provider_asset_id);

            const remove = await request(
                server,
                'DELETE',
                `/api/lessons/${lessonId}/video`,
                { headers: { Authorization: `Bearer ${users.admin.token}` } }
            );
            assert.equal(remove.status, 200);
        });
    } finally {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }

        for (const storageKey of [...new Set(uploadedStorageKeys)]) {
            try {
                await videoStorage.deleteFile(storageKey);
            } catch {
                // Ignore cleanup errors in the test runner.
            }
        }

        if (createdCourseIds.length > 0) {
            const placeholders = createdCourseIds.map(() => '?').join(',');
            await pool.execute(
                `DELETE FROM enrollments WHERE course_id IN (${placeholders})`,
                createdCourseIds
            );
            await pool.execute(
                `DELETE FROM courses WHERE course_id IN (${placeholders})`,
                createdCourseIds
            );
        }

        if (createdUserIds.length > 0) {
            const placeholders = createdUserIds.map(() => '?').join(',');
            await pool.execute(
                `DELETE FROM video_assets WHERE uploaded_by IN (${placeholders})`,
                createdUserIds
            );
            await pool.execute(
                `DELETE FROM users WHERE user_id IN (${placeholders})`,
                createdUserIds
            );
        }

        await pool.end();
    }

    console.log(`\nSummary: ${passed} passed, ${failed} failed`);
    if (failed > 0) {
        process.exitCode = 1;
    }
};

runTests().catch((error) => {
    console.error('Fatal test runner error:', error);
    process.exitCode = 1;
});
