const fs = require('fs-extra');
const path = require('node:path');
const chalk = require('chalk');

const loadConfig = require('../../config');
const { createDatabaseManager } = require('../../database');
const { createMigrationManager } = require('../../database/migrations');

async function migrate(action, options = {}) {
    let databaseManager;

    try {
        const rootDir = process.cwd();

        const configPath = path.join(rootDir, 'kh-node.config.json');

        if (!(await fs.pathExists(configPath))) {
            throw new Error(
                'Run this command inside a KH-NODE generated project',
            );
        }

        const projectConfig = require('../select')(
            await fs.readJson(configPath),
            options.database,
        );

        if (process.env.NODE_ENV === 'production')
            throw Error('Database CLI disabled in production');
        const environment = options.env || 'development';

        if (!['development', 'test', 'production'].includes(environment)) {
            throw new Error('Invalid environment');
        }

        if (!['migrate', 'status', 'rollback', 'reset'].includes(action)) {
            throw new Error('Invalid migration action');
        }

        // Production safety
        if (environment === 'production') {
            throw new Error(
                'Production migration execution is not enabled yet',
            );
        }

        // Destructive operation confirmation
        if (['rollback', 'reset'].includes(action) && !options.force) {
            throw new Error(
                'This operation may delete data. Use --force to confirm.',
            );
        }

        const databases =
            projectConfig.database === 'multiple'
                ? projectConfig.databases || []
                : [projectConfig.database];

        const sqlDatabases = databases.filter((db) =>
            ['mysql', 'postgresql'].includes(db),
        );

        if (sqlDatabases.length !== 1) {
            throw new Error(
                'Exactly one SQL database is required for migrations',
            );
        }

        if (!['sequelize', 'knex'].includes(projectConfig.orm)) {
            throw new Error('Unsupported migration ORM');
        }

        const databaseName = sqlDatabases[0];

        // Load environment configuration
        loadConfig({
            rootDir,
            env: environment,
        });

        console.log(chalk.cyan('\nKH-NODE Migration System\n'));

        console.log(`Environment : ${environment}`);
        console.log(`Database    : ${databaseName}`);
        console.log(`ORM         : ${projectConfig.orm}\n`);

        // Connect only to the selected SQL database
        databaseManager = createDatabaseManager(
            {
                ...projectConfig,
                database: databaseName,
            },
            {
                rootDir,
                databaseDir: projectConfig.databaseDir,
                logger: console,
            },
        );

        await databaseManager.connectAll();

        const connection = databaseManager.getConnection(databaseName);

        const migrationManager = createMigrationManager(
            connection,
            projectConfig.orm,
            {
                rootDir,
                databaseDir: projectConfig.databaseDir,
                logger: console,
            },
        );

        switch (action) {
            case 'migrate': {
                const result = await migrationManager.migrate();

                console.log(
                    chalk.green(`\n✔ ${result.length} migration(s) executed`),
                );

                break;
            }

            case 'status': {
                const result = await migrationManager.status();

                if (result.length === 0) {
                    console.log('No migration files found');
                } else {
                    console.table(result);
                }

                break;
            }

            case 'rollback': {
                const result = await migrationManager.rollback();

                console.log(
                    chalk.green(
                        `\n✔ ${result.length} migration(s) rolled back`,
                    ),
                );

                break;
            }

            case 'reset': {
                const result = await migrationManager.reset();

                console.log(
                    chalk.green(`\n✔ ${result.length} migration(s) reset`),
                );

                break;
            }
        }
    } catch (error) {
        console.error(
            chalk.red(
                `\nError: ${databaseManager ? error.original?.code || error.code || 'Database operation failed' : error.message}`,
            ),
        );

        process.exitCode = 1;
    } finally {
        if (databaseManager) {
            try {
                await databaseManager.disconnectAll();
            } catch (error) {
                console.error(chalk.red('Database disconnection failed'));

                process.exitCode = 1;
            }
        }
    }
}

module.exports = migrate;
