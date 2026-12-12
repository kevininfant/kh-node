const fs = require('fs-extra');
const path = require('node:path');
const chalk = require('chalk');

async function makeMigration(name, options = {}) {
    try {
        const rootDir = process.cwd();

        // Validate migration name
        if (!/^[a-z][a-z0-9_]{0,99}$/.test(name)) {
            throw new Error('Invalid migration name');
        }

        // Check project configuration
        const configPath = path.join(rootDir, 'kh-node.config.json');

        if (!(await fs.pathExists(configPath))) {
            throw new Error(
                'Run this command inside a KH-NODE generated project',
            );
        }

        const config = require('../select')(
            await fs.readJson(configPath),
            options.database,
        );

        const orm = config.orm;

        // Validate supported ORM
        if (!['sequelize', 'knex'].includes(orm)) {
            throw new Error('Migration requires Sequelize or Knex.js');
        }

        // Create migration directory
        const migrationDir = path.join(
            rootDir,
            'src',
            'database',
            'migrations',
            config.databaseDir,
        );

        await fs.ensureDir(migrationDir);

        // Generate UTC timestamp
        const timestamp = new Date().toISOString().replace(/\D/g, '');

        const fileName = `${timestamp}_${name}.js`;

        // Select ORM template
        const templatePath = path.resolve(
            __dirname,
            '../../../templates/migration',
            `${orm}.js`,
        );

        const template = await fs.readFile(templatePath, 'utf8');

        const filePath = path.join(migrationDir, fileName);

        // Create file without overwriting
        await fs.writeFile(filePath, template, {
            flag: 'wx',
        });

        console.log(chalk.green('\n✔ Migration created successfully!'));

        console.log(`\nORM  : ${orm}`);
        console.log(`File : ${fileName}`);
        console.log(`Path : ${filePath}\n`);
    } catch (error) {
        console.error(chalk.red(`Error: ${error.message}`));

        process.exitCode = 1;
    }
}

module.exports = makeMigration;
