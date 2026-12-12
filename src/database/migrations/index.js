const MigrationManager = require('./manager');
const MigrationRepository = require('./repository');

function createMigrationManager(connection, orm, options = {}) {
    return new MigrationManager(connection, orm, options);
}

module.exports = {
    MigrationManager,
    MigrationRepository,
    createMigrationManager,
};
