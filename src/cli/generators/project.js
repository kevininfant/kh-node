const fs = require('fs-extra');
const path = require('node:path');
const chalk = require('chalk');

async function generateProject(config, projectPath) {
    // Create root directory without overwriting
    await fs.mkdir(projectPath);

    const folders = [
        'src',
        'src/controllers',
        'src/models',
        'src/routes',
        'src/routes/v1',
        'src/services',
        'src/validations',
        'src/middlewares',
        'src/config',
        'src/utils',
    ];

    const features = config.features || [];

    // Database folders
    if (config.database !== 'none') {
        folders.push(
            'src/database',
            'src/database/migrations',
            'src/database/seeders',
        );
    }

    // Feature-based folders
    const featureFolders = {
        queue: ['src/queue'],
        jwt: ['src/auth'],
        swagger: ['src/docs'],
        socket: ['src/socket'],
        redis: ['src/cache'],
        cron: ['src/cron'],
        mailer: ['src/mail', 'src/mail/templates'],
        excel: ['src/excel'],
        upload: ['uploads'],
        encryption: ['src/security'],
        testing: ['tests', 'tests/unit', 'tests/integration'],
        docker: ['docker'],
    };

    for (const feature of features) {
        if (featureFolders[feature]) {
            folders.push(...featureFolders[feature]);
        }
    }

    if (config.rbac) {
        folders.push('src/permissions');
    }

    if (config.logger === 'winston') {
        folders.push('logs');
    }

    // Generate directories
    for (const folder of new Set(folders)) {
        await fs.ensureDir(path.join(projectPath, folder));

        console.log(chalk.green(`✔ Created ${folder}`));
    }

    // Save project configuration
    await fs.writeJson(
        path.join(projectPath, 'kh-node.config.json'),
        { ...config, framework: undefined },
        {
            spaces: 2,
        },
    );

    console.log(chalk.green('✔ Created kh-node.config.json'));

    return projectPath;
}

module.exports = generateProject;
