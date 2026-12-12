const fs = require('fs-extra');
const path = require('node:path');
const chalk = require('chalk');

async function makeSeeder(name, options = {}) {
    try {
        if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,99}$/.test(name)) {
            throw new Error('Invalid seeder name');
        }

        const rootDir = process.cwd();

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

        const seederDir = path.join(
            rootDir,
            'src',
            'database',
            'seeders',
            config.databaseDir,
        );

        await fs.ensureDir(seederDir);

        const fileName = `${name}.seeder.js`;

        const filePath = path.join(seederDir, fileName);

        const templatePath = path.resolve(
            __dirname,
            '../../../templates/seeder',
            `${orm}.js`,
        );

        const modelName = name.replace(/Seeder$/, '');
        const modelPath = path.resolve(
            rootDir,
            'src/models',
            modelName +
                '.model.' +
                (config.language === 'typescript' ? 'ts' : 'js'),
        );
        let template = await fs.readFile(templatePath, 'utf8');
        if (await fs.pathExists(modelPath)) {
            const spec = require(modelPath);
            if (spec.database !== config.database)
                throw Error('Seeder database mismatch');
            template =
                "exports.run=db=>require('kh-node').resource.seed(db," +
                JSON.stringify(spec) +
                ')\n';
        }

        await fs.writeFile(filePath, template, { flag: 'wx' });

        console.log(chalk.green('\n✔ Seeder created successfully'));

        console.log(`File: ${filePath}`);
    } catch (error) {
        console.error(chalk.red(`Error: ${error.message}`));

        process.exitCode = 1;
    }
}

module.exports = makeSeeder;
