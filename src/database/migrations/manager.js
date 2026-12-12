const fs = require('fs-extra');
const path = require('node:path');

const MigrationRepository = require('./repository');

class MigrationManager {
    constructor(connection, orm, options = {}) {
        this.connection = connection;
        this.orm = orm;

        this.rootDir = path.resolve(options.rootDir || process.cwd());

        this.logger = options.logger || console;

        this.migrationDir = path.join(
            this.rootDir,
            'src',
            'database',
            'migrations',
            options.databaseDir || '',
        );

        this.repository = new MigrationRepository(connection, orm);
    }

    migrate() {
        return this.locked(() => this.applyPending());
    }
    rollback() {
        return this.locked(() => this.reverseBatch());
    }
    reset() {
        return this.locked(() => this.reverseAll());
    }
    locked(work) {
        return require('../transactions').exclusive(
            this.connection,
            this.orm,
            work,
        );
    }
    // Initialize migration system
    async initialize() {
        await fs.ensureDir(this.migrationDir);

        await this.repository.initialize();
    }

    // Read available migration files
    async getMigrationFiles() {
        const entries = await fs.readdir(this.migrationDir, {
            withFileTypes: true,
        });

        return entries
            .filter(
                (entry) =>
                    entry.isFile() &&
                    /^\d{17}_[a-z][a-z0-9_]*\.js$/.test(entry.name),
            )
            .map((entry) => entry.name)
            .sort();
    }

    // Load migration file
    async loadMigration(fileName) {
        if (!/^\d{17}_[a-z][a-z0-9_]*\.js$/.test(fileName)) {
            throw new Error('Invalid migration filename');
        }

        const filePath = path.join(this.migrationDir, fileName);

        if (!(await fs.pathExists(filePath))) {
            throw new Error(`Migration file not found: ${fileName}`);
        }

        const migration = require(filePath);

        if (
            typeof migration.up !== 'function' ||
            typeof migration.down !== 'function'
        ) {
            throw new Error(`Invalid migration: ${fileName}`);
        }

        return migration;
    }

    // Identify pending migrations
    async getPendingMigrations() {
        const files = await this.getMigrationFiles();

        const executed = await this.repository.getExecuted();

        if (executed.some((row) => !files.includes(row.migration)))
            throw Error('Missing executed migration file');
        const executedNames = new Set(executed.map((item) => item.migration));

        return files.filter((file) => !executedNames.has(file));
    }

    // Execute up or down method
    async executeMigration(fileName, direction) {
        if (!['up', 'down'].includes(direction)) {
            throw new Error('Invalid migration direction');
        }

        const migration = await this.loadMigration(fileName);

        if (this.orm === 'sequelize') {
            const queryInterface = this.connection.getQueryInterface();

            const Sequelize = this.connection.constructor;

            await migration[direction](queryInterface, Sequelize, this.tx);
        } else if (this.orm === 'knex') {
            await migration[direction](this.connection);
        } else {
            throw new Error(`Unsupported ORM: ${this.orm}`);
        }
    }

    async change(file, direction, batch) {
        const db = this.connection;
        const apply = async (connection, tx) => {
            const scoped = Object.create(this);
            scoped.connection = connection;
            scoped.tx = tx;
            const repo = Object.create(this.repository);
            repo.connection = connection;
            await scoped.executeMigration(file, direction);
            if (direction === 'up') await repo.record(file, batch, tx);
            else await repo.remove(file, tx);
        };
        if (this.orm === 'knex' && db.client.config.client === 'pg')
            return db.transaction((trx) => apply(trx));
        if (this.orm === 'sequelize' && db.getDialect() === 'postgres')
            return db.transaction((tx) => apply(db, tx));
        return apply(db);
    }
    // Execute all pending migrations
    async applyPending() {
        await this.initialize();

        const pending = await this.getPendingMigrations();

        if (pending.length === 0) {
            this.logger.info('No pending migrations');

            return [];
        }

        // Validate files before making schema changes
        for (const fileName of pending) {
            await this.loadMigration(fileName);
        }

        const batch = await this.repository.getNextBatch();

        const completed = [];

        for (const fileName of pending) {
            this.logger.info(`Migrating: ${fileName}`);

            await this.change(fileName, 'up', batch);
            completed.push(fileName);

            this.logger.info(`Migrated: ${fileName}`);
        }

        return completed;
    }

    // Get migration status
    async status() {
        await this.initialize();

        const files = await this.getMigrationFiles();

        const executed = await this.repository.getExecuted();

        const history = new Map(executed.map((item) => [item.migration, item]));

        const result = files.map((file) => {
            const record = history.get(file);

            return {
                migration: file,
                status: record ? 'Executed' : 'Pending',
                batch: record?.batch ?? null,
                executedAt: record?.executed_at ?? null,
            };
        });

        const availableFiles = new Set(files);

        for (const record of executed) {
            if (!availableFiles.has(record.migration)) {
                result.push({
                    migration: record.migration,
                    status: 'Missing File',
                    batch: record.batch,
                    executedAt: record.executed_at,
                });
            }
        }

        return result;
    }

    // Rollback latest migration batch
    async reverseBatch() {
        await this.initialize();

        const migrations = await this.repository.getLastBatchMigrations();

        if (migrations.length === 0) {
            this.logger.info('No migrations to rollback');

            return [];
        }

        // Check all required files before rollback
        for (const item of migrations) {
            await this.loadMigration(item.migration);
        }

        const completed = [];

        for (const item of migrations) {
            this.logger.info(`Rolling back: ${item.migration}`);

            await this.change(item.migration, 'down');
            completed.push(item.migration);

            this.logger.info(`Rolled back: ${item.migration}`);
        }

        return completed;
    }

    // Rollback all migrations
    async reverseAll() {
        await this.initialize();

        const executed = await this.repository.getExecuted();

        const migrations = executed.reverse();

        // Validate all files before destructive changes
        for (const item of migrations) {
            await this.loadMigration(item.migration);
        }

        const completed = [];

        for (const item of migrations) {
            await this.change(item.migration, 'down');
            completed.push(item.migration);

            this.logger.info(`Reset: ${item.migration}`);
        }

        return completed;
    }
}

module.exports = MigrationManager;
