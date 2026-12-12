const morgan = require('morgan');

function requestLogger(logger) {
    morgan.token('request-id', (req) => req.id);
    morgan.token('safe-path', (req) => req.route?.path || '-');
    return morgan(':request-id :method :safe-path :status :response-time ms', {
        stream: {
            write: (message) => {
                logger.info(message.trim());
            },
        },
    });
}

module.exports = requestLogger;
