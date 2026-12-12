// Opt in only through a local, newly initialized temporary cluster.
const fs = require('node:fs'),
    kh = require('..'),
    assert = require('node:assert/strict');
const path = require('node:path');
const dir = process.env.KH_TEMP_DB;
async function live(database, orm, env) {
    const manager = kh.createDatabaseManager({ database, orm }, { env });
    try {
        await manager.connectAll();
        assert.equal((await manager.healthCheck()).status, 'healthy');
        const db = manager.getConnection(database);
        const spec = {
            database,
            orm,
            table: 'products_' + orm,
            fields: { name: { type: 'string', unique: true, required: true } },
        };
        let m;
        if (orm !== 'mongoose') {
            const rootDir = fs.mkdtempSync('/tmp/kh-migrate-');
            const folder = path.join(rootDir, 'src/database/migrations');
            fs.mkdirSync(folder, { recursive: true });
            fs.writeFileSync(
                folder + '/20261213000000000_products.js',
                'module.exports=require(' +
                    JSON.stringify(require.resolve('..')) +
                    ').resource.migration(' +
                    JSON.stringify(spec) +
                    ')',
            );
            m = kh.createMigrationManager(db, orm, { rootDir });
            await m.migrate();
            assert.equal((await m.migrate()).length, 0);
        }
        const r = kh.resource;
        await r.seed(db, spec);
        await r.seed(db, spec);
        const [item] = await r.service(db, spec, 'POST', undefined, {
            name: "O'Brien",
        });
        const id = String(item.id);
        await r.service(db, spec, 'PATCH', id, { name: 'book' });
        const [rows, meta] = await r.service(
            db,
            spec,
            'GET',
            undefined,
            null,
            r.query(spec, { search: 'book' }),
        );
        assert.equal(meta.total, 1);
        assert.equal(rows[0].name, 'book');
        await r.service(db, spec, 'DELETE', id);
        if (m) {
            await m.rollback();
            await m.migrate();
            await m.reset();
            const { exclusive } = require('../src/database/transactions');
            await exclusive(db, orm, () =>
                assert.rejects(m.migrate(), /migration lock/),
            );
            const original = m.repository.record;
            m.repository.record = async () => {
                throw Error('history unavailable');
            };
            await assert.rejects(m.migrate(), /history unavailable/);
            m.repository.record = original;
            const exists =
                orm === 'knex'
                    ? await db.schema.hasTable(spec.table)
                    : (await db.getQueryInterface().showAllTables()).includes(
                          spec.table,
                      );
            assert.equal(
                exists,
                false,
                'DDL should roll back if history fails',
            );
            assert.equal((await m.status())[0].status, 'Pending');
        }
        console.log(orm, 'OK');
    } finally {
        await manager.disconnectAll();
    }
}
async function main() {
    if (
        dir &&
        /^\/tmp\/tmp\.[a-zA-Z0-9]+$/.test(dir) &&
        fs.existsSync(dir + '/data/postmaster.pid')
    ) {
        const env = {
            POSTGRES_HOST: '127.0.0.1',
            POSTGRES_PORT: '55939',
            POSTGRES_DATABASE: 'postgres',
            POSTGRES_USER: 'kh_test',
            POSTGRES_PASSWORD: fs
                .readFileSync(dir + '/password', 'utf8')
                .trim(),
        };
        for (const orm of ['knex', 'sequelize'])
            await live('postgresql', orm, env);
    } else if (process.env.KH_TEMP_MONGO) {
        const { MongoMemoryServer } = require(process.env.KH_TEMP_MONGO);
        const server = await MongoMemoryServer.create();
        try {
            await live('mongodb', 'mongoose', { MONGODB_URI: server.getUri() });
        } finally {
            await server.stop();
        }
    } else throw Error('A disposable database is required');
}
main().catch((e) => {
    console.error(
        e.name,
        e.code || e.original?.code,
        e.stack
            ?.split('\n')
            .filter((l) => l.includes(' at '))
            .slice(0, 4),
    );
    process.exitCode = 1;
});
