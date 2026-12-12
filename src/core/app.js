const express = require('express');
const cors = require('cors');
const compression = require('compression');

const loadConfig = require('../config');
const createCorsConfig = require('../config/cors');

const createLogger = require('../utils/logger');
const requestLogger = require('../middlewares/requestLogger');
const security = require('../middlewares/security');

const { success } = require('./response');
const AppError = require('./appError');

const { notFound, errorHandler } = require('./errorHandler');

function createApp(options = {}) {
    // 1. Load environment configuration
    const config = loadConfig(options);

    // 2. Create Express application
    const app = express();
    const root = require('node:path').resolve(options.rootDir || process.cwd());
    const project = require('node:fs').existsSync(root + '/kh-node.config.json')
        ? require(root + '/kh-node.config.json')
        : {};
    const features = project.features || [];
    app.set('env', config.env);
    app.set('json escape', true);
    app.use((req, res, next) => {
        req.id = require('node:crypto').randomUUID();
        res.set('X-Request-ID', req.id);
        next();
    });

    // 3. Initialize logger
    const logger =
        options.logger ||
        (project.logger === 'console' ? console : null) ||
        createLogger({
            ...config,
            rootDir: options.rootDir,
        });

    app.locals.config = config;
    Object.defineProperty(app.locals, 'environment', {
        value: { ...process.env },
        enumerable: false,
    });
    app.locals.logger = logger;

    // 4. Disable framework information
    app.disable('x-powered-by');

    // 5. HTTP request logging
    app.use(requestLogger(logger));

    // 6. Security middleware
    app.use(security(config));

    // 7. CORS configuration
    app.use(cors(createCorsConfig(config)));

    // 8. Response compression
    app.use(compression());

    const securityTools = require('../security');
    if (features.includes('rateLimit'))
        app.use(
            securityTools.limiter(
                Number(process.env.RATE_LIMIT_MAX || 100),
                Number(process.env.RATE_LIMIT_WINDOW_MS || 900000),
            ),
        );
    if (features.includes('encryption'))
        app.locals.encryption = securityTools.encryption(
            process.env.ENCRYPTION_KEY,
        );
    // 9. Request body parser
    app.use(
        express.json({
            limit: '1mb',
        }),
    );

    app.use(
        express.urlencoded({
            extended: false,
            limit: '1mb',
        }),
    );
    const createHealthRouter = require('./health');
    app.use('/health', createHealthRouter());

    // 11. API version route
    app.get(config.apiPrefix, (req, res) => {
        return success(
            res,
            {
                framework: 'KH-NODE',
                version: require('../../package.json').version,
            },
            'Welcome to KH-NODE API',
        );
    });

    if (features.includes('jwt'))
        app.locals.auth = securityTools.auth(app, root, features);
    const { modules, files } = require('./modules');
    for (const file of files(root + '/src/middlewares', /\.global\.(js|ts)$/))
        app.use(require(file));
    const { routes, doc } = modules(root, config.apiPrefix);
    for (const [url, router] of routes) app.use(url, router);
    if (config.swaggerEnabled && !config.isProduction) {
        const ui = require('swagger-ui-express');
        app.get('/openapi.json', (req, res) => res.json(doc));
        app.use('/docs', ui.serveFiles(doc), ui.setup(doc));
    }
    // 12. Register custom application routes
    if (options.routes) {
        app.use(config.apiPrefix, options.routes);
    }

    // 13. Handle invalid request bodies
    app.use((err, req, res, next) => {
        if (err.type === 'entity.parse.failed') {
            return next(new AppError('Invalid JSON body', 400));
        }

        if (err.type === 'entity.too.large') {
            return next(new AppError('Request body too large', 413));
        }

        return next(err);
    });

    // 14. Handle undefined routes
    app.use(notFound);

    // 15. Global error handler
    app.use(errorHandler);

    return app;
}

module.exports = createApp;
