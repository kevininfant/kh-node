const test = require('node:test'),
    assert = require('node:assert/strict'),
    fs = require('node:fs'),
    kh = require('..');
for (const action of ['rollback', 'reset'])
    test(
        action +
            ' Knex migration history and repeatable seeds on disposable pg-mem',
        async (t) => {
            const db = require('pg-mem')
                .newDb({ noAstCoverageCheck: true })
                .adapters.createKnex();
            t.after(() => db.destroy());
            const rootDir = fs.mkdtempSync('/tmp/kh-db-');
            const dir = rootDir + '/src/database';
            for (const d of ['migrations', 'seeders'])
                fs.mkdirSync(dir + '/' + d, { recursive: true });
            fs.writeFileSync(
                dir + '/migrations/20261213000000000_items.js',
                `exports.up=db=>db.schema.createTable('items',t=>t.string('name').unique());exports.down=db=>db.schema.dropTable('items')`,
            );
            fs.writeFileSync(
                dir + '/seeders/Item.seeder.js',
                `exports.run=db=>db('items').insert({name:'sample'}).onConflict('name').ignore()`,
            );
            const m = kh.createMigrationManager(db, 'knex', { rootDir }),
                s = kh.createSeederManager(db, 'knex', { rootDir });
            await m.migrate();
            await s.seedAll();
            await s.seedOne('Item');
            assert.equal((await db('items')).length, 1);
            await assert.rejects(s.seedOne('../Item'));
            assert.equal((await m.status())[0].status, 'Executed');
            await m[action]();
            assert.equal((await m.status())[0].status, 'Pending');
        },
    );
