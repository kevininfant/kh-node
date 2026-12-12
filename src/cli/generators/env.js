const fs = require('fs-extra');
const path = require('node:path');
const chalk = require('chalk');
const crypto = require('node:crypto');

async function generateEnv(config, projectPath) {
    const features = config.features || [];

    const databases =
        config.database === 'multiple'
            ? config.databases || []
            : [config.database];

    const environments = ['development', 'production', 'test'];

    function buildEnv(env, example = false) {
        const isProduction = env === 'production';
        const isTest = env === 'test';

        const port = isProduction ? 8080 : isTest ? 3001 : 3000;

        const secret = () =>
            example || isProduction
                ? ''
                : crypto.randomBytes(32).toString('hex');

        const lines = [
            '# Application Configuration',
            `NODE_ENV=${env}`,
            `APP_NAME=${config.projectName}`,
            `PORT=${port}`,
            'API_PREFIX=/api/v1',
            `CORS_ORIGIN=${isProduction ? 'https://example.com' : '*'}`,
            `LOG_LEVEL=${isProduction ? 'info' : isTest ? 'error' : 'debug'}`,
            `SWAGGER_ENABLED=${features.includes('swagger') && !isProduction}`,
            '',
        ];

        // MySQL
        if (databases.includes('mysql')) {
            lines.push(
                '# MySQL Configuration',
                'MYSQL_HOST=127.0.0.1',
                'MYSQL_PORT=3306',
                `MYSQL_DATABASE=${config.projectName.replace(/-/g, '_')}_${env}`,
                'MYSQL_USER=',
                'MYSQL_PASSWORD=',
                '',
            );
        }

        // PostgreSQL
        if (databases.includes('postgresql')) {
            lines.push(
                '# PostgreSQL Configuration',
                'POSTGRES_HOST=127.0.0.1',
                'POSTGRES_PORT=5432',
                `POSTGRES_DATABASE=${config.projectName.replace(/-/g, '_')}_${env}`,
                'POSTGRES_USER=',
                'POSTGRES_PASSWORD=',
                '',
            );
        }

        // MongoDB
        if (databases.includes('mongodb')) {
            lines.push(
                '# MongoDB Configuration',
                `MONGODB_URI=${isProduction ? '' : `mongodb://127.0.0.1:27017/${config.projectName}_${env}`}`,
                '',
            );
        }

        // JWT Authentication
        if (features.includes('jwt')) {
            lines.push(
                '# JWT Authentication',
                `JWT_ACCESS_SECRET=${secret()}`,
                `RBAC_ENABLED=${Boolean(config.rbac)}`,
                '',
            );
        }

        // Redis
        if (features.includes('redis')) {
            lines.push(
                '# Redis Configuration',
                `REDIS_URL=${isProduction ? '' : 'redis://127.0.0.1:6379'}`,
                'REDIS_TTL=3600',
                '',
            );
        }

        // Email
        if (features.includes('mailer')) {
            lines.push(
                '# SMTP Configuration',
                'SMTP_HOST=',
                'SMTP_PORT=587',
                'SMTP_SECURE=false',
                'SMTP_USER=',
                'SMTP_PASSWORD=',
                'MAIL_FROM=',
                '',
            );
        }

        // Socket.io
        if (features.includes('socket')) {
            lines.push(
                '# Socket Configuration',
                'SOCKET_ENABLED=true',
                `SOCKET_CORS_ORIGIN=${isProduction ? 'https://example.com' : '*'}`,
                '',
            );
        }

        // Cron Jobs
        if (features.includes('cron')) {
            lines.push(
                '# Cron Configuration',
                'CRON_ENABLED=false',
                'CRON_TIMEZONE=Asia/Kolkata',
                '',
            );
        }

        // File Upload
        if (features.includes('upload')) {
            lines.push(
                '# Upload Configuration',
                'UPLOAD_DIR=uploads',
                'MAX_FILE_SIZE=5242880',
                '',
            );
        }

        // Rate Limiting
        if (features.includes('rateLimit')) {
            lines.push(
                '# Rate Limiting',
                'RATE_LIMIT_WINDOW_MS=900000',
                'RATE_LIMIT_MAX=100',
                '',
            );
        }

        // Encryption
        if (features.includes('encryption')) {
            lines.push(
                '# Encryption Configuration',
                `ENCRYPTION_KEY=${secret()}`,
                '',
            );
        }

        return lines.join('\n') + '\n';
    }

    // Generate environment files
    for (const env of environments) {
        const fileName = `.env.${env}`;

        await fs.writeFile(path.join(projectPath, fileName), buildEnv(env), {
            flag: 'wx',
            mode: 0o600,
        });

        console.log(chalk.green(`✔ Created ${fileName}`));
    }

    // Generate reference file without secrets
    await fs.writeFile(
        path.join(projectPath, '.env.example'),
        buildEnv('development', true),
        { flag: 'wx' },
    );

    console.log(chalk.green('✔ Created .env.example'));

    // Generate gitignore
    const gitignore = [
        'node_modules/',
        '.kh-data/',
        '.env',
        '.env.*',
        '!.env.example',
        'logs/',
        'uploads/',
        'coverage/',
        'dist/',
        '*.log',
        '*.tgz',
        '.npmrc',
        '.DS_Store',
    ].join('\n');

    await fs.writeFile(path.join(projectPath, '.gitignore'), gitignore + '\n', {
        flag: 'wx',
    });

    console.log(chalk.green('✔ Created .gitignore'));
}

module.exports = generateEnv;
