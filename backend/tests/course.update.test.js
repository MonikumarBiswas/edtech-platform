const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../app');
const { pool } = require('../config/db');
const { errorHandler } = require('../middlewares/error.middleware');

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

describe('PUT /api/courses/:courseId (TE-04 Update Course)', () => {
    let server;
    const createdCourseIds = [];
    let testCourseId;
    let initialCreatedAt;
    let initialUpdatedAt;

    before(async () => {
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
        testCourseId = courseRes.insertId;
        createdCourseIds.push(testCourseId);

        const [courseRows] = await pool.execute(
            'SELECT created_at, updated_at FROM courses WHERE course_id = ?',
            [testCourseId]
        );
        initialCreatedAt = new Date(courseRows[0].created_at).getTime();
        initialUpdatedAt = new Date(courseRows[0].updated_at).getTime();

        server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
    });

    after(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }

        if (createdCourseIds.length > 0) {
            const placeholders = createdCourseIds.map(() => '?').join(',');
            await pool.execute(
                `DELETE FROM courses WHERE course_id IN (${placeholders})`,
                createdCourseIds
            );
        }

        await pool.end();
    });

    it('preserves existing GET / health route', async () => {
        const res = await request(server, 'GET', '/');
        assert.equal(res.status, 200);
        assert.equal(res.text, ' welcome to the era of Biology.!');
    });

    it('returns 400 when course ID is missing', async () => {
        const res = await request(server, 'PUT', '/api/courses/', {
            json: { course_name: 'Missing ID' }
        });
        assert.equal(res.status, 400);
        assert.equal(res.body.success, false);
        assert.match(res.body.message, /required/i);
    });

    it('returns 400 for invalid course IDs', async () => {
        const invalidIds = ['abc', '0', '-5', '1.5', '12abc', '9223372036854775808'];
        for (const id of invalidIds) {
            const res = await request(server, 'PUT', `/api/courses/${id}`, {
                json: { course_name: 'Invalid ID' }
            });
            assert.equal(res.status, 400, `Expected 400 for courseId=${id}`);
            assert.equal(res.body.success, false);
        }
    });

    it('returns 404 when course does not exist', async () => {
        const res = await request(server, 'PUT', '/api/courses/999999999', {
            json: { course_name: 'Non-existent Course' }
        });
        assert.equal(res.status, 404);
        assert.equal(res.body.success, false);
    });

    it('returns 400 for malformed JSON body', async () => {
        const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
            rawBody: '{"course_name": "Broken JSON"'
        });
        assert.equal(res.status, 400);
        assert.equal(res.body.success, false);
    });

    it('returns 400 for empty update payload', async () => {
        const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
            json: {}
        });
        assert.equal(res.status, 400);
        assert.equal(res.body.success, false);
    });

    it('returns 400 when attempting to modify restricted/system fields', async () => {
        const restrictedCases = [
            { course_id: 999 },
            { teacher_id: 2 },
            { owner_id: 2 },
            { instructor_id: 2 },
            { created_at: '2020-01-01 00:00:00' },
            { updated_at: '2020-01-01 00:00:00' }
        ];
        for (const payload of restrictedCases) {
            const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
                json: payload
            });
            assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}`);
            assert.equal(res.body.success, false);
            assert.match(res.body.message, /restricted/i);
        }
    });

    it('returns 400 for unsupported fields', async () => {
        const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
            json: { category: 'Science', thumbnail: 'img.png' }
        });
        assert.equal(res.status, 400);
        assert.equal(res.body.success, false);
        assert.match(res.body.message, /Unsupported/i);
    });

    it('returns 400 for invalid field values', async () => {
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
                json: payload
            });
            assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}`);
            assert.equal(res.body.success, false);
        }
    });

    it('performs a full course update and preserves created_at', async () => {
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

        const [rows] = await pool.execute(
            'SELECT course_name, description, syllabus, duration, price, status FROM courses WHERE course_id = ?',
            [testCourseId]
        );
        assert.equal(rows[0].course_name, payload.course_name);
        assert.equal(rows[0].price, '49.90');
        assert.equal(rows[0].status, 'PUBLISHED');
    });

    it('supports partial updates without overwriting omitted fields', async () => {
        const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
            json: {
                price: '0',
                status: 'archived'
            }
        });

        assert.equal(res.status, 200);
        assert.equal(res.body.success, true);
        assert.equal(res.body.data.course_name, 'Advanced Molecular Biology');
        assert.equal(res.body.data.duration, '12 weeks');
        assert.equal(res.body.data.price, '0.00');
        assert.equal(res.body.data.status, 'ARCHIVED');
    });

    it('prevents SQL injection via parameterized queries', async () => {
        const injection = "Biology'; DROP TABLE courses; --";
        const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
            json: { course_name: injection }
        });

        assert.equal(res.status, 200);
        assert.equal(res.body.data.course_name, injection);

        const [rows] = await pool.execute('SELECT course_name FROM courses WHERE course_id = ?', [
            testCourseId
        ]);
        assert.equal(rows[0].course_name, injection);
    });

    it('allows clearing nullable fields with null', async () => {
        const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
            json: {
                description: null,
                syllabus: null,
                duration: null
            }
        });

        assert.equal(res.status, 200);
        assert.equal(res.body.data.description, null);
        assert.equal(res.body.data.syllabus, null);
        assert.equal(res.body.data.duration, null);
    });

    it('handles no-op updates cleanly', async () => {
        const res = await request(server, 'PUT', `/api/courses/${testCourseId}`, {
            json: {
                course_name: "Biology'; DROP TABLE courses; --",
                status: 'ARCHIVED'
            }
        });

        assert.equal(res.status, 200);
        assert.equal(res.body.success, true);
        assert.equal(res.body.data.status, 'ARCHIVED');
    });

    it('returns sanitized 500 JSON for unexpected database errors', () => {
        let statusCode = null;
        let jsonBody = null;
        const originalError = console.error;
        console.error = () => {};

        try {
            const res = {
                headersSent: false,
                status(code) {
                    statusCode = code;
                    return this;
                },
                json(payload) {
                    jsonBody = payload;
                    return this;
                }
            };

            errorHandler(new Error('ER_ACCESS_DENIED_ERROR: secret db detail'), {}, res, () => {});
        } finally {
            console.error = originalError;
        }

        assert.equal(statusCode, 500);
        assert.deepEqual(jsonBody, {
            success: false,
            message: 'Internal server error.'
        });
    });
});
