const dotenv = require('dotenv');
const path = require('node:path');

const injected = new Map();
function loadConfig(options = {}) {
    const environment = options.env || process.env.NODE_ENV || 'development';

    const allowedEnvironments = ['development', 'production', 'test'];

    if (!allowedEnvironments.includes(environment)) {
        throw new Error(`Invalid environment: ${environment}`);
    }

    const rootDir = options.rootDir || process.cwd();

    const envPath = path.join(rootDir, `.env.${environment}`);

    const result = dotenv.config({
        processEnv: {},
        path: envPath,
        quiet: true,
    });

    if (result.error) {
        throw new Error(`Unable to load environment file: ${envPath}`);
    }

    for (const [key, value] of injected)
        if (process.env[key] === value) delete process.env[key];
    injected.clear();
    for (const [key, value] of Object.entries(result.parsed)) {
        if (process.env[key] === undefined) {
            process.env[key] = value;
            injected.set(key, value);
        }
    }
    process.env.NODE_ENV = environment;

    const port = Number(process.env.PORT || 3000);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('Invalid PORT configuration');
    }

    return {
        env: environment,
        appName: process.env.APP_NAME || 'kh-node',
        port,
        apiPrefix: process.env.API_PREFIX || '/api/v1',
        corsOrigin: process.env.CORS_ORIGIN || '',
        logLevel: process.env.LOG_LEVEL || 'info',
        swaggerEnabled: process.env.SWAGGER_ENABLED === 'true',
        isDevelopment: environment === 'development',
        isProduction: environment === 'production',
        isTest: environment === 'test',
    };
}

module.exports = loadConfig;
