const path = require('node:path');

const loadDatabaseConfig = require('../config/database');

const SequelizeAdapter = require('./adapters/sequelize');
const KnexAdapter = require('./adapters/knex');
const MongooseAdapter = require('./adapters/mongoose');

class DatabaseManager {
    constructor(config, options = {}) {
        this.config = config;

        this.logger = options.logger || console;

        this.rootDir = path.resolve(options.rootDir || process.cwd());

        this.databaseConfig = loadDatabaseConfig(
            config,
            options.env || process.env,
        );

        this.adapters = new Map();

        this.connectPromise = null;
    }

    // Select database adapter
    createAdapter(config) {
        const options = {
            logger: this.logger,
            rootDir: this.rootDir,
        };

        switch (config.orm) {
            case 'sequelize':
                return new SequelizeAdapter(config, options);

            case 'knex':
                return new KnexAdapter(config, options);

            case 'mongoose':
                return new MongooseAdapter(config, options);

            default:
                throw new Error(`Unsupported ORM: ${config.orm}`);
        }
    }

    // Connect all selected databases
    async connectAll() {
        if (this.connectPromise) {
            return this.connectPromise;
        }

        this.connectPromise = this.initializeConnections();

        try {
            return await this.connectPromise;
        } finally {
            this.connectPromise = null;
        }
    }

    // Initialize database connections
    async initializeConnections() {
        const databases = Object.entries(this.databaseConfig);

        if (databases.length === 0) {
            this.logger.info('No database configured');

            return this;
        }

        try {
            for (const [name, config] of databases) {
                if (this.adapters.has(name)) {
                    continue;
                }

                const adapter = this.createAdapter(config);

                await adapter.connect();

                this.adapters.set(name, adapter);
            }

            this.logger.info('All configured databases connected');

            return this;
        } catch (error) {
            // Cleanup partial connections
            await this.disconnectAll().catch(() => {});

            throw error;
        }
    }

    // Get database adapter
    getAdapter(name) {
        const adapter = this.adapters.get(name);

        if (!adapter) {
            throw new Error(`Database "${name}" is not connected`);
        }

        return adapter;
    }

    // Get database connection
    getConnection(name) {
        return this.getAdapter(name).getConnection();
    }

    // Check whether connection is registered
    hasConnection(name) {
        return this.adapters.has(name);
    }

    // Get connected database names
    getConnectedDatabases() {
        return Array.from(this.adapters.keys());
    }

    // Check all configured database health
    async healthCheck() {
        const results = await Promise.all(
            Object.keys(this.databaseConfig).map(async (name) => {
                const adapter = this.adapters.get(name);

                if (!adapter) {
                    return {
                        database: name,
                        status: 'disconnected',
                    };
                }

                try {
                    return await adapter.healthCheck();
                } catch (error) {
                    return {
                        database: name,
                        status: 'unhealthy',
                    };
                }
            }),
        );

        return {
            status: results.every((db) => db.status === 'healthy')
                ? 'healthy'
                : 'unhealthy',

            databases: results,
        };
    }

    // Disconnect all databases
    async disconnectAll() {
        const connections = Array.from(this.adapters.entries());

        const results = await Promise.allSettled(
            connections.map(async ([name, adapter]) => {
                await adapter.disconnect();

                this.adapters.delete(name);
            }),
        );

        const failed = results.filter((result) => result.status === 'rejected');

        if (failed.length > 0) {
            this.logger.error('One or more databases failed to disconnect');

            throw new AggregateError(
                failed.map((result) => result.reason),
                'Database shutdown failed',
            );
        }
    }
}

module.exports = DatabaseManager;
