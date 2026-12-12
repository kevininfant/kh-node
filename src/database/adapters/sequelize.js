const path = require('node:path');
const { createRequire } = require('node:module');

class SequelizeAdapter {
    constructor(config, options = {}) {
        this.config = config;

        this.logger = options.logger || console;

        this.rootDir = options.rootDir || process.cwd();

        this.connection = null;

        this.projectRequire = createRequire(
            path.join(this.rootDir, 'package.json'),
        );
    }

    // Connect database
    async connect() {
        if (this.connection) {
            return this.connection;
        }

        let sequelize;

        try {
            // Load Sequelize from generated project
            const { Sequelize } = this.projectRequire('sequelize');

            const dialects = {
                mysql: 'mysql',
                postgresql: 'postgres',
            };

            const dialect = dialects[this.config.type];

            if (!dialect) {
                throw new Error('Unsupported SQL database');
            }

            // Load selected database driver
            const dialectModule = this.projectRequire(
                dialect === 'mysql' ? 'mysql2' : 'pg',
            );

            sequelize = new Sequelize(
                this.config.database,

                this.config.username,

                this.config.password,

                {
                    host: this.config.host,

                    port: this.config.port,

                    dialect,

                    dialectModule,
                    dialectOptions: this.config.mysqlOptions || {},

                    // Disable raw SQL logging
                    logging: false,

                    // Connection pool
                    pool: {
                        min: this.config.pool?.min ?? 0,
                        max: this.config.pool?.max ?? 10,
                        acquire: 30000,
                        idle: 10000,
                        evict: 1000,
                    },

                    define: {
                        timestamps: true,
                        underscored: true,
                    },
                },
            );

            // Verify database connection
            await sequelize.authenticate();

            this.connection = sequelize;

            this.logger.info(
                `${this.config.type} database connected successfully`,
            );

            return this.connection;
        } catch (error) {
            if (sequelize) {
                await sequelize.close().catch(() => {});
            }

            this.connection = null;

            this.logger.error(`${this.config.type} database connection failed`);

            throw error;
        }
    }

    // Get active database connection
    getConnection() {
        if (!this.connection) {
            throw new Error('Database connection is not initialized');
        }

        return this.connection;
    }

    // Check database health
    async healthCheck() {
        if (!this.connection) {
            return {
                database: this.config.type,
                status: 'disconnected',
            };
        }

        try {
            await this.connection.authenticate();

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

    // Close database connection
    async disconnect() {
        if (!this.connection) {
            return;
        }

        await this.connection.close();

        this.connection = null;

        this.logger.info(`${this.config.type} database disconnected`);
    }
}

module.exports = SequelizeAdapter;
