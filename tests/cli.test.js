const test = require('node:test'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
const cli = require.resolve('../bin/cli'),
    kh = require('..');
test('switching .env files clears framework-injected keys', () => {
    const rootDir = fs.mkdtempSync('/tmp/kh-config-');
    fs.writeFileSync(
        rootDir + '/.env.development',
        'KH_TRANSIENT=present\nAPP_NAME=Dev',
    );
    fs.writeFileSync(rootDir + '/.env.test', 'APP_NAME=Test');
    kh.loadConfig({ rootDir, env: 'development' });
    assert.equal(process.env.KH_TRANSIENT, 'present');
    assert.equal(kh.loadConfig({ rootDir, env: 'test' }).appName, 'Test');
    assert.equal(process.env.KH_TRANSIENT, undefined);
});
test('interactive project and resource with mocked Inquirer', async (t) => {
    const inquirer = (await import('inquirer')).default;
    t.mock.method(inquirer, 'prompt', async (questions) => {
        if (questions[0].name === 'projectName') return { projectName: 'demo' };
        if (questions[0].name === 'name')
            return { name: 'Widget', fields: '{"name":{"type":"string"}}' };
        return {
            language: 'javascript',
            database: 'mysql',
            orm: 'sequelize',
            features: ['testing'],
            logger: 'console',
        };
    });
    const config = await require('../src/cli/options')(undefined, {
        interactive: true,
    });
    const root = fs.mkdtempSync('/tmp/kh-inquirer-');
    fs.writeFileSync(root + '/kh-node.config.json', JSON.stringify(config));
    await require('../src/cli/resource').make(
        'resource',
        undefined,
        { interactive: true },
        root,
    );
    assert.ok(fs.existsSync(root + '/src/models/Widget.model.js'));
});
test('CLI generators, project paths and guardrails', () => {
    const root = fs.mkdtempSync('/tmp/kh-cli-');
    const run = (cwd, ...args) =>
        require('node:child_process').execFileSync(
            process.execPath,
            [cli, ...args],
            { cwd, stdio: 'pipe', encoding: 'utf8' },
        );
    run(
        root,
        'new',
        'sample',
        '--database',
        'mysql,mongodb',
        '--features',
        'testing,pm2,docker,swagger',
        '--non-interactive',
    );
    const dir = root + '/sample',
        cmd = (...args) => run(dir, ...args);
    fs.symlinkSync(
        process.cwd() + '/node_modules',
        dir + '/node_modules',
        'dir',
    );
    assert.ok(fs.existsSync(dir + '/compose.yaml'));
    assert.ok(fs.existsSync(dir + '/ecosystem.config.cjs'));
    assert.throws(() => cmd('make:resource', 'Bad'));
    assert.throws(() => cmd('make:resource', '../bad', '--database', 'mysql'));
    for (const k of [
        'model',
        'controller',
        'service',
        'validation',
        'router',
        'middleware',
        'migration',
        'seeder',
        'cron',
        'mail',
        'version',
        'test',
    ]) {
        const name =
            {
                migration: 'create_products_table',
                seeder: 'ProductSeeder',
                version: 'v2',
            }[k] || 'Product';
        cmd('make:' + k, name, '--database', 'mysql');
    }
    assert.throws(() => cmd('migrate:reset', '--database', 'mysql'));
    assert.throws(() =>
        cmd('db:seed', '--database', 'mysql', '--env', 'production'),
    );
    assert.throws(() => cmd('serve', '--port', '-1'));
    assert.ok(
        fs.existsSync(
            dir + '/src/database/seeders/mysql/ProductSeeder.seeder.js',
        ),
    );
});
test('Connected adapter closes on failed startup (mock)', async () => {
    const manager = kh.createDatabaseManager(
        { database: 'multiple', databases: ['mysql', 'mongodb'], orm: 'knex' },
        {
            env: {
                MYSQL_USER: 'test',
                MYSQL_DATABASE: 'test',
                MONGODB_URI: 'mongodb://localhost/test',
            },
        },
    );
    let closed = 0;
    manager.createAdapter = (c) => ({
        async connect() {
            if (c.type === 'mongodb') throw Error('mock failure');
        },
        async disconnect() {
            closed++;
        },
    });
    await assert.rejects(manager.connectAll());
    assert.equal(closed, 1);
    assert.deepEqual(manager.getConnectedDatabases(), []);
});
test('versioned module and generated mail and cron exports', async () => {
    const root = fs.mkdtempSync('/tmp/kh-module-');
    const generate = require('../src/cli/resource').make;
    fs.writeFileSync(
        root + '/kh-node.config.json',
        JSON.stringify({
            features: ['jwt'],
            database: 'mysql',
            orm: 'sequelize',
        }),
    );
    fs.mkdirSync(root + '/node_modules');
    fs.symlinkSync(process.cwd(), root + '/node_modules/kh-node');
    for (const [kind, name] of [
        ['mail', 'Welcome'],
        ['cron', 'Daily'],
        ['middleware', 'Auth'],
        ['resource', 'Book'],
    ])
        await generate(kind, name, { apiVersion: 'v2', auth: true }, root);
    assert.equal(typeof require(root + '/src/middlewares/Auth.js'), 'function');
    assert.equal(
        require(root + '/src/mail/Welcome.js')('test@example.org').subject,
        'Welcome',
    );
    assert.equal(require(root + '/src/cron/Daily.js').schedule, '0 0 * * *');
    assert.equal(
        require('../src/core/modules').modules(root).routes[0][0],
        '/api/v2/books',
    );
});
