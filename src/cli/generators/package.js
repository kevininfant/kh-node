const fs = require('fs-extra');
const path = require('node:path');
const chalk = require('chalk');
const frameworkPackage = require('../../../package.json');

async function generatePackage(config, projectPath) {
    const features = config.features || [];

    const isTypeScript = config.language === 'typescript';

    const extension = isTypeScript ? 'ts' : 'js';
    const frameworkRoot = path.resolve(__dirname, '../../..');

    if (features.includes('docker')) {
        const target = path.join(projectPath, 'kh-node.tgz');
        if (
            config.framework?.startsWith('file:') &&
            config.framework.endsWith('.tgz')
        ) {
            await fs.copyFile(
                path.resolve(config.framework.slice(5)),
                target,
                fs.constants.COPYFILE_EXCL,
            );
        } else if (!config.framework) {
            const output = require('node:child_process').execFileSync(
                'npm',
                [
                    'pack',
                    '--ignore-scripts',
                    '--silent',
                    '--pack-destination',
                    projectPath,
                ],
                { cwd: frameworkRoot, encoding: 'utf8' },
            );
            await fs.rename(path.join(projectPath, output.trim()), target);
        }
        if (await fs.pathExists(target))
            config.framework = 'file:./kh-node.tgz';
    }
    // npm excludes package-lock.json from the published framework tarball.
    const fromCheckout = await fs.pathExists(
        path.join(frameworkRoot, 'package-lock.json'),
    );
    const defaultFramework = fromCheckout
        ? 'file:' + frameworkRoot
        : `npm:${frameworkPackage.name}@${frameworkPackage.version}`;
    const dependencies = {
        'kh-node': config.framework || defaultFramework,
        express: '^5.0.0',
        cors: '^2.8.5',
        dotenv: '^17.0.0',
        helmet: '^8.0.0',
        compression: '^1.8.0',
    };

    const devDependencies = {};

    // Database selection
    const databases =
        config.database === 'multiple'
            ? config.databases || []
            : [config.database];

    // MySQL
    if (databases.includes('mysql')) {
        dependencies.mysql2 = '^3.26.6';
    }

    // PostgreSQL
    if (databases.includes('postgresql')) {
        dependencies.pg = '^8.0.0';
        dependencies['pg-hstore'] = '^2.3.4';
    }

    // MongoDB
    if (databases.includes('mongodb')) {
        dependencies.mongoose = '^9.0.0';
    }

    // SQL ORM / Query Builder
    const hasSQL = databases.some((db) => ['mysql', 'postgresql'].includes(db));

    if (hasSQL) {
        if (config.orm === 'sequelize') {
            dependencies.sequelize = '^6.37.8';
        }

        if (config.orm === 'knex') {
            dependencies.knex = '^3.1.0';
        }
    }

    // Feature-based dependencies
    const featureDependencies = {
        jwt: {
            jsonwebtoken: '^9.0.0',
        },

        swagger: {
            'swagger-ui-express': '^5.0.0',
        },

        socket: {
            'socket.io': '^4.8.0',
        },

        redis: {
            redis: '^5.0.0',
        },

        cron: {
            'node-cron': '^4.0.0',
        },

        mailer: {
            nodemailer: '^7.0.0',
        },

        excel: {
            exceljs: '^4.4.0',
        },

        upload: {
            multer: '^2.0.0',
        },

        rateLimit: {
            'express-rate-limit': '^8.0.0',
        },

        pm2: {
            pm2: '^7.1.4',
        },
    };

    for (const feature of features) {
        if (featureDependencies[feature]) {
            Object.assign(dependencies, featureDependencies[feature]);
        }
    }

    for (const key in dependencies)
        if (require('../../../package.json').dependencies[key])
            dependencies[key] = require('../../../package.json').dependencies[
                key
            ];
    // Winston logger
    if (config.logger === 'winston') {
        Object.assign(dependencies, {
            winston: '^3.0.0',
            'winston-daily-rotate-file': '^5.0.0',
            morgan: '^1.10.0',
        });
    }

    // Automated testing
    if (features.includes('testing') || config.database !== 'none') {
        devDependencies.supertest = '^7.0.0';
    }

    // TypeScript support
    if (isTypeScript) {
        Object.assign(devDependencies, {
            typescript: '^5.9.0',
            tsx: '^4.0.0',
            '@types/node': '^22.0.0',
            '@types/express': '^5.0.0',
            '@types/cors': '^2.8.0',
            '@types/compression': '^1.7.0',
        });

        if (features.includes('jwt')) {
            devDependencies['@types/jsonwebtoken'] = '^9.0.0';
        }

        if (features.includes('testing')) {
            devDependencies['@types/supertest'] = '^6.0.0';
        }
    }

    // NPM scripts
    const scripts = isTypeScript
        ? {
              dev: 'tsx watch src/server.ts',
              build: 'tsc',
              start: 'node src/server.ts',
          }
        : {
              dev: 'node --watch src/server.js',
              start: 'node src/server.js',
          };

    if (features.includes('testing')) {
        scripts.test = isTypeScript ? 'tsx --test' : 'node --test';
    }

    // PM2 scripts
    if (features.includes('pm2')) {
        scripts['start:prod'] = 'pm2 start ecosystem.config.cjs';

        scripts['stop:prod'] = 'pm2 stop ecosystem.config.cjs';

        scripts['logs:prod'] = 'pm2 logs';
    }

    // Final package.json
    const packageJson = {
        name: config.projectName,

        version: '1.0.0',

        description: 'Generated using KH-NODE Framework',

        private: true,
        overrides: {
            exceljs: { unzipper: '0.12.5' },
            'pg-hstore': { underscore: '^1.13.8' },
        },

        main: isTypeScript ? 'src/server.ts' : `src/server.${extension}`,

        type: 'commonjs',

        scripts,

        engines: {
            node: '^22.22.2 || ^24.15.0 || >=26.0.0',
        },

        dependencies,

        devDependencies,
    };

    // Write package.json
    await fs.writeJson(path.join(projectPath, 'package.json'), packageJson, {
        spaces: 2,
    });

    console.log(chalk.green('✔ Created package.json'));

    return packageJson;
}

module.exports = generatePackage;
