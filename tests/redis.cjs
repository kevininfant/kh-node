const fs = require('node:fs'),
    assert = require('node:assert/strict');
const sleep = require('node:timers/promises').setTimeout;
async function run() {
    const root = fs.mkdtempSync('/tmp/kh-queue-');
    for (const d of ['queue', 'cron'])
        fs.mkdirSync(root + '/src/' + d, { recursive: true });
    fs.writeFileSync(
        root + '/src/queue/worker.js',
        "module.exports=async job=>{if(!job.attemptsMade)throw Error('retry');return 42}",
    );
    fs.writeFileSync(
        root + '/src/cron/tick.js',
        "module.exports={schedule:'* * * * * *',run:async l=>l.redis.incr('ticks')}",
    );
    const cleanup = [],
        env = { REDIS_URL: 'redis://127.0.0.1:55327', CRON_ENABLED: 'true' };
    const app = { locals: { config: { env: 'test' }, logger: console } };
    try {
        for (const [instance, features] of [
            [app, ['redis', 'cron', 'queue']],
            [
                { locals: { config: { env: 'test' }, logger: console } },
                ['redis', 'cron'],
            ],
        ]) {
            await require('..').services.initialize(
                instance,
                root,
                { projectName: 'test', features },
                env,
                cleanup,
            );
        }
        const { cache, queue, redis } = app.locals;
        await cache.set('a', 55, 1);
        assert.equal(await cache.get('a'), 55);
        const job = await queue.add('test', {});
        let result;
        for (let i = 0; i < 60; i++) {
            await sleep(100);
            result = await queue.getJob(job.id);
            if (result.returnvalue) break;
        }
        assert.equal(result.returnvalue, 42);
        assert.equal(result.attemptsMade, 2);
        assert.equal(await cache.get('a'), null);
        const locks = await redis.keys('test:test:cron:*');
        assert.ok(locks.length > 0);
        assert.equal(Number(await redis.get('ticks')), locks.length);
        console.log('Redis, cron coordination and retry passed');
    } finally {
        while (cleanup.length) await cleanup.pop()();
    }
}
run().catch((e) => {
    console.error(
        e.name,
        e.code,
        e.message.slice(0, 120),
        e.stack.split('\n')[1],
    );
    process.exitCode = 1;
});
