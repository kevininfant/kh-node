function createCorsConfig(config) {
    const origins = config.corsOrigin
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);

    if (config.isProduction && origins.includes('*')) {
        throw new Error('Wildcard CORS is not allowed in production');
    }

    const allowAll = origins.includes('*');

    return {
        origin: (origin, callback) => {
            if (!origin || allowAll || origins.includes(origin)) {
                return callback(null, true);
            }

            return callback(null, false);
        },

        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

        allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],

        credentials: !allowAll,
        optionsSuccessStatus: 204,
        maxAge: 86400,
    };
}

module.exports = createCorsConfig;
