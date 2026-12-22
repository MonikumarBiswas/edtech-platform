const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const RELATIVE_STORAGE_DIR = 'uploads/course-materials';
const STORAGE_ROOT = path.resolve(__dirname, '../../', RELATIVE_STORAGE_DIR);

const createStorageError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const ensureStorageDir = async () => {
    await fs.promises.mkdir(STORAGE_ROOT, { recursive: true });
};

const resolveSafePath = (fileUrl) => {
    if (typeof fileUrl !== 'string' || fileUrl.trim() === '') {
        throw createStorageError('Invalid storage path.', 400);
    }

    if (fileUrl.includes('\0') || fileUrl.includes('\\')) {
        throw createStorageError('Invalid storage path.', 400);
    }

    const prefix = `${RELATIVE_STORAGE_DIR}/`;
    if (!fileUrl.startsWith(prefix)) {
        throw createStorageError('Invalid storage path.', 400);
    }

    const filename = fileUrl.slice(prefix.length);
    if (
        !filename ||
        filename.includes('/') ||
        filename === '.' ||
        filename === '..' ||
        path.posix.basename(filename) !== filename
    ) {
        throw createStorageError('Invalid storage path.', 400);
    }

    const resolved = path.resolve(STORAGE_ROOT, filename);
    if (!resolved.startsWith(`${STORAGE_ROOT}${path.sep}`)) {
        throw createStorageError('Invalid storage path.', 400);
    }

    return resolved;
};

/**
 * Save a validated file buffer into local filesystem storage using a UUID filename.
 * Compatible with future cloud storage providers (e.g. Cloudflare R2 / Amazon S3).
 */
const saveFile = async ({ buffer, extension }) => {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw createStorageError('File content is empty.', 400);
    }

    const normalizedExt = String(extension || '').toLowerCase();
    if (!/^\.[a-z0-9]{1,10}$/.test(normalizedExt)) {
        throw createStorageError('Invalid file extension.', 400);
    }

    await ensureStorageDir();

    const storageKey = `${crypto.randomUUID()}${normalizedExt}`;
    const fileUrl = `${RELATIVE_STORAGE_DIR}/${storageKey}`;
    const absolutePath = path.resolve(STORAGE_ROOT, storageKey);

    if (!absolutePath.startsWith(`${STORAGE_ROOT}${path.sep}`)) {
        throw createStorageError('Invalid storage path.', 400);
    }

    await fs.promises.writeFile(absolutePath, buffer, { flag: 'wx', mode: 0o640 });

    return {
        storageKey,
        fileUrl
    };
};

/**
 * Retrieve file metadata and a readable stream for a stored file.
 */
const getFile = async (fileUrl) => {
    const absolutePath = resolveSafePath(fileUrl);

    let stats;
    try {
        stats = await fs.promises.lstat(absolutePath);
    } catch (error) {
        if (error.code === 'ENOENT') {
            throw createStorageError('Material file not found in storage.', 404);
        }
        throw error;
    }

    if (!stats.isFile() || stats.isSymbolicLink()) {
        throw createStorageError('Invalid stored file.', 400);
    }

    return {
        size: stats.size,
        createReadStream: () => fs.createReadStream(absolutePath)
    };
};

/**
 * Delete a stored file. Returns true if deleted, false if it was already absent.
 */
const deleteFile = async (fileUrl) => {
    const absolutePath = resolveSafePath(fileUrl);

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
    resolveSafePath,
    saveFile,
    getFile,
    deleteFile
};
