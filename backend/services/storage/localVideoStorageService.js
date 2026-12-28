const fs = require('node:fs');
const path = require('node:path');

const RELATIVE_VIDEO_DIR = 'uploads/course-videos';
const VIDEO_STORAGE_ROOT = path.resolve(__dirname, '../../', RELATIVE_VIDEO_DIR);

const createVideoStorageError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const ensureVideoStorageDir = async () => {
    await fs.promises.mkdir(VIDEO_STORAGE_ROOT, { recursive: true });
};

/**
 * Safely resolves a local video filename/key inside backend/uploads/course-videos/.
 * Prevents path traversal, null bytes, subdirectories, and absolute paths.
 */
const resolveSafeVideoPath = (storageKey) => {
    if (typeof storageKey !== 'string' || storageKey.trim() === '') {
        throw createVideoStorageError('Invalid video storage key.', 400);
    }

    if (storageKey.includes('\0') || storageKey.includes('\\')) {
        throw createVideoStorageError('Invalid video storage key.', 400);
    }

    // Support bare UUID filenames ("<uuid>.mp4") or relative "uploads/course-videos/<uuid>.mp4"
    const prefix = `${RELATIVE_VIDEO_DIR}/`;
    const filename = storageKey.startsWith(prefix)
        ? storageKey.slice(prefix.length)
        : storageKey;

    if (
        !filename ||
        filename.includes('/') ||
        filename === '.' ||
        filename === '..' ||
        path.posix.basename(filename) !== filename
    ) {
        throw createVideoStorageError('Invalid video storage key.', 400);
    }

    const resolved = path.resolve(VIDEO_STORAGE_ROOT, filename);
    if (!resolved.startsWith(`${VIDEO_STORAGE_ROOT}${path.sep}`)) {
        throw createVideoStorageError('Invalid video storage key.', 400);
    }

    return resolved;
};

/**
 * Validates that a saved video file starts with an ISO Base Media 'ftyp' box (MP4/MOV).
 */
const validateMp4FileSignature = async (storageKey) => {
    const absolutePath = resolveSafePathSafe(storageKey);
    let handle;
    try {
        handle = await fs.promises.open(absolutePath, 'r');
        const header = Buffer.alloc(16);
        const { bytesRead } = await handle.read(header, 0, 16, 0);
        if (bytesRead < 8) {
            return false;
        }
        return header.subarray(4, 8).toString('ascii') === 'ftyp';
    } finally {
        if (handle) {
            await handle.close().catch(() => {});
        }
    }
};

function resolveSafePathSafe(storageKey) {
    return resolveSafeVideoPath(storageKey);
}

/**
 * Parse HTTP Range header ("bytes=start-end") against total file size and return
 * streaming metadata + readable file stream (206 Partial Content or 200 full stream).
 */
const getVideoStreamInfo = async (storageKey, rangeHeader) => {
    const absolutePath = resolveSafeVideoPath(storageKey);

    let stats;
    try {
        stats = await fs.promises.lstat(absolutePath);
    } catch (error) {
        if (error.code === 'ENOENT') {
            throw createVideoStorageError('Video file not found on storage.', 404);
        }
        throw error;
    }

    if (!stats.isFile() || stats.isSymbolicLink()) {
        throw createVideoStorageError('Invalid stored video file.', 400);
    }

    const totalSize = stats.size;
    if (totalSize === 0) {
        throw createVideoStorageError('Stored video file is empty.', 404);
    }

    if (!rangeHeader) {
        return {
            isPartial: false,
            totalSize,
            start: 0,
            end: totalSize - 1,
            chunkSize: totalSize,
            createReadStream: () => fs.createReadStream(absolutePath)
        };
    }

    const match = /^bytes=(\d*)-(\d*)$/i.exec(String(rangeHeader).trim());
    if (!match) {
        const err = createVideoStorageError('Invalid Range header.', 416);
        err.totalSize = totalSize;
        throw err;
    }

    const [, rawStart, rawEnd] = match;
    if (rawStart === '' && rawEnd === '') {
        const err = createVideoStorageError('Invalid Range header.', 416);
        err.totalSize = totalSize;
        throw err;
    }

    let start;
    let end;

    if (rawStart === '') {
        const suffixLength = Number(rawEnd);
        if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
            const err = createVideoStorageError('Range Not Satisfiable.', 416);
            err.totalSize = totalSize;
            throw err;
        }
        start = Math.max(0, totalSize - suffixLength);
        end = totalSize - 1;
    } else {
        start = Number(rawStart);
        end = rawEnd === '' ? totalSize - 1 : Number(rawEnd);

        if (
            !Number.isSafeInteger(start) ||
            !Number.isSafeInteger(end) ||
            start < 0 ||
            start >= totalSize ||
            end < start
        ) {
            const err = createVideoStorageError('Range Not Satisfiable.', 416);
            err.totalSize = totalSize;
            throw err;
        }

        if (end >= totalSize) {
            end = totalSize - 1;
        }
    }

    return {
        isPartial: true,
        totalSize,
        start,
        end,
        chunkSize: end - start + 1,
        createReadStream: () => fs.createReadStream(absolutePath, { start, end })
    };
};

const deleteVideoFile = async (storageKey) => {
    const absolutePath = resolveSafeVideoPath(storageKey);

    try {
        await fs.promises.unlink(absolutePath);
        return true;
    } catch (error) {
        if (error.code === 'ENOENT') {
            return false;
        }
        throw error;
    }
};

module.exports = {
    RELATIVE_VIDEO_DIR,
    VIDEO_STORAGE_ROOT,
    ensureVideoStorageDir,
    resolveSafeVideoPath,
    validateMp4FileSignature,
    getVideoStreamInfo,
    deleteVideoFile
};
