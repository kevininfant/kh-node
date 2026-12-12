async function transaction(db, orm, work) {
    if (orm === 'mongoose') return db.transaction(work);
    if (!['knex', 'sequelize'].includes(orm)) throw Error('Unsupported ORM');
    return db.transaction(work);
}
// The unique row also protects MySQL migrations that implicitly commit DDL.
// A crashed worker deliberately leaves the row for operator review.
async function exclusive(db, orm, work) {
    const sql = orm === 'knex' ? (s) => db.raw(s) : (s) => db.query(s);
    await sql(
        'CREATE TABLE IF NOT EXISTS kh_migration_lock (id INTEGER PRIMARY KEY)',
    );
    try {
        await sql('INSERT INTO kh_migration_lock (id) VALUES (1)');
    } catch (cause) {
        throw Error('Cannot acquire migration lock', { cause });
    }
    try {
        return await work();
    } finally {
        await sql('DELETE FROM kh_migration_lock WHERE id = 1');
    }
}
module.exports = { transaction, exclusive };
