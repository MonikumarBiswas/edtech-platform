const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../config/db');
const {
    findUserAuthContext,
    isActiveCourseInstructor
} = require('../models/course.model');
const {
    findLessonWithCourse,
    findLessonWithCourseForUpdate,
    isStudentEnrolled,
    createVideoAsset,
    findVideoAssetById,
    findVideoAssetWithContextById,
    findVideoAssetByLessonId,
    associateVideoWithLesson,
    detachVideoFromLesson,
    countVideoReferences,
    deleteVideoAsset
} = require('../models/video.model');
const videoStorageService = require('./storage/videoStorageService');

const MAX_BIGINT = 9223372036854775807n;

const createHttpError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const parsePositiveBigInt = (rawValue, errorMessage, statusCode = 400) => {
    if (rawValue === undefined || rawValue === null) {
        throw createHttpError(errorMessage, statusCode);
    }

    if (typeof rawValue === 'number') {
        if (!Number.isSafeInteger(rawValue) || rawValue <= 0) {
            throw createHttpError(errorMessage, statusCode);
        }
        return String(rawValue);
    }

    const trimmed = String(rawValue).trim();
    if (!/^\d+$/.test(trimmed)) {
        throw createHttpError(errorMessage, statusCode);
    }

    const parsed = BigInt(trimmed);
    if (parsed < 1n || parsed > MAX_BIGINT) {
        throw createHttpError(errorMessage, statusCode);
    }

    return parsed.toString();
};

const getActiveUserContext = async (rawUserId) => {
    const userId = parsePositiveBigInt(rawUserId, 'Invalid token payload.', 401);
    const userContext = await findUserAuthContext(userId);

    if (!userContext) {
        throw createHttpError('User account not found.', 401);
    }

    if (String(userContext.status).toUpperCase() !== 'ACTIVE') {
        throw createHttpError('Your account is not active.', 403);
    }

    return { userId, roles: userContext.roles };
};

const assertCanManageLessonVideos = async ({ userId, roles }, courseId) => {
    if (roles.includes('ADMIN')) {
        return;
    }

    if (roles.includes('TEACHER')) {
        const isAssigned = await isActiveCourseInstructor(courseId, userId);
        if (isAssigned) {
            return;
        }
    }

    throw createHttpError(
        'Forbidden. Only authorized instructors or admins can manage lesson videos.',
        403
    );
};

const assertCanViewLessonVideo = async ({ userId, roles }, context) => {
    if (roles.includes('ADMIN')) {
        return;
    }

    if (roles.includes('TEACHER')) {
        const isAssigned = await isActiveCourseInstructor(context.course_id, userId);
        if (isAssigned) {
            return;
        }
    }

    if (roles.includes('STUDENT')) {
        if (
            String(context.course_status).toUpperCase() === 'PUBLISHED'
            && Boolean(context.is_published)
        ) {
            const enrolled = await isStudentEnrolled(context.course_id, userId);
            if (enrolled) {
                return;
            }
        }
    }

    throw createHttpError(
        'Forbidden. You do not have permission to access this lesson video.',
        403
    );
};

const validateMp4File = async (file) => {
    if (!file || !file.path) {
        throw createHttpError(
            'No video uploaded. Please attach a file using the "video" form field.',
            400
        );
    }

    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.mp4') {
        throw createHttpError('Unsupported video format. Only MP4 video files are allowed.', 400);
    }

    const mime = String(file.mimetype || '').toLowerCase();
    if (mime !== 'video/mp4') {
        throw createHttpError('Invalid MIME type. The uploaded file must be video/mp4.', 400);
    }

    const handle = await fs.promises.open(file.path, 'r');
    try {
        const header = Buffer.alloc(12);
        const { bytesRead } = await handle.read(header, 0, header.length, 0);
        if (
            bytesRead < 12
            || header.subarray(4, 8).toString('ascii') !== 'ftyp'
        ) {
            throw createHttpError('Invalid MP4 file content.', 400);
        }
    } finally {
        await handle.close();
    }

    const stats = await fs.promises.stat(file.path);
    if (!stats.isFile() || stats.size === 0) {
        throw createHttpError('A non-empty MP4 video is required.', 400);
    }

    return {
        storageKey: path.basename(file.path),
        size: stats.size,
        mimeType: 'video/mp4'
    };
};

const formatVideoResponse = (video) => {
    if (!video) {
        return null;
    }

    return {
        video_asset_id: video.video_asset_id,
        provider: video.provider,
        processing_status: video.processing_status,
        thumbnail_url: video.thumbnail_url,
        playback_url: `/api/videos/${video.video_asset_id}/stream`,
        created_at: video.created_at
    };
};

const authorizeVideoUpload = async (rawLessonId, rawUserId) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const lessonId = parsePositiveBigInt(
        rawLessonId,
        'Invalid lesson ID. Lesson ID must be a positive integer.',
        400
    );

    const lessonContext = await findLessonWithCourse(lessonId);
    if (!lessonContext) {
        throw createHttpError('Lesson not found.', 404);
    }

    await assertCanManageLessonVideos(userCtx, lessonContext.course_id);
    return { lessonId, userCtx };
};

const uploadVideo = async (
    rawLessonId,
    rawUserId,
    file,
    storage = videoStorageService
) => {
    let validatedFile;
    try {
        const { lessonId, userCtx } = await authorizeVideoUpload(rawLessonId, rawUserId);
        await storage.ensureStorageDir();
        validatedFile = await validateMp4File(file);

        const connection = await pool.getConnection();
        let oldAsset = null;
        let oldAssetDeleted = false;

        try {
            await connection.beginTransaction();
            const lessonContext = await findLessonWithCourseForUpdate(
                lessonId,
                connection
            );

            if (!lessonContext) {
                throw createHttpError('Lesson not found.', 404);
            }

            await assertCanManageLessonVideos(userCtx, lessonContext.course_id);

            oldAsset = lessonContext.video_asset_id
                ? await findVideoAssetById(lessonContext.video_asset_id, connection)
                : null;

            const videoAssetId = await createVideoAsset({
                uploadedBy: userCtx.userId,
                providerAssetId: validatedFile.storageKey,
                playbackId: `local:${validatedFile.storageKey}`
            }, connection);

            await associateVideoWithLesson(lessonId, videoAssetId, connection);

            if (oldAsset) {
                const remainingReferences = await countVideoReferences(
                    oldAsset.video_asset_id,
                    connection
                );
                if (remainingReferences === 0) {
                    oldAssetDeleted = await deleteVideoAsset(
                        oldAsset.video_asset_id,
                        connection
                    ) > 0;
                }
            }

            const created = await findVideoAssetById(videoAssetId, connection);
            await connection.commit();

            if (oldAsset && oldAssetDeleted) {
                try {
                    await storage.deleteFile(oldAsset.provider_asset_id);
                } catch (cleanupError) {
                    console.error(
                        `Old video ${oldAsset.video_asset_id} could not be removed from storage:`,
                        cleanupError.message
                    );
                }
            }

            return formatVideoResponse(created);
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    } catch (error) {
        if (file?.path) {
            try {
                await fs.promises.unlink(file.path);
            } catch (cleanupError) {
                if (cleanupError.code !== 'ENOENT') {
                    console.error('Failed to clean up video after upload failure:', cleanupError.message);
                }
            }
        }
        throw error;
    }
};

const getLessonVideo = async (rawLessonId, rawUserId) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const lessonId = parsePositiveBigInt(
        rawLessonId,
        'Invalid lesson ID. Lesson ID must be a positive integer.',
        400
    );

    const lessonContext = await findLessonWithCourse(lessonId);
    if (!lessonContext) {
        throw createHttpError('Lesson not found.', 404);
    }

    await assertCanViewLessonVideo(userCtx, lessonContext);

    if (!lessonContext.video_asset_id) {
        throw createHttpError('Video not found for this lesson.', 404);
    }

    const video = await findVideoAssetByLessonId(lessonId);
    if (!video) {
        throw createHttpError('Video not found.', 404);
    }

    return formatVideoResponse(video);
};

const getVideoStream = async (
    rawVideoAssetId,
    rawUserId,
    storage = videoStorageService
) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const videoAssetId = parsePositiveBigInt(
        rawVideoAssetId,
        'Invalid video asset ID.',
        400
    );

    const videoContext = await findVideoAssetWithContextById(videoAssetId);
    if (!videoContext) {
        throw createHttpError('Video not found.', 404);
    }

    await assertCanViewLessonVideo(userCtx, videoContext);

    if (videoContext.provider !== 'LOCAL' || !videoContext.provider_asset_id) {
        throw createHttpError('Video is not available for local streaming.', 404);
    }

    const storedFile = await storage.getFile(videoContext.provider_asset_id);
    return {
        videoAssetId,
        size: storedFile.size,
        createReadStream: storedFile.createReadStream
    };
};

const deleteVideo = async (
    rawLessonId,
    rawUserId,
    storage = videoStorageService
) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const lessonId = parsePositiveBigInt(
        rawLessonId,
        'Invalid lesson ID. Lesson ID must be a positive integer.',
        400
    );

    const lessonContext = await findLessonWithCourse(lessonId);
    if (!lessonContext) {
        throw createHttpError('Lesson not found.', 404);
    }

    await assertCanManageLessonVideos(userCtx, lessonContext.course_id);

    if (!lessonContext.video_asset_id) {
        throw createHttpError('Video not found for this lesson.', 404);
    }

    const videoAsset = await findVideoAssetById(lessonContext.video_asset_id);
    if (!videoAsset) {
        throw createHttpError('Video not found.', 404);
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await detachVideoFromLesson(lessonId, connection);

        const remainingReferences = await countVideoReferences(
            videoAsset.video_asset_id,
            connection
        );

        let databaseDeleted = false;
        if (remainingReferences === 0) {
            databaseDeleted = await deleteVideoAsset(
                videoAsset.video_asset_id,
                connection
            ) > 0;
        }

        await connection.commit();

        let fileDeleted = false;
        if (databaseDeleted) {
            try {
                fileDeleted = await storage.deleteFile(videoAsset.provider_asset_id);
            } catch (storageError) {
                console.error(
                    `Video ${videoAsset.video_asset_id} deleted from DB, but local file cleanup failed:`,
                    storageError.message
                );
            }
        }

        return {
            video_asset_id: videoAsset.video_asset_id,
            database_deleted: databaseDeleted,
            file_deleted: fileDeleted
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

module.exports = {
    validateMp4File,
    authorizeVideoUpload,
    uploadVideo,
    getLessonVideo,
    getVideoStream,
    deleteVideo
};
