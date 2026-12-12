const DatabaseManager = require('./manager');

function createDatabaseManager(config, options = {}) {
    return new DatabaseManager(config, options);
}

module.exports = {
    DatabaseManager,
    createDatabaseManager,
};
