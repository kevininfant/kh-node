const assert = require('node:assert/strict'),
    { spawn } = require('node:child_process'),
    { once } = require('node:events');
async function check(command) {
    const port = 30000 + Math.floor(Math.random() * 20000);
    const child = spawn(
        process.execPath,
        [
            'node_modules/.bin/kh-node',
            command,
            '--port',
            String(port),
            '--host',
            '127.0.0.1',
        ],
        { stdio: 'inherit' },
    );
    const ended = once(child, 'exit');
    try {
        const base = 'http://127.0.0.1:' + port;
        for (let i = 0; i < 50; i++) {
            await require('node:timers/promises').setTimeout(100);
            if (child.exitCode !== null) throw Error('Server failed');
            if (
                await fetch(base + '/health/ready')
                    .then((r) => r.ok)
                    .catch(() => false)
            )
                break;
        }
        const r = await fetch(base + '/api/v1/welcome');
        assert.equal(
            (await r.json()).data.environment,
            command === 'serve' ? 'development' : 'production',
        );
        assert.equal(
            (await fetch(base + '/openapi.json')).status,
            command === 'serve' ? 200 : 404,
        );
    } finally {
        child.kill('SIGTERM');
        assert.equal((await ended)[0], 0);
    }
}
check('serve').then(() => check('start:prod'));
