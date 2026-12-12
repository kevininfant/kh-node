const { error } = require('./response');
const AppError = require('./appError');

function notFound(req, res, next) {
    next(new AppError('Route not found', 404));
}

function errorHandler(err, req, res, next) {
    if (res.headersSent) {
        return next(err);
    }

    if (
        ['23505', 'ER_DUP_ENTRY', 11000].includes(err.code) ||
        err.name === 'SequelizeUniqueConstraintError'
    )
        err = new AppError('Already exists', 409);
    const isOperational = err instanceof AppError;

    const statusCode =
        isOperational &&
        Number.isInteger(err.statusCode) &&
        err.statusCode >= 400 &&
        err.statusCode <= 599
            ? err.statusCode
            : 500;

    const logger = req.app.locals.logger || console;

    if (statusCode >= 500) {
        logger.error('Application error', {
            errorName: err.name,
            method: req.method,
            statusCode,
        });
    }

    const message =
        isOperational && statusCode < 500
            ? err.message
            : 'Internal Server Error';

    return error(
        res,
        message,
        statusCode,
        isOperational && statusCode < 500 ? err.errors : null,
    );
}

module.exports = {
    notFound,
    errorHandler,
};
