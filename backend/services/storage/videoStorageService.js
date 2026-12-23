const fs = require('node:fs');
const path = require('node:path');

const RELATIVE_STORAGE_DIR = 'uploads/course-videos';
const STORAGE_ROOT = path.resolve(__dirname, '../../', RELATIVE_STORAGE_DIR);

const createStorageError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const ensureStorageDir = async () => {
    await fs.promises.mkdir(STORAGE_ROOT, { recursive: true });
};

const resolveSafePath = (storageKey) => {
    if (typeof storageKey !== 'string' || storageKey.trim() === '') {
        throw createStorageError('Invalid video storage key.', 400);
    }

    if (
        storageKey.includes('\0') ||
        storageKey.includes('/') ||
        storageKey.includes('\\') ||
        storageKey !== path.basename(storageKey)
    ) {
        throw createStorageError('Invalid video storage key.', 400);
    }

    const resolved = path.resolve(STORAGE_ROOT, storageKey);
    if (!resolved.startsWith(`${STORAGE_ROOT}${path.sep}`)) {
        throw createStorageError('Invalid video storage key.', 400);
    }

    return resolved;
};

const getFile = async (storageKey) => {
    const absolutePath = resolveSafePath(storageKey);

    let stats;
    try {
        stats = await fs.promises.lstat(absolutePath);
    } catch (error) {
        if (error.code === 'ENOENT') {
            throw createStorageError('Video file not found in local storage.', 404);
        }
        throw error;
    }

    if (!stats.isFile() || stats.isSymbolicLink()) {
        throw createStorageError('Invalid stored video file.', 400);
    }

    return {
        size: stats.size,
        createReadStream: (options) => fs.createReadStream(absolutePath, options)
    };
};

const deleteFile = async (storageKey) => {
    const absolutePath = resolveSafePath(storageKey);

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
    RELATIVE_STORAGE_DIR,
    STORAGE_ROOT,
    ensureStorageDir,
    resolveSafePath,
    getFile,
    deleteFile
};
