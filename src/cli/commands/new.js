const chalk = require('chalk');
const path = require('node:path');
const fs = require('fs-extra');
const { spawnSync } = require('node:child_process');

// Project generators
const generateProject = require('../generators/project');
const generatePackage = require('../generators/package');
const generateEnv = require('../generators/env');
const generateApplication = require('../generators/application');

// Execute terminal commands
function runCommand(command, args, cwd) {
    const result = spawnSync(command, args, {
        cwd,
        stdio: 'inherit',
        shell: false,
    });

    if (result.error) {
        throw result.error;
    }

    if (result.status !== 0) {
        throw new Error(`${command} command failed`);
    }
}

// Create new project
async function newProject(projectName, options) {
    try {
        const config = await require('../options')(projectName, options);
        projectName = config.projectName;
        // Validate project name
        if (
            !projectName ||
            projectName.length > 100 ||
            !/^[a-z0-9][a-z0-9-]*$/.test(projectName)
        ) {
            throw new Error('Invalid project name');
        }

        const projectPath = path.resolve(process.cwd(), projectName);

        // Prevent existing directory overwrite
        if (await fs.pathExists(projectPath)) {
            throw new Error(`Directory "${projectName}" already exists`);
        }

        console.log(chalk.cyan.bold('\nKH-NODE Framework'));

        console.log(chalk.gray('Interactive Project Generator\n'));

        config.rbac = config.rbac ?? false;

        console.log(chalk.cyan.bold('\nGenerating project...\n'));

        // Generate folder structure
        await generateProject(config, projectPath);

        // Generate package.json
        await generatePackage(config, projectPath);

        // Generate environment files
        await generateEnv(config, projectPath);

        // Generate application files
        await generateApplication(config, projectPath);
        await require('../generators/deployment')(config, projectPath);
        if (config.sampleCrud)
            await require('../resource').make(
                'resource',
                'Product',
                {
                    database:
                        config.database === 'multiple'
                            ? config.databases[0]
                            : config.database,
                    seeder: true,
                },
                projectPath,
            );

        // Install dependencies
        if (config.installDependencies) {
            console.log(chalk.cyan('\nInstalling dependencies...\n'));

            runCommand('npm', ['install'], projectPath);

            console.log(chalk.green('✔ Dependencies installed'));
        }

        // Initialize Git
        if (config.git) {
            runCommand('git', ['init'], projectPath);

            console.log(chalk.green('✔ Git initialized'));
        }

        // Success message
        console.log(chalk.green.bold('\n✔ Project created successfully!'));

        console.log(chalk.cyan(`\nProject: ${projectName}`));

        console.log(chalk.gray(`Location: ${projectPath}`));

        console.log(chalk.yellow('\nNext steps:\n'));

        console.log(`cd ${projectName}`);

        if (!config.installDependencies) {
            console.log('npm install');
        }

        console.log('npm run dev');

        console.log(chalk.cyan('\nHappy Coding with KH-NODE!\n'));
    } catch (error) {
        if (error.name === 'ExitPromptError') {
            console.log(chalk.yellow('\nProject creation cancelled.'));

            return;
        }

        console.error(chalk.red(`\nError: ${error.message}`));

        process.exitCode = 1;
    }
}

module.exports = newProject;
