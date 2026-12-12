const { performance } = require('node:perf_hooks');
const kh = require('..'),
    fs = require('node:fs');
async function benchmark() {
    const rootDir = fs.mkdtempSync('/tmp/kh-perf-');
    fs.writeFileSync(rootDir + '/.env.test', '');
    const server = await kh.startServer({
        port: 0,
        rootDir,
        env: 'test',
        handleSignals: false,
        logger: { info() {}, error() {} },
    });
    try {
        const start = performance.now();
        await Promise.all(
            Array.from({ length: 10 }, async () => {
                for (let i = 0; i < 20; i++) {
                    const response = await fetch(
                        'http://127.0.0.1:' +
                            server.server.address().port +
                            '/health/live',
                    );
                    if (!(await response.json()).success)
                        throw Error('Liveness failed');
                }
            }),
        );
        console.log(
            '200 loopback requests, concurrency 10, ms:',
            Math.round(performance.now() - start),
        );
    } finally {
        await server.shutdown();
    }
}
benchmark();
