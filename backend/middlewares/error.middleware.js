const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    // Handle malformed JSON request bodies from express.json()
    if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400 && 'body' in err)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid JSON payload.'
        });
    }

    if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message
        });
    }

    console.error('Unhandled error:', err.message);

    return res.status(500).json({
        success: false,
        message: 'Internal server error.'
    });
};

module.exports = { errorHandler };
