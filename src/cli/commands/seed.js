const fs = require('fs-extra');
const path = require('node:path');
const chalk = require('chalk');

const loadConfig = require('../../config');

const { createDatabaseManager } = require('../../database');

const { createSeederManager } = require('../../database/seeders');

async function seed(options = {}) {
    let databaseManager;

    try {
        const rootDir = process.cwd();

        if (process.env.NODE_ENV === 'production')
            throw Error('Database CLI disabled in production');
        const environment = options.env || 'development';

        if (!['development', 'test'].includes(environment)) {
            throw new Error('Seeding is allowed only in development and test');
        }

        const configPath = path.join(rootDir, 'kh-node.config.json');

        if (!(await fs.pathExists(configPath))) {
            throw new Error('Run this command inside a KH-NODE project');
        }

        const config = require('../select')(
            await fs.readJson(configPath),
            options.database,
        );

        const orm = config.database === 'mongodb' ? 'mongoose' : config.orm;

        if (!['sequelize', 'knex', 'mongoose'].includes(orm)) {
            throw new Error('Unsupported ORM');
        }

        loadConfig({
            rootDir,
            env: environment,
        });

        console.log(chalk.cyan('\nKH-NODE Seeder System\n'));

        console.log(`Environment : ${environment}`);
        console.log(`Database    : ${config.database}`);
        console.log(`ORM         : ${orm}\n`);

        databaseManager = createDatabaseManager(config, {
            rootDir,
            databaseDir: config.databaseDir,
            logger: console,
        });

        await databaseManager.connectAll();

        const connection = databaseManager.getConnection(config.database);

        const seederManager = createSeederManager(connection, orm, {
            rootDir,
            databaseDir: config.databaseDir,
            logger: console,
        });

        if (options.name) {
            await seederManager.seedOne(options.name);

            console.log(chalk.green('\n✔ Seeder executed successfully'));
        } else {
            const result = await seederManager.seedAll();

            console.log(chalk.green(`\n✔ ${result.length} seeder(s) executed`));
        }
    } catch (error) {
        console.error(
            chalk.red(
                `Error: ${databaseManager ? error.original?.code || error.code || 'Database operation failed' : error.message}`,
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

module.exports = seed;
