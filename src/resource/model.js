const types = {
    string: 'STRING',
    integer: 'INTEGER',
    boolean: 'BOOLEAN',
    number: 'DOUBLE',
};
function columns(spec, S) {
    const cols = {
        id: { type: S.INTEGER, primaryKey: true, autoIncrement: true },
    };
    for (const [k, f] of Object.entries(spec.fields))
        cols[k] = {
            type: S[types[f.type]],
            ...(f.references
                ? { references: { model: f.references, key: 'id' } }
                : {}),
            allowNull: !f.required,
            unique: !!f.unique,
            ...(f.default !== undefined ? { defaultValue: f.default } : {}),
        };
    return cols;
}
function migration(spec) {
    const table = spec.table;
    return spec.orm === 'sequelize'
        ? {
              up: (q, S, transaction) =>
                  q.createTable(table, columns(spec, S), { transaction }),
              down: (q, S, transaction) => q.dropTable(table, { transaction }),
          }
        : {
              up: (db) =>
                  db.schema.createTable(table, (t) => {
                      t.increments('id');
                      for (const [k, f] of Object.entries(spec.fields)) {
                          const col =
                              t[f.type === 'number' ? 'double' : f.type](k);
                          if (f.references)
                              col.references('id').inTable(f.references);
                          if (f.required) col.notNullable();
                          if (f.unique) col.unique();
                          if (f.default !== undefined) col.defaultTo(f.default);
                      }
                  }),
              down: (db) => db.schema.dropTable(table),
          };
}
function model(db, spec) {
    const { table, fields, orm } = spec;
    if (orm === 'knex') return () => db(table);
    if (orm === 'sequelize')
        return (
            db.models[table] ||
            db.define(table, columns(spec, db.constructor), {
                tableName: table,
                timestamps: false,
                underscored: false,
            })
        );
    if (db.models[table]) return db.models[table];
    const schema = {};
    for (const [k, f] of Object.entries(fields))
        schema[k] = {
            ...f,
            type:
                f.type === 'string'
                    ? String
                    : f.type === 'boolean'
                      ? Boolean
                      : Number,
        };
    return db.model(
        table,
        new db.base.Schema(schema, { versionKey: false, strict: 'throw' }),
        table,
    );
}
async function seed(db, spec) {
    const m = model(db, spec);
    const data = {},
        key = Object.keys(spec.fields).find((k) => spec.fields[k].unique);
    for (const [k, f] of Object.entries(spec.fields))
        data[k] =
            f.default ??
            (f.type === 'string'
                ? 'Sample ' + k
                : f.type === 'boolean'
                  ? true
                  : 1);
    if (spec.orm === 'mongoose') {
        await m.createIndexes();
        return m.updateOne(
            key ? { [key]: data[key] } : data,
            { $setOnInsert: data },
            { upsert: true },
        );
    }
    if (spec.orm === 'sequelize')
        return m.findOrCreate({
            where: key ? { [key]: data[key] } : data,
            defaults: data,
        });
    if (key) return m().insert(data).onConflict(key).ignore();
    if (!(await m().where(data).first())) await m().insert(data);
}
module.exports = { migration, model, seed };
