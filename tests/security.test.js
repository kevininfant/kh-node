const test = require('node:test'),
    assert = require('node:assert/strict'),
    kh = require('..'),
    request = require('supertest'),
    crypto = require('node:crypto'),
    fs = require('node:fs');
const key = () => crypto.randomBytes(32).toString('hex');
test('AES-GCM rejects tampering', () => {
    const e = kh.encryption(key()),
        value = e.encrypt('hello');
    assert.equal(e.decrypt(value), 'hello');
    assert.throws(() => e.decrypt(value.slice(0, 10) + '!!' + value.slice(12)));
});
test('authorization, rotation and logout', async (t) => {
    const rootDir = fs.mkdtempSync('/tmp/kh-auth-');
    fs.writeFileSync(rootDir + '/.env.test', 'JWT_ACCESS_SECRET=' + key());
    fs.writeFileSync(
        rootDir + '/kh-node.config.json',
        JSON.stringify({ features: ['jwt', 'refresh'], logger: 'console' }),
    );
    const r = require('express').Router();
    r.get(
        '/private',
        kh.authorize({ role: 'admin', permission: 'read' }),
        (req, res) => res.sendStatus(200),
    );
    const app = kh.createApp({ rootDir, env: 'test', routes: r });
    t.after(() => app.locals.auth.close());
    const api = request(app),
        base = '/api/v1/auth/',
        url = '/api/v1/private';
    const body = {
        email: 'example@example.org',
        password: key(),
        role: 'admin',
    };
    const reg = await api
        .post(base + 'register')
        .send(body)
        .expect(201);
    assert.ok(!reg.text.includes('hash'));
    await api
        .post(base + 'login')
        .send({ ...body, password: key() })
        .expect(401);
    const { accessToken, refreshToken } = (
        await api
            .post(base + 'login')
            .send(body)
            .expect(200)
    ).body.data;
    await api.get(url).expect(401);
    await api.get(url).auth(accessToken, { type: 'bearer' }).expect(403);
    app.locals.auth.grant(app.locals.auth.verify(accessToken).id, 'admin', [
        'read',
    ]);
    const fresh = (
        await api
            .post(base + 'refresh')
            .send({ refreshToken })
            .expect(200)
    ).body.data;
    await api
        .post(base + 'refresh')
        .send({ refreshToken })
        .expect(401);
    await api.get(url).auth(accessToken, { type: 'bearer' }).expect(401);
    await api.get(url).auth(fresh.accessToken, { type: 'bearer' }).expect(200);
    await api
        .post(base + 'logout')
        .auth(fresh.accessToken, { type: 'bearer' })
        .expect(200);
    await api
        .post(base + 'refresh')
        .send(fresh)
        .expect(401);
});
test('rate limit', async () => {
    const app = require('express')();
    app.use(kh.limiter(1, 10000));
    app.get('/', (req, res) => res.end());
    app.use(require('../src/core/errorHandler').errorHandler);
    await request(app).get('/').expect(200);
    await request(app).get('/').expect(429);
});
test('query allowlists and JSON output encoding', async () => {
    const spec = {
        fields: { title: { type: 'string' }, price: { type: 'integer' } },
        filterFields: ['price'],
        sortFields: ['title'],
    };
    for (const q of [
        { title: 'x' },
        { sort: 'price' },
        { sort: 'unknown' },
        { price: { $gt: 1 } },
        { limit: '101' },
    ])
        assert.throws(() => kh.resource.query(spec, q));
    assert.equal(kh.resource.query(spec, { price: '42' }).where.price, 42);
    const rootDir = fs.mkdtempSync('/tmp/kh-http-');
    fs.writeFileSync(rootDir + '/.env.test', '');
    const routes = require('express').Router(),
        lines = [];
    routes.post('/echo', (req, res) => kh.success(res, req.body));
    const api = request(
        kh.createApp({
            rootDir,
            env: 'test',
            routes,
            logger: { info: (v) => lines.push(v), error: (v) => lines.push(v) },
        }),
    );
    const r = await api
        .post('/api/v1/echo?key=redaction-check')
        .send({ text: '<tag>' })
        .expect(200);
    assert.equal(r.body.data.text, '<tag>');
    assert.ok(!r.text.includes('<tag>'));
    assert.ok(r.headers['x-request-id']);
    assert.ok(!lines.join('').includes('redaction-check'));
    await api.post('/api/v1/echo').type('json').send('{').expect(400);
});
test(
    'JWT socket session closes on logout and global middleware runs',
    { timeout: 8000 },
    async (t) => {
        const rootDir = fs.mkdtempSync('/tmp/kh-socket-');
        fs.writeFileSync(rootDir + '/.env.test', 'JWT_ACCESS_SECRET=' + key());
        fs.writeFileSync(
            rootDir + '/kh-node.config.json',
            JSON.stringify({
                projectName: 'socket',
                features: ['jwt', 'socket'],
                logger: 'console',
                database: 'none',
            }),
        );
        fs.mkdirSync(rootDir + '/src/middlewares', { recursive: true });
        fs.writeFileSync(
            rootDir + '/src/middlewares/check.global.js',
            "module.exports=(req,res,next)=>{res.set('x-test','yes');next()}",
        );
        const routes = require('express').Router();
        routes.get('/check', (req, res) => res.end());
        const app = kh.createApp({ rootDir, env: 'test', routes });
        const instance = await kh.bootstrap({
            app,
            rootDir,
            port: 0,
            handleSignals: false,
        });
        t.after(() => instance.shutdown());
        const api = request(instance.server);
        await api.get('/api/v1/check').expect('x-test', 'yes');
        const { body } = await api
            .post('/api/v1/auth/register')
            .send({ email: 'socket@example.org', password: key() })
            .expect(201);
        const token = body.data.accessToken;
        const client = require('socket.io-client').io(
            'http://127.0.0.1:' + instance.server.address().port,
            { auth: { token }, reconnection: false },
        );
        t.after(() => client.close());
        const { once } = require('node:events');
        await once(client, 'connect');
        const closed = once(client, 'disconnect');
        await api
            .post('/api/v1/auth/logout')
            .auth(token, { type: 'bearer' })
            .expect(200);
        await closed;
        assert.equal(client.connected, false);
    },
);
