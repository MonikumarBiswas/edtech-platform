const { pool } = require('../config/db');
const {
    findCourseById,
    findCourseByIdForUpdate,
    updateCourseById
} = require('../models/course.model');

const UPDATABLE_FIELDS = [
    'course_name',
    'description',
    'syllabus',
    'duration',
    'price',
    'status'
];

const UPDATABLE_FIELDS_SET = new Set(UPDATABLE_FIELDS);

const RESTRICTED_FIELDS_SET = new Set([
    'course_id',
    'teacher_id',
    'owner_id',
    'instructor_id',
    'created_at',
    'updated_at'
]);

const ALLOWED_STATUSES = new Set(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
const MAX_TEXT_BYTES = 65535;
const MAX_COURSE_NAME_LENGTH = 255;
const MAX_DURATION_LENGTH = 100;
const MAX_PRICE = 99999999.99;

const createHttpError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validatePrice = (value) => {
    if (value === null || typeof value === 'boolean' || typeof value === 'object') {
        throw createHttpError('Price must be a valid non-negative number.', 400);
    }

    let raw;

    if (typeof value === 'number') {
        if (!Number.isFinite(value) || value < 0) {
            throw createHttpError('Price must be a valid non-negative number.', 400);
        }
        raw = String(value);
    } else if (typeof value === 'string') {
        raw = value.trim();
    } else {
        throw createHttpError('Price must be a valid non-negative number.', 400);
    }

    if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
        throw createHttpError(
            'Price must be a non-negative number with at most 2 decimal places.',
            400
        );
    }

    const numericPrice = Number(raw);

    if (!Number.isFinite(numericPrice) || numericPrice < 0 || numericPrice > MAX_PRICE) {
        throw createHttpError(
            `Price must be between 0.00 and ${MAX_PRICE.toFixed(2)}.`,
            400
        );
    }

    return numericPrice.toFixed(2);
};

const validateNullableTextField = (fieldName, value, maxLength = null) => {
    if (value === null) {
        return null;
    }

    if (typeof value !== 'string') {
        throw createHttpError(`${fieldName} must be a string or null.`, 400);
    }

    const trimmed = value.trim();

    if (maxLength !== null && trimmed.length > maxLength) {
        throw createHttpError(`${fieldName} must not exceed ${maxLength} characters.`, 400);
    }

    if (Buffer.byteLength(trimmed, 'utf8') > MAX_TEXT_BYTES) {
        throw createHttpError(`${fieldName} exceeds maximum allowed length.`, 400);
    }

    return trimmed;
};

const validateAndBuildUpdatePayload = (body) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw createHttpError('Request body must be a valid JSON object.', 400);
    }

    const keys = Object.keys(body);

    const restrictedAttempted = keys.filter((key) => RESTRICTED_FIELDS_SET.has(key));
    if (restrictedAttempted.length > 0) {
        throw createHttpError(
            `Cannot modify restricted field(s): ${restrictedAttempted.join(', ')}.`,
            400
        );
    }

    const unsupportedFields = keys.filter((key) => !UPDATABLE_FIELDS_SET.has(key));
    if (unsupportedFields.length > 0) {
        throw createHttpError(
            `Unsupported field(s): ${unsupportedFields.join(', ')}. Allowed fields: ${UPDATABLE_FIELDS.join(', ')}.`,
            400
        );
    }

    const updateData = {};

    if (Object.prototype.hasOwnProperty.call(body, 'course_name')) {
        if (typeof body.course_name !== 'string') {
            throw createHttpError('course_name must be a non-empty string.', 400);
        }
        const trimmedName = body.course_name.trim();
        if (trimmedName.length === 0) {
            throw createHttpError('course_name cannot be empty.', 400);
        }
        if (trimmedName.length > MAX_COURSE_NAME_LENGTH) {
            throw createHttpError(
                `course_name must not exceed ${MAX_COURSE_NAME_LENGTH} characters.`,
                400
            );
        }
        updateData.course_name = trimmedName;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'description')) {
        updateData.description = validateNullableTextField('description', body.description);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'syllabus')) {
        updateData.syllabus = validateNullableTextField('syllabus', body.syllabus);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'duration')) {
        updateData.duration = validateNullableTextField(
            'duration',
            body.duration,
            MAX_DURATION_LENGTH
        );
    }

    if (Object.prototype.hasOwnProperty.call(body, 'price')) {
        updateData.price = validatePrice(body.price);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'status')) {
        if (typeof body.status !== 'string') {
            throw createHttpError('status must be a string.', 400);
        }
        const normalizedStatus = body.status.trim().toUpperCase();
        if (!ALLOWED_STATUSES.has(normalizedStatus)) {
            throw createHttpError(
                `Invalid status. Allowed values: ${[...ALLOWED_STATUSES].join(', ')}.`,
                400
            );
        }
        updateData.status = normalizedStatus;
    }

    if (Object.keys(updateData).length === 0) {
        throw createHttpError(
            `At least one updatable field is required: ${UPDATABLE_FIELDS.join(', ')}.`,
            400
        );
    }

    return updateData;
};

const valuesAreEqual = (field, oldVal, newVal) => {
    if (oldVal === newVal) {
        return true;
    }

    if (field === 'price' && oldVal !== null && newVal !== null) {
        return Number(oldVal).toFixed(2) === Number(newVal).toFixed(2);
    }

    return false;
};

const updateCourse = async (courseId, payload) => {
    const updateData = validateAndBuildUpdatePayload(payload);

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const existingCourse = await findCourseByIdForUpdate(courseId, connection);

        if (!existingCourse) {
            throw createHttpError('Course not found.', 404);
        }

        const changedFields = {};

        for (const [field, nextValue] of Object.entries(updateData)) {
            if (!valuesAreEqual(field, existingCourse[field], nextValue)) {
                changedFields[field] = nextValue;
            }
        }

        if (Object.keys(changedFields).length > 0) {
            await updateCourseById(courseId, changedFields, connection);
        }

        const updatedCourse = await findCourseById(courseId, connection);

        await connection.commit();

        return updatedCourse;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

module.exports = {
    UPDATABLE_FIELDS,
    ALLOWED_STATUSES,
    validateAndBuildUpdatePayload,
    updateCourse
};
