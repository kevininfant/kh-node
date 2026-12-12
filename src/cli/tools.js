const fs = require('node:fs'),
    path = require('node:path');
const { modules } = require('../core/modules');
module.exports = function register(program) {
    for (const [name, description] of Object.entries({
        doctor: 'Check project dependencies and configuration',
        'config:check': 'Validate the selected environment',
        routes: 'List API endpoints',
        docs: 'Show the local Swagger URL',
        'docs:generate': 'Write OpenAPI JSON',
        test: 'Run the Node test suite',
    })) {
        program
            .command(name)
            .description(description)
            .option(
                '--env <name>',
                'Environment',
                name === 'test' ? 'test' : 'development',
            )
            .option('--force', 'Replace generated OpenAPI file')
            .action((o) => {
                const root = process.cwd();
                if (name === 'test') {
                    const result = require('node:child_process').spawnSync(
                        process.execPath,
                        ['--test'],
                        {
                            stdio: 'inherit',
                            env: { ...process.env, NODE_ENV: 'test' },
                        },
                    );
                    process.exitCode = result.status ?? 1;
                    return;
                }
                if (
                    name === 'doctor' &&
                    !fs.existsSync(root + '/kh-node.config.json')
                ) {
                    console.log(
                        'Node',
                        process.version,
                        'KH-NODE',
                        require('../../package.json').version,
                    );
                    if (!fs.existsSync(root + '/package.json'))
                        throw Error('No package.json');
                } else {
                    const project = require(root + '/kh-node.config.json');
                    const config = require('../config')({
                        rootDir: root,
                        env: o.env,
                    });
                    if (name === 'doctor' || name === 'config:check') {
                        require('../config/database')(project);
                        require('../config/cors')(config);
                        if (
                            project.features.includes('jwt') &&
                            Buffer.byteLength(
                                process.env.JWT_ACCESS_SECRET || '',
                            ) < 32
                        )
                            throw Error('Configure JWT_ACCESS_SECRET');
                        if (project.features.includes('encryption'))
                            require('../security').encryption(
                                process.env.ENCRYPTION_KEY,
                            );
                        if (
                            project.features.includes('redis') &&
                            !process.env.REDIS_URL
                        )
                            throw Error('Configure REDIS_URL');
                        console.log('Configuration valid');
                        if (name !== 'doctor') return;
                    } else {
                        const { doc, routes } = modules(root, config.apiPrefix);
                        if (name === 'routes') {
                            console.log(
                                'GET /health /health/live /health/ready',
                                config.apiPrefix,
                                config.apiPrefix + '/welcome',
                            );
                            if (project.features.includes('jwt'))
                                for (const endpoint of [
                                    'register',
                                    'login',
                                    'logout',
                                    ...(project.features.includes('refresh')
                                        ? ['refresh']
                                        : []),
                                ])
                                    console.log(
                                        'POST',
                                        config.apiPrefix + '/auth/' + endpoint,
                                    );
                            for (const [url] of routes) {
                                console.log('GET POST', url);
                                console.log(
                                    'GET PUT PATCH DELETE',
                                    url + '/:id',
                                );
                            }
                        } else if (name === 'docs') {
                            if (config.isProduction || !config.swaggerEnabled)
                                throw Error('Swagger disabled');
                            console.log(
                                'http://127.0.0.1:' + config.port + '/docs',
                            );
                        } else {
                            fs.mkdirSync('src/docs', { recursive: true });
                            fs.writeFileSync(
                                'src/docs/openapi.json',
                                JSON.stringify(doc, null, 2),
                                { flag: o.force ? 'w' : 'wx' },
                            );
                        }
                        return;
                    }
                }
                for (const pkg of Object.keys(
                    require(root + '/package.json').dependencies,
                ))
                    require.resolve(pkg, { paths: [root] });
                console.log('Dependencies resolved');
            });
    }
};
