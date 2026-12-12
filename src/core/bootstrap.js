const path = require('node:path');
const fs = require('node:fs/promises');

const startServer = require('./server');

const { createDatabaseManager } = require('../database');

async function bootstrap(options = {}) {
    const rootDir = path.resolve(options.rootDir || process.cwd());

    const app = options.app;

    if (!app) {
        throw new Error('Application instance is required');
    }

    const logger = app.locals.logger || console;

    let databaseManager;
    const cleanup = [];
    async function close() {
        const errors = [];
        while (cleanup.length)
            try {
                await cleanup.pop()();
            } catch (e) {
                errors.push(e);
            }
        if (errors.length)
            throw new AggregateError(errors, 'Service cleanup failed');
    }

    try {
        // Load project configuration
        const configPath = path.join(rootDir, 'kh-node.config.json');

        const content = await fs.readFile(configPath, 'utf8');

        const projectConfig = JSON.parse(content);

        // Initialize database manager
        databaseManager = createDatabaseManager(projectConfig, {
            rootDir,
            logger,
            env: app.locals.environment || process.env,
        });

        // Connect selected databases
        await databaseManager.connectAll();

        // Make database manager available in Express
        app.locals.db = databaseManager;

        app.locals.projectConfig = projectConfig;

        if (
            projectConfig.database === 'mongodb' ||
            projectConfig.databases?.includes('mongodb')
        ) {
            const { routes } = require('./modules').modules(
                rootDir,
                app.locals.config.apiPrefix,
            );
            for (const [, router] of routes)
                if (router.spec.orm === 'mongoose') {
                    const model = require('../resource').model(
                        databaseManager.getConnection('mongodb'),
                        router.spec,
                    );
                    if (!app.locals.config.isProduction)
                        await model.createIndexes();
                }
        }
        const services = require('../services');
        const env = app.locals.environment || process.env;
        await services.initialize(app, rootDir, projectConfig, env, cleanup);
        // Start HTTP server
        const result = await startServer({
            ...options,
            setup(server) {
                if (
                    projectConfig.features?.includes('socket') &&
                    env.SOCKET_ENABLED !== 'false'
                ) {
                    app.locals.io = services.sockets(
                        server,
                        app.locals.auth,
                        env.SOCKET_CORS_ORIGIN,
                    );
                }
            },

            app,

            // Graceful database shutdown
            onShutdown: async () => {
                try {
                    if (options.onShutdown) {
                        await options.onShutdown();
                    }
                } finally {
                    try {
                        await close();
                    } finally {
                        await databaseManager.disconnectAll();
                    }
                }
            },
        });

        return {
            ...result,
            databaseManager,
        };
    } catch (error) {
        await close().catch(() => logger.error('Service cleanup failed'));
        app.locals.auth?.close();
        if (databaseManager) {
            await databaseManager.disconnectAll().catch(() => {
                logger.error('Database cleanup failed');
            });
        }

        logger.error('Application startup failed');

        throw error;
    }
}

module.exports = bootstrap;
