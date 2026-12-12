const winston = require('winston');
require('winston-daily-rotate-file');

const path = require('node:path');
const fs = require('node:fs');

function createLogger(options = {}) {
    const environment = options.env || process.env.NODE_ENV || 'development';

    const logLevel = options.logLevel || process.env.LOG_LEVEL || 'info';

    const logDir = path.join(options.rootDir || process.cwd(), 'logs');

    fs.mkdirSync(logDir, { recursive: true });

    const logger = winston.createLogger({
        level: logLevel,

        format: winston.format.combine(
            winston.format.timestamp(),
            winston.format.errors({ stack: true }),
            winston.format.json(),
        ),

        transports: [
            new winston.transports.DailyRotateFile({
                filename: path.join(logDir, 'error-%DATE%.log'),
                datePattern: 'YYYY-MM-DD',
                level: 'error',
                maxSize: '20m',
                maxFiles: '14d',
                zippedArchive: true,
            }),

            new winston.transports.DailyRotateFile({
                filename: path.join(logDir, 'combined-%DATE%.log'),
                datePattern: 'YYYY-MM-DD',
                maxSize: '20m',
                maxFiles: '14d',
                zippedArchive: true,
            }),
        ],
    });

    if (environment !== 'production') {
        logger.add(
            new winston.transports.Console({
                format: winston.format.combine(
                    winston.format.colorize(),
                    winston.format.simple(),
                ),
            }),
        );
    }

    return logger;
}

module.exports = createLogger;
