const path = require('node:path');
const { createRequire } = require('node:module');

class KnexAdapter {
    constructor(config, options = {}) {
        this.config = config;

        this.logger = options.logger || console;

        this.rootDir = options.rootDir || process.cwd();

        this.connection = null;

        this.projectRequire = createRequire(
            path.resolve(this.rootDir, 'package.json'),
        );
    }

    // Connect database
    async connect() {
        if (this.connection) {
            return this.connection;
        }

        let knex;

        try {
            const createKnex = this.projectRequire('knex');

            const clients = {
                mysql: 'mysql2',
                postgresql: 'pg',
            };

            const client = clients[this.config.type];

            if (!client) {
                throw new Error('Unsupported SQL database');
            }

            knex = createKnex({
                client,

                connection: {
                    ...this.config.mysqlOptions,
                    host: this.config.host,
                    port: this.config.port,
                    database: this.config.database,
                    user: this.config.username,
                    password: this.config.password,
                },

                pool: {
                    min: this.config.pool?.min ?? 0,
                    max: this.config.pool?.max ?? 10,
                    idleTimeoutMillis: 10000,
                },

                acquireConnectionTimeout: 30000,

                debug: false,
            });

            // Verify database connection
            await knex.raw('SELECT 1');

            this.connection = knex;

            this.logger.info(
                `${this.config.type} database connected successfully using Knex`,
            );

            return this.connection;
        } catch (error) {
            if (knex) {
                await knex.destroy().catch(() => {});
            }

            this.connection = null;

            this.logger.error(`${this.config.type} database connection failed`);

            throw error;
        }
    }

    // Get active connection
    getConnection() {
        if (!this.connection) {
            throw new Error('Database connection is not initialized');
        }

        return this.connection;
    }

    // Database health check
    async healthCheck() {
        if (!this.connection) {
            return {
                database: this.config.type,
                status: 'disconnected',
            };
        }

        try {
            await this.connection.raw('SELECT 1');

            return {
                database: this.config.type,
                status: 'healthy',
            };
        } catch (error) {
            return {
                database: this.config.type,
                status: 'unhealthy',
            };
        }
    }

    // Disconnect database
    async disconnect() {
        if (!this.connection) {
            return;
        }

        await this.connection.destroy();

        this.connection = null;

        this.logger.info(`${this.config.type} database disconnected`);
    }
}

module.exports = KnexAdapter;
