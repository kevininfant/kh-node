#!/usr/bin/env node

const { Command } = require('commander');
const chalk = require('chalk');

const packageJson = require('../package.json');

const serve = require('../src/cli/commands/serve');
const newProject = require('../src/cli/commands/new');
const makeMigration = require('../src/cli/commands/makeMigration');
const migrate = require('../src/cli/commands/migrate');
const makeSeeder = require('../src/cli/commands/makeSeeder');

const seed = require('../src/cli/commands/seed');

const program = new Command();

program
    .name('kh-node')
    .description('KH-NODE - Node.js MVC Framework')
    .version(packageJson.version, '-v, --version', 'Display framework version');

// New Project Command
program
    .command('new [projectName]')
    .description('Create a new KH-NODE project')
    .option('--interactive')
    .option('--non-interactive')
    .option('--database <list>')
    .option('--language <name>')
    .option('--orm <name>')
    .option('--logger <name>')
    .option('--features <list>')
    .option('--framework <package>')
    .option('--install')
    .option('--git')
    .option('--sample-crud')
    .option('--rbac')
    .action(async (projectName, options) => {
        await newProject(projectName, options);
    });

// Development Server
program
    .command('serve')
    .description('Start development server')
    .option('-p, --port <port>', 'Server port')
    .option('-H, --host <host>', 'Server host', '127.0.0.1')
    .action(async (options) => {
        await serve({
            ...options,
            env: 'development',
        });
    });

// Production Server
program
    .command('start:prod')
    .description('Start production server')
    .option('-p, --port <port>', 'Server port')
    .option('-H, --host <host>', 'Server host', '127.0.0.1')
    .action(async (options) => {
        await serve({
            ...options,
            env: 'production',
        });
    });

// Framework Information
program
    .command('info')
    .description('Display framework information')
    .action(() => {
        console.log(chalk.cyan.bold('\nKH-NODE'));
        console.log(chalk.gray('-------------------------'));

        console.log(`Version : ${packageJson.version}`);
        console.log(`Author  : ${packageJson.author}`);
        console.log(`Node.js : ${process.version}`);
        console.log(`Platform: ${process.platform}`);

        console.log(chalk.gray('-------------------------'));
    });
program
    .command('make:migration <name>')
    .description('Generate a database migration file')
    .action(async (name, options) => {
        await makeMigration(name, options);
    });

program
    .command('migrate')
    .description('Execute pending database migrations')
    .option('-e, --env <environment>', 'Environment', 'development')
    .action(async (options) => {
        await migrate('migrate', options);
    });

program
    .command('migrate:status')
    .description('Display migration status')
    .option('-e, --env <environment>', 'Environment', 'development')
    .action(async (options) => {
        await migrate('status', options);
    });

program
    .command('migrate:rollback')
    .description('Rollback the latest migration batch')
    .option('-e, --env <environment>', 'Environment', 'development')
    .option('--force', 'Confirm rollback')
    .action(async (options) => {
        await migrate('rollback', options);
    });

program
    .command('migrate:reset')
    .description('Rollback all executed migrations')
    .option('-e, --env <environment>', 'Environment', 'development')
    .option('--force', 'Confirm migration reset')
    .action(async (options) => {
        await migrate('reset', options);
    });

program
    .command('make:seeder <name>')
    .description('Generate a database seeder file')
    .action(async (name, options) => {
        await makeSeeder(name, options);
    });

program
    .command('db:seed')
    .description('Execute database seeders')
    .option('-n, --name <name>', 'Execute a specific seeder')
    .option('-e, --env <environment>', 'Environment', 'development')
    .action(async (options) => {
        await seed(options);
    });
for (const command of program.commands)
    if (/^(make:migration|make:seeder|migrate|db:seed)/.test(command.name()))
        command.option('--database <name>', 'Select database');
require('../src/cli/resource').register(program);
require('../src/cli/tools')(program);
// Execute CLI Commands
const openWizard = process.argv.length === 2 && process.stdin.isTTY && !process.env.CI;
const args = openWizard ? [...process.argv, 'new'] : process.argv;

program.parseAsync(args).catch((err) => {
    console.error(chalk.red(err.message));
    process.exitCode = 1;
});
