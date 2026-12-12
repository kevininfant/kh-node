module.exports = async function options(projectName, o) {
    const interactive =
        o.interactive ||
        (process.stdin.isTTY && !o.nonInteractive && !process.env.CI);
    if (interactive && !projectName)
        projectName = (
            await (
                await import('inquirer')
            ).default.prompt([
                { name: 'projectName', type: 'input', message: 'Project name' },
            ])
        ).projectName;
    const databases = (o.database || 'none').split(',');
    const c = interactive
        ? await require('./prompts/project')(projectName)
        : {
              projectName,
              language: o.language || 'javascript',
              database: databases.length > 1 ? 'multiple' : databases[0],
              databases,
              orm: o.orm || 'sequelize',
              features: o.features?.split(',') || [],
              logger: o.logger || 'winston',
              installDependencies: !!o.install,
              git: !!o.git,
              sampleCrud: !!o.sampleCrud,
              rbac: !!o.rbac,
          };
    const dbs = c.database === 'multiple' ? c.databases : [c.database];
    if (
        !['javascript', 'typescript'].includes(c.language) ||
        !['console', 'winston'].includes(c.logger) ||
        dbs.some(
            (d) => !['mysql', 'postgresql', 'mongodb', 'none'].includes(d),
        ) ||
        new Set(dbs).size !== dbs.length ||
        (dbs.length > 1 && dbs.includes('none')) ||
        (dbs.some((d) => ['mysql', 'postgresql'].includes(d)) &&
            !['knex', 'sequelize'].includes(c.orm)) ||
        c.features.some(
            (f) =>
                !'jwt refresh swagger socket redis queue cron mailer excel upload rateLimit encryption pm2 docker testing'
                    .split(' ')
                    .includes(f),
        )
    )
        throw Error('Invalid project options');
    if (c.database === 'mongodb') c.orm = 'mongoose';
    if (
        c.features.includes('refresh') ||
        c.rbac ||
        c.features.includes('socket')
    )
        c.features.push('jwt');
    if (c.features.includes('queue') || c.features.includes('cron'))
        c.features.push('redis');
    if (c.sampleCrud && c.database === 'none')
        throw Error('Sample CRUD needs a database');
    if (c.sampleCrud) c.features.push('testing');
    c.features = [...new Set(c.features)];
    if (o.framework) {
        if (
            !/^file:[^\r\n]+\.tgz$/.test(o.framework) &&
            !/^\d+\.\d+\.\d+$/.test(o.framework)
        )
            throw Error('Use file:PATH.tgz or a pinned framework version');
        c.framework = o.framework.startsWith('file:')
            ? 'file:' + require('node:path').resolve(o.framework.slice(5))
            : o.framework;
    }
    return c;
};
