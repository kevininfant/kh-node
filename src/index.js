const createApp = require('./core/app');
const startServer = require('./core/server');

const loadConfig = require('./config');

const AppError = require('./core/appError');
const asyncHandler = require('./core/asyncHandler');

const { success, error } = require('./core/response');

const createLogger = require('./utils/logger');

module.exports = {
    createApp,
    startServer,
    loadConfig,
    AppError,
    asyncHandler,
    success,
    error,
    createLogger,
};
module.exports.bootstrap = require('./core/bootstrap');

module.exports.DatabaseManager = require('./database').DatabaseManager;

module.exports.createDatabaseManager =
    require('./database').createDatabaseManager;
module.exports.MigrationManager =
    require('./database/migrations').MigrationManager;

module.exports.createMigrationManager =
    require('./database/migrations').createMigrationManager;
Object.assign(module.exports, require('./database/seeders'));
module.exports.transaction = require('./database/transactions').transaction;
module.exports.resource = require('./resource');
Object.assign(module.exports, require('./security'));
module.exports.services = require('./services');
