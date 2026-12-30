const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { pool } = require('../config/db');
const {
    findUserAuthContext,
    isActiveCourseInstructor
} = require('../models/course.model');
const { canStudentAccessCourse } = require('./courseAccess.service');
const {
    createVideoAsset,
    updateVideoPlaybackId,
    linkVideoToLesson,
    unlinkVideoFromLesson,
    findLessonVideoContext,
    findLessonForUpdate,
    findVideoAssetById,
    findLessonsReferencingVideoAsset,
    countLessonsUsingVideoAsset,
    deleteVideoAssetById
} = require('../models/video.model');
const {
    validateMp4FileSignature,
    getVideoStreamInfo,
    deleteVideoFile
} = require('./storage/localVideoStorageService');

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

const assertTeacherOwnsCourse = async ({ userId, roles }, courseId) => {
    if (!roles.includes('TEACHER')) {
        throw createHttpError(
            'Forbidden. Only assigned teachers can upload or manage lesson videos.',
            403
        );
    }

    const isAssigned = await isActiveCourseInstructor(courseId, userId);
    if (!isAssigned) {
        throw createHttpError(
            'Forbidden. You do not have permission to manage videos for this course.',
            403
        );
    }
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
        const isPublishedCourse = String(context.course_status).toUpperCase() === 'PUBLISHED';
        const isPublishedLesson = Boolean(context.is_published);

        if (isPublishedCourse && isPublishedLesson) {
            const enrolled = await canStudentAccessCourse(context.course_id, userId);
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

const resolveLessonAndVerifyChain = async (rawLessonId, rawCourseId = null, rawModuleId = null) => {
    const lessonId = parsePositiveBigInt(
        rawLessonId,
        'Invalid lesson ID. Lesson ID must be a positive integer.',
        400
    );

    let expectedCourseId = null;
    if (rawCourseId !== null && rawCourseId !== undefined) {
        expectedCourseId = parsePositiveBigInt(
            rawCourseId,
            'Invalid course ID. Course ID must be a positive integer.',
            400
        );
    }

    let expectedModuleId = null;
    if (rawModuleId !== null && rawModuleId !== undefined) {
        expectedModuleId = parsePositiveBigInt(
            rawModuleId,
            'Invalid module ID. Module ID must be a positive integer.',
            400
        );
    }

    const lessonContext = await findLessonVideoContext(lessonId);
    if (!lessonContext) {
        throw createHttpError('Lesson not found.', 404);
    }

    if (expectedCourseId !== null && String(lessonContext.course_id) !== expectedCourseId) {
        throw createHttpError('Lesson does not belong to the specified course.', 404);
    }

    if (expectedModuleId !== null && String(lessonContext.module_id) !== expectedModuleId) {
        throw createHttpError('Lesson does not belong to the specified module.', 404);
    }

    return { lessonId, lessonContext };
};

const formatVideoMetadata = (lessonContext) => {
    if (!lessonContext.video_asset_id) {
        return null;
    }

    return {
        video_asset_id: lessonContext.video_asset_id,
        lesson_id: lessonContext.lesson_id,
        provider: lessonContext.provider,
        provider_asset_id: lessonContext.provider_asset_id,
        playback_id: lessonContext.playback_id,
        thumbnail_url: lessonContext.thumbnail_url,
        processing_status: lessonContext.processing_status,
        playback_url: `/api/videos/${lessonContext.video_asset_id}/stream`,
        created_at: lessonContext.video_created_at
    };
};

/**
 * Pre-upload authorization check executed BEFORE Multer writes a large video to disk.
 */
const authorizeVideoUpload = async (
    rawLessonId,
    rawUserId,
    rawCourseId = null,
    rawModuleId = null
) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const { lessonId, lessonContext } = await resolveLessonAndVerifyChain(
        rawLessonId,
        rawCourseId,
        rawModuleId
    );

    await assertTeacherOwnsCourse(userCtx, lessonContext.course_id);

    return { userCtx, lessonId, lessonContext };
};

const uploadLessonVideo = async (
    rawLessonId,
    rawUserId,
    file,
    { courseId = null, moduleId = null } = {}
) => {
    if (!file || !file.filename) {
        throw createHttpError('No video file uploaded. Please attach an MP4 file using the "video" field.', 400);
    }

    const storageKey = file.filename;

    try {
        const { userCtx, lessonId } = await authorizeVideoUpload(
            rawLessonId,
            rawUserId,
            courseId,
            moduleId
        );

        const isValidMp4 = await validateMp4FileSignature(storageKey);
        if (!isValidMp4) {
            throw createHttpError('Invalid MP4 file content.', 400);
        }

        let previousVideoToCleanup = null;
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const lockedLesson = await findLessonForUpdate(lessonId, connection);
            if (!lockedLesson) {
                throw createHttpError('Lesson not found.', 404);
            }

            const previousAssetId = lockedLesson.video_asset_id;

            const newVideoAssetId = await createVideoAsset(
                {
                    uploadedBy: userCtx.userId,
                    provider: 'LOCAL',
                    providerAssetId: storageKey,
                    playbackId: null,
                    thumbnailUrl: null,
                    processingStatus: 'READY'
                },
                connection
            );

            const playbackPath = `/api/videos/${newVideoAssetId}/stream`;
            await updateVideoPlaybackId(newVideoAssetId, playbackPath, connection);
            await linkVideoToLesson(lessonId, newVideoAssetId, connection);

            if (previousAssetId) {
                const remainingRefs = await countLessonsUsingVideoAsset(previousAssetId, connection);
                if (remainingRefs === 0) {
                    const prevAsset = await findVideoAssetById(previousAssetId, connection);
                    await deleteVideoAssetById(previousAssetId, connection);
                    if (prevAsset && prevAsset.provider === 'LOCAL' && prevAsset.provider_asset_id) {
                        previousVideoToCleanup = prevAsset.provider_asset_id;
                    }
                }
            }

            await connection.commit();
        } catch (dbError) {
            await connection.rollback();
            throw dbError;
        } finally {
            connection.release();
        }

        if (previousVideoToCleanup && previousVideoToCleanup !== storageKey) {
            await deleteVideoFile(previousVideoToCleanup).catch((err) => {
                console.error('Failed to delete replaced video file:', err.message);
            });
        }

        const updatedContext = await findLessonVideoContext(lessonId);
        return formatVideoMetadata(updatedContext);
    } catch (error) {
        // Ensure failed or invalid uploads never leave orphan local files behind
        await deleteVideoFile(storageKey).catch(() => {});
        throw error;
    }
};

const getLessonVideo = async (
    rawLessonId,
    rawUserId,
    { courseId = null, moduleId = null } = {}
) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const { lessonContext } = await resolveLessonAndVerifyChain(
        rawLessonId,
        courseId,
        moduleId
    );

    await assertCanViewLessonVideo(userCtx, lessonContext);

    const video = formatVideoMetadata(lessonContext);
    if (!video) {
        throw createHttpError('No video found for this lesson.', 404);
    }

    return video;
};

const streamVideoAsset = async (rawVideoAssetId, rawUserId, rangeHeader) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const videoAssetId = parsePositiveBigInt(
        rawVideoAssetId,
        'Invalid video asset ID. Video asset ID must be a positive integer.',
        400
    );

    const asset = await findVideoAssetById(videoAssetId);
    if (!asset) {
        throw createHttpError('Video not found.', 404);
    }

    if (String(asset.provider).toUpperCase() !== 'LOCAL' || !asset.provider_asset_id) {
        throw createHttpError('Video is not available for local streaming.', 404);
    }

    const refs = await findLessonsReferencingVideoAsset(videoAssetId);
    const isAdmin = userCtx.roles.includes('ADMIN');

    if (!isAdmin) {
        if (refs.length === 0) {
            // Only uploader can stream an unlinked video asset
            if (String(asset.uploaded_by) !== String(userCtx.userId)) {
                throw createHttpError('Forbidden. You do not have permission to stream this video.', 403);
            }
        } else {
            let permitted = false;
            for (const ref of refs) {
                try {
                    await assertCanViewLessonVideo(userCtx, ref);
                    permitted = true;
                    break;
                } catch {
                    // Continue checking if another referencing lesson grants access
                }
            }
            if (!permitted) {
                throw createHttpError(
                    'Forbidden. You do not have permission to stream this video.',
                    403
                );
            }
        }
    }

    const streamInfo = await getVideoStreamInfo(asset.provider_asset_id, rangeHeader);

    return {
        ...streamInfo,
        mimeType: 'video/mp4'
    };
};

const deleteLessonVideo = async (
    rawLessonId,
    rawUserId,
    { courseId = null, moduleId = null } = {}
) => {
    const userCtx = await getActiveUserContext(rawUserId);
    const { lessonId, lessonContext } = await resolveLessonAndVerifyChain(
        rawLessonId,
        courseId,
        moduleId
    );

    await assertTeacherOwnsCourse(userCtx, lessonContext.course_id);

    let deletedAssetId = null;
    let fileToDelete = null;

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const lockedLesson = await findLessonForUpdate(lessonId, connection);
        if (!lockedLesson || !lockedLesson.video_asset_id) {
            throw createHttpError('No video associated with this lesson.', 404);
        }

        const assetId = lockedLesson.video_asset_id;
        const asset = await findVideoAssetById(assetId, connection);

        await unlinkVideoFromLesson(lessonId, connection);

        const remainingRefs = await countLessonsUsingVideoAsset(assetId, connection);
        if (remainingRefs === 0 && asset) {
            await deleteVideoAssetById(assetId, connection);
            deletedAssetId = assetId;
            if (String(asset.provider).toUpperCase() === 'LOCAL' && asset.provider_asset_id) {
                fileToDelete = asset.provider_asset_id;
            }
        }

        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    let fileDeleted = false;
    if (fileToDelete) {
        try {
            fileDeleted = await deleteVideoFile(fileToDelete);
        } catch (storageError) {
            console.error(
                `Video asset ${deletedAssetId} deleted from DB, but failed to delete local file:`,
                storageError.message
            );
        }
    }

    return {
        lesson_id: Number(lessonId),
        video_asset_id: deletedAssetId,
        file_deleted: fileDeleted
    };
};

module.exports = {
    authorizeVideoUpload,
    uploadLessonVideo,
    getLessonVideo,
    streamVideoAsset,
    deleteLessonVideo
};
