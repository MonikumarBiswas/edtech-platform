const MAX_BIGINT = 9223372036854775807n;

const validateCourseId = (req, res, next) => {
    const rawCourseId = req.params.courseId;

    if (rawCourseId === undefined || rawCourseId === null || String(rawCourseId).trim() === '') {
        return res.status(400).json({
            success: false,
            message: 'Course ID is required.'
        });
    }

    const trimmed = String(rawCourseId).trim();

    if (!/^\d+$/.test(trimmed)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid course ID. Course ID must be a positive integer.'
        });
    }

    const parsed = BigInt(trimmed);

    if (parsed < 1n || parsed > MAX_BIGINT) {
        return res.status(400).json({
            success: false,
            message: 'Invalid course ID. Course ID must be a positive integer within range.'
        });
    }

    req.courseId = parsed.toString();
    next();
};

module.exports = {
    validateCourseId
};
