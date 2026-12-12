function loadDatabaseConfig(config, env = process.env) {
    const selectedDatabases =
        config.database === 'multiple'
            ? config.databases || []
            : config.database === 'none'
              ? []
              : [config.database];

    const connections = {};

    function required(key) {
        const value = env[key];

        if (typeof value !== 'string' || !value.trim()) {
            throw new Error(`Missing database configuration: ${key}`);
        }

        return value;
    }

    function parsePort(value, defaultPort) {
        const port = Number(value || defaultPort);

        if (!Number.isInteger(port) || port < 1 || port > 65535) {
            throw new Error('Invalid database port');
        }

        return port;
    }

    for (const database of selectedDatabases) {
        if (database === 'mysql') {
            connections.mysql = {
                type: 'mysql',
                mysqlOptions: {
                    allowPublicKeyRetrieval:
                        env.NODE_ENV === 'test' &&
                        env.MYSQL_HOST === '127.0.0.1' &&
                        env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
                },
                orm: config.orm,
                host: env.MYSQL_HOST || '127.0.0.1',
                port: parsePort(env.MYSQL_PORT, 3306),
                database: required('MYSQL_DATABASE'),
                username: required('MYSQL_USER'),
                password: env.MYSQL_PASSWORD || '',
                pool: {
                    min: 0,
                    max: 10,
                },
            };
        } else if (database === 'postgresql') {
            connections.postgresql = {
                type: 'postgresql',
                orm: config.orm,
                host: env.POSTGRES_HOST || '127.0.0.1',
                port: parsePort(env.POSTGRES_PORT, 5432),
                database: required('POSTGRES_DATABASE'),
                username: required('POSTGRES_USER'),
                password: env.POSTGRES_PASSWORD || '',
                pool: {
                    min: 0,
                    max: 10,
                },
            };
        } else if (database === 'mongodb') {
            connections.mongodb = {
                type: 'mongodb',
                orm: 'mongoose',
                uri: required('MONGODB_URI'),
                pool: {
                    min: 0,
                    max: 10,
                },
            };
        } else {
            throw new Error(`Unsupported database: ${database}`);
        }

        if (
            ['mysql', 'postgresql'].includes(database) &&
            !['sequelize', 'knex'].includes(config.orm)
        ) {
            throw new Error(`Invalid ORM for ${database}`);
        }
    }

    return connections;
}

module.exports = loadDatabaseConfig;
