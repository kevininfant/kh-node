const http = require('node:http');
const createApp = require('./app');

async function startServer(options = {}) {
    const app = options.app || createApp(options);

    const config = app.locals.config;
    const logger = app.locals.logger || console;

    const port = options.port ?? config.port;
    const host = options.host || '127.0.0.1';

    const shutdownTimeout = options.shutdownTimeout ?? 10000;

    const server = http.createServer(app);

    options.setup?.(server);
    let shutdownPromise = null;

    app.locals.isShuttingDown = false;

    function removeSignalHandlers() {
        process.removeListener('SIGINT', onSigint);
        process.removeListener('SIGTERM', onSigterm);
    }

    async function closeHttpServer() {
        await new Promise((resolve, reject) => {
            server.close((error) => {
                if (error && error.code !== 'ERR_SERVER_NOT_RUNNING') {
                    return reject(error);
                }

                resolve();
            });

            server.closeIdleConnections?.();
        });
    }

    async function closeLogger() {
        if (typeof logger.end !== 'function' || logger.writableFinished) {
            return;
        }

        await new Promise((resolve, reject) => {
            logger.once('finish', resolve);
            logger.once('error', reject);

            logger.end();
        });
    }

    function shutdown(signal = 'MANUAL') {
        if (shutdownPromise) {
            return shutdownPromise;
        }

        app.locals.isShuttingDown = true;

        shutdownPromise = (async () => {
            logger.info(`Shutdown started: ${signal}`);

            let timeout;

            const cleanup = async () => {
                try {
                    if (app.locals.io)
                        await new Promise((resolve) =>
                            app.locals.io.close(resolve),
                        );
                    await closeHttpServer();

                    logger.info('HTTP server closed');
                } finally {
                    app.locals.auth?.close();
                    if (options.onShutdown) {
                        await options.onShutdown();
                    }
                }

                logger.info('Graceful shutdown completed');

                await closeLogger();
            };

            try {
                await Promise.race([
                    cleanup(),

                    new Promise((_, reject) => {
                        timeout = setTimeout(() => {
                            server.closeAllConnections?.();

                            reject(new Error('Shutdown timeout'));
                        }, shutdownTimeout);
                    }),
                ]);
            } finally {
                clearTimeout(timeout);

                removeSignalHandlers();
            }
        })();

        return shutdownPromise;
    }

    function handleSignal(signal) {
        shutdown(signal).catch(() => {
            console.error('Graceful shutdown failed');

            process.exitCode = 1;

            // Force exit only when signal-driven
            // shutdown fails.
            process.exit(1);
        });
    }

    function onSigint() {
        handleSignal('SIGINT');
    }

    function onSigterm() {
        handleSignal('SIGTERM');
    }

    await new Promise((resolve, reject) => {
        function onError(error) {
            server.removeListener('listening', onListening);

            reject(error);
        }

        function onListening() {
            server.removeListener('error', onError);

            resolve();
        }

        server.once('error', onError);
        server.once('listening', onListening);

        server.listen(port, host);
    });

    server.on('error', (error) => {
        logger.error('HTTP server error', {
            code: error.code || error.name,
        });
    });

    if (options.handleSignals !== false) {
        process.on('SIGINT', onSigint);
        process.on('SIGTERM', onSigterm);
    }

    const actualPort = server.address().port;

    logger.info(`Server running at http://${host}:${actualPort}`);

    return {
        app,
        server,
        config,
        logger,
        shutdown,
    };
}

module.exports = startServer;
