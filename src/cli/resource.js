const fs = require('fs-extra'),
    path = require('node:path');
const select = require('./select');
const kinds = [
    'model',
    'controller',
    'service',
    'validation',
    'router',
    'resource',
    'middleware',
    'cron',
    'mail',
    'version',
    'test',
];
const switches = [
    'auth',
    'swagger',
    'migration',
    'seeder',
    'test',
    'pagination',
    'sorting',
    'filtering',
];
const ident = /^[A-Za-z][A-Za-z0-9_]{0,47}$/;
const defaultFields = {
    name: { type: 'string', required: true, unique: true },
};
async function make(kind, name, o = {}, root = process.cwd()) {
    const config = await fs.readJson(path.join(root, 'kh-node.config.json'));
    if (
        o.interactive ||
        (!name && !process.env.CI && process.stdin.isTTY && !o.nonInteractive)
    ) {
        const { default: inquirer } = await import('inquirer');
        const answers = await inquirer.prompt([
            {
                type: 'input',
                name: 'name',
                message: 'Resource name',
                default: name,
            },
            ...[
                'database',
                'orm',
                'apiVersion',
                'table',
                'role',
                'permission',
            ].map((k) => ({
                type: 'input',
                name: k,
                message: k,
                default: o[k] || '',
            })),
            {
                type: 'input',
                name: 'fields',
                message:
                    'Fields JSON (type, required, unique, default, references)',
                default: JSON.stringify(defaultFields),
            },
            ...switches.map((k) => ({
                type: 'confirm',
                name: k,
                message: k,
                default: [
                    'pagination',
                    'sorting',
                    'filtering',
                    'test',
                    'migration',
                ].includes(k),
            })),
        ]);
        name = answers.name;
        Object.assign(o, answers);
    }
    const version = kind === 'version' ? name : o.apiVersion || 'v1';
    if (
        !name ||
        typeof name !== 'string' ||
        !ident.test(name) ||
        !/^v[1-9]\d*$/.test(version)
    )
        throw Error('Invalid name or API version');
    const ext = config.language === 'typescript' ? 'ts' : 'js';
    const files = {},
        add = (file, body) => (files[file] = body + '\n');
    const table = o.table || name.toLowerCase() + 's';
    if (!ident.test(table) || table.startsWith('kh_'))
        throw Error('Invalid table');
    const prefix = 'src/routes/' + version + '/';
    const lib = "require('kh-node')";
    const base = 'src/';
    const route = prefix + name + '.router.' + ext;
    const output = (part, file, body) => {
        if (kind === part || kind === 'resource')
            add(base + file + '.' + ext, body);
    };
    if (kind === 'version')
        add(
            prefix + 'index.' + ext,
            "module.exports=require('express').Router()",
        );
    else if (kind === 'middleware')
        add(
            'src/middlewares/' + name + '.' + ext,
            "module.exports=require('kh-node').authorize({})",
        );
    else if (kind === 'cron')
        add(
            'src/cron/' + name + '.' + ext,
            "module.exports={schedule:'0 0 * * *',run:async()=>console.info(" +
                JSON.stringify(name) +
                ')}',
        );
    else if (kind === 'mail')
        add(
            'src/mail/' + name + '.' + ext,
            'module.exports=(to)=>({to,subject:' +
                JSON.stringify(name) +
                ",text:'Welcome!'})",
        );
    else {
        const selected = select(config, o.database || undefined);
        if (
            (o.auth || o.role || o.permission) &&
            !config.features.includes('jwt')
        )
            throw Error('Enable jwt before generating a protected resource');
        if (o.orm && o.orm !== selected.orm)
            throw Error('ORM must match configured database');
        let fields = defaultFields;
        if (o.fields)
            try {
                fields = JSON.parse(o.fields);
            } catch {
                throw Error('Invalid fields JSON');
            }
        if (
            !fields ||
            typeof fields !== 'object' ||
            Array.isArray(fields) ||
            !Object.keys(fields).length
        )
            throw Error('Expected field definitions');
        for (const [k, f] of Object.entries(fields)) {
            if (
                !ident.test(k) ||
                /^(id|password.*|.*hash|.*secret|.*token|constructor|prototype|then|save|remove|toJSON|page|limit|fields|sort|search|order)$/i.test(
                    k,
                ) ||
                k in Object.prototype ||
                !['string', 'integer', 'boolean', 'number'].includes(f?.type) ||
                Object.keys(f).some(
                    (key) =>
                        ![
                            'type',
                            'required',
                            'unique',
                            'default',
                            'references',
                        ].includes(key),
                ) ||
                ['required', 'unique'].some(
                    (key) => key in f && typeof f[key] !== 'boolean',
                ) ||
                (f.default !== undefined &&
                    !require('../resource').valid(f, f.default)) ||
                ('references' in f &&
                    (typeof f.references !== 'string' ||
                        !ident.test(f.references) ||
                        f.type !== 'integer' ||
                        selected.orm === 'mongoose'))
            )
                throw Error('Invalid field definition');
        }
        if (kind === 'resource' || kind === 'router') {
            for (const file of require('../core/modules').files(
                path.join(root, 'src/models'),
                /\.model\.(js|ts)$/,
            )) {
                const other = require(file);
                if (
                    other.name !== name &&
                    other.table?.toLowerCase() === table.toLowerCase() &&
                    other.version === version
                )
                    throw Error('Duplicate route');
            }
        }
        const spec = {
            name,
            table,
            fields,
            version,
            database: selected.database,
            orm: selected.orm,
            role: o.role,
            permission: o.permission,
        };
        for (const option of ['filterFields', 'sortFields']) {
            if (o[option] === undefined) continue;
            const values = o[option].split(',');
            if (!values.every((k) => Object.hasOwn(fields, k)))
                throw Error('Unknown query field');
            spec[option] = values;
        }
        for (const key of switches)
            spec[key] =
                o[key] ??
                (key === 'swagger'
                    ? config.features.includes('swagger')
                    : undefined);
        const json = JSON.stringify(spec, null, 2);
        output('model', 'models/' + name + '.model', 'module.exports=' + json);
        output(
            'service',
            'services/' + name + '.service',
            'module.exports=' + lib + '.resource.service',
        );
        output(
            'validation',
            'validations/' + name + '.validation',
            'module.exports=' + lib + '.resource.validate',
        );
        const dep = (dir, part) =>
            "require('../" + dir + '/' + name + '.' + part + '.' + ext + "')";
        output(
            'controller',
            'controllers/' + name + '.controller',
            'module.exports=' +
                lib +
                '.resource.controller(' +
                [
                    dep('models', 'model'),
                    dep('services', 'service'),
                    dep('validations', 'validation'),
                ].join(',') +
                ')',
        );
        if (['router', 'resource'].includes(kind))
            add(
                route,
                'module.exports=' +
                    lib +
                    ".resource.router(require('../../models/" +
                    name +
                    '.model.' +
                    ext +
                    "'),require('../../controllers/" +
                    name +
                    '.controller.' +
                    ext +
                    "'))",
            );
        const dir = (d) =>
            path.join('src/database', d, selected.databaseDir) + '/';
        if (kind === 'resource') {
            if (selected.orm !== 'mongoose' && o.migration !== false)
                add(
                    dir('migrations') +
                        new Date().toISOString().replace(/\D/g, '') +
                        '_create_' +
                        table.toLowerCase() +
                        '_table.js',
                    'module.exports=' +
                        lib +
                        '.resource.migration(' +
                        json +
                        ')',
                );
            if (o.seeder)
                add(
                    dir('seeders') + name + 'Seeder.seeder.js',
                    'exports.run=db=>' +
                        lib +
                        '.resource.seed(db,' +
                        json +
                        ')',
                );
        }
        if (kind === 'test' || (kind === 'resource' && o.test !== false))
            add(
                'tests/integration/' + name + '.test.js',
                `const test=require('node:test')
const request=require('supertest')
test('validate ${name}',async t=>{
 const app=require('../../src/app.${ext}')({env:'test'})
 t.after(()=>app.locals.auth?.close())
 await request(app).post('/api/${version}/${table}').send({}).expect(${spec.auth || spec.role || spec.permission ? 401 : 422})
})`,
            );
    }
    for (const f of Object.keys(files))
        if (await fs.pathExists(path.join(root, f)))
            throw Error('Already exists: ' + f);
    for (const [f, body] of Object.entries(files))
        await fs.outputFile(path.join(root, f), body, { flag: 'wx' });
    console.log('Created ' + Object.keys(files).join(', '));
}
function register(program) {
    for (const k of kinds) {
        const c = program
            .command('make:' + k + (k === 'resource' ? ' [name]' : ' <name>'))
            .description('Generate ' + k)
            .option('--database <name>')
            .option('--orm <name>')
            .option('--api-version <version>')
            .option(
                '--fields <json>',
                'Field definitions including type, required, unique, default and references',
            )
            .option(
                '--filter-fields <list>',
                'Comma-separated filterable fields',
            )
            .option('--sort-fields <list>', 'Comma-separated sortable fields')
            .option('--table <name>')
            .option('--role <role>')
            .option('--permission <permission>')
            .option('--interactive')
            .option('--non-interactive');
        for (const flag of switches)
            c.option('--' + flag).option('--no-' + flag);
        c.action((n, o) => make(k, n, o));
    }
}
module.exports = { make, register };
