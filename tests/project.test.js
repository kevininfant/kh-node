const test = require('node:test'),
    assert = require('node:assert/strict'),
    fs = require('node:fs'),
    request = require('supertest');
const cli = require.resolve('../bin/cli');
function project(lang = 'javascript', features = 'testing,swagger') {
    const cwd = fs.mkdtempSync('/tmp/kh-project-');
    const run = (args, dir = cwd) =>
        require('node:child_process').execFileSync(
            process.execPath,
            [cli, ...args],
            { cwd: dir, stdio: 'pipe' },
        );
    run([
        'new',
        'shop',
        '--non-interactive',
        '--database',
        'postgresql',
        '--orm',
        'knex',
        '--features',
        features,
        '--logger',
        'console',
        '--sample-crud',
        '--language',
        lang,
    ]);
    const root = cwd + '/shop';
    fs.mkdirSync(root + '/node_modules');
    fs.symlinkSync(process.cwd(), root + '/node_modules/kh-node');
    fs.symlinkSync(
        process.cwd() + '/node_modules/express',
        root + '/node_modules/express',
    );
    return { root, run: (args) => run(args, root) };
}
for (const lang of ['javascript', 'typescript'])
    test(lang + ' generated CRUD via pg-mem', async (t) => {
        const { root, run } = project(lang);
        assert.throws(() => run(['make:resource', 'Product']));
        const db = require('pg-mem')
            .newDb({ noAstCoverageCheck: true })
            .adapters.createKnex();
        t.after(() => db.destroy());
        await require('..')
            .createMigrationManager(db, 'knex', { rootDir: root })
            .migrate();
        const seeds = require('..').createSeederManager(db, 'knex', {
            rootDir: root,
        });
        await seeds.seedAll();
        await seeds.seedAll();
        const app = require(
            root + '/src/app.' + (lang === 'typescript' ? 'ts' : 'js'),
        )({ env: 'test' });
        app.locals.db = { getConnection: () => db };
        const api = request(app),
            url = '/api/v1/products';
        await api.get('/api/v1/welcome').expect(200);
        await api.get('/openapi.json').expect(200);
        await api.post(url).send({ name: 'a', admin: true }).expect(422);
        await api
            .post(url)
            .send({ name: { $gt: '' } })
            .expect(422);
        await api.get(url + '?sort=unknown').expect(422);
        const r = await api.post(url).send({ name: 'Pen' }).expect(201);
        const item = url + '/' + r.body.data.id;
        await api.get(item).expect(200);
        await api.put(item).send({ name: 'Book' }).expect(200);
        await api.patch(item).send({ name: "John's" }).expect(200);
        const list = await api.get(url + '?limit=1&fields=name').expect(200);
        assert.equal(list.body.meta.total, 2);
        await api.delete(item).expect(200);
        await api.get(item).expect(404);
    });
