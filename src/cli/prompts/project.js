async function projectPrompts(projectName) {
    const { default: inquirer } = await import('inquirer');

    const answers = await inquirer.prompt([
        {
            type: 'select',
            name: 'language',
            message: 'Select programming language:',
            choices: [
                { name: 'JavaScript', value: 'javascript' },
                { name: 'TypeScript', value: 'typescript' },
            ],
            default: 'javascript',
        },
        {
            type: 'select',
            name: 'database',
            message: 'Select database:',
            choices: [
                { name: 'MySQL', value: 'mysql' },
                { name: 'PostgreSQL', value: 'postgresql' },
                { name: 'MongoDB', value: 'mongodb' },
                { name: 'Multiple Databases', value: 'multiple' },
                { name: 'None', value: 'none' },
            ],
        },
        {
            type: 'checkbox',
            name: 'databases',
            message: 'Select required databases:',
            choices: [
                { name: 'MySQL', value: 'mysql' },
                { name: 'PostgreSQL', value: 'postgresql' },
                { name: 'MongoDB', value: 'mongodb' },
            ],
            when: (answers) => answers.database === 'multiple',
            validate: (values) =>
                values.length >= 2 || 'Select at least two databases',
        },
        {
            type: 'select',
            name: 'orm',
            message: 'Select ORM / Query Builder:',
            choices: [
                { name: 'Sequelize', value: 'sequelize' },
                { name: 'Knex.js', value: 'knex' },
            ],
            when: (answers) =>
                ['mysql', 'postgresql'].includes(answers.database) ||
                answers.databases?.some((db) =>
                    ['mysql', 'postgresql'].includes(db),
                ),
        },
        {
            type: 'checkbox',
            name: 'features',
            message: 'Select additional features:',
            choices: [
                'refresh',
                'queue',
                { name: 'JWT Authentication', value: 'jwt' },
                { name: 'Swagger Documentation', value: 'swagger' },
                { name: 'Socket.io', value: 'socket' },
                { name: 'Redis Cache', value: 'redis' },
                { name: 'Cron Jobs', value: 'cron' },
                { name: 'Email Service', value: 'mailer' },
                { name: 'Excel Import / Export', value: 'excel' },
                { name: 'File Upload', value: 'upload' },
                { name: 'Rate Limiting', value: 'rateLimit', checked: true },
                { name: 'Data Encryption', value: 'encryption' },
                { name: 'PM2', value: 'pm2' },
                { name: 'Docker', value: 'docker' },
                { name: 'Automated Testing', value: 'testing', checked: true },
            ],
        },
        {
            type: 'confirm',
            name: 'rbac',
            message: 'Enable Role Based Access Control?',
            default: true,
            when: (answers) => answers.features.includes('jwt'),
        },
        {
            type: 'select',
            name: 'logger',
            message: 'Select logging system:',
            choices: [
                { name: 'Winston Logger', value: 'winston' },
                { name: 'Console Logger', value: 'console' },
            ],
        },
        {
            type: 'confirm',
            name: 'sampleCrud',
            message: 'Generate sample Product CRUD?',
            default: true,
            when: (answers) => answers.database !== 'none',
        },
        {
            type: 'confirm',
            name: 'installDependencies',
            message: 'Install NPM dependencies automatically?',
            default: true,
        },
        {
            type: 'confirm',
            name: 'git',
            message: 'Initialize Git repository?',
            default: true,
        },
    ]);

    return {
        projectName,
        ...answers,
        rbac: answers.rbac ?? false,
    };
}

module.exports = projectPrompts;
