const path = require('node:path');
const { createRequire } = require('node:module');

class MongooseAdapter {
    constructor(config, options = {}) {
        this.config = config;

        this.logger = options.logger || console;

        this.rootDir = options.rootDir || process.cwd();

        this.connection = null;

        this.projectRequire = createRequire(
            path.resolve(this.rootDir, 'package.json'),
        );
    }

    // Connect MongoDB
    async connect() {
        if (this.connection) {
            return this.connection;
        }

        let connection;

        try {
            const mongoose = this.projectRequire('mongoose');

            connection = mongoose.createConnection(this.config.uri, {
                minPoolSize: this.config.pool?.min ?? 0,

                maxPoolSize: this.config.pool?.max ?? 10,

                serverSelectionTimeoutMS: 10000,

                connectTimeoutMS: 10000,

                autoIndex: false,

                autoCreate: false,

                bufferCommands: false,
            });

            connection.on('error', () => {
                this.logger.error('MongoDB connection error');
            });

            // Wait for database connection
            await connection.asPromise();

            this.connection = connection;

            this.logger.info('MongoDB connected successfully');

            return this.connection;
        } catch (error) {
            if (connection) {
                await connection.close().catch(() => {});
            }

            this.connection = null;

            this.logger.error('MongoDB connection failed');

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

    // Database health check
    async healthCheck() {
        if (!this.connection || this.connection.readyState !== 1) {
            return {
                database: 'mongodb',
                status: 'disconnected',
            };
        }

        try {
            await this.connection.db.admin().ping();

            return {
                database: 'mongodb',
                status: 'healthy',
            };
        } catch (error) {
            return {
                database: 'mongodb',
                status: 'unhealthy',
            };
        }
    }

    // Disconnect MongoDB
    async disconnect() {
        if (!this.connection) {
            return;
        }

        await this.connection.close();

        this.connection = null;

        this.logger.info('MongoDB disconnected successfully');
    }
}

module.exports = MongooseAdapter;
