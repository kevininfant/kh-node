const test = require('node:test'),
    assert = require('node:assert/strict'),
    kh = require('..'),
    request = require('supertest');
const { services } = kh;
test('mock Redis TTL and invalidation', async () => {
    const data = new Map();
    const c = services.cache({
        set(k, v, o) {
            assert.equal(o.EX, 30);
            data.set(k, v);
        },
        get: (k) => data.get(k) ?? null,
        del: (k) => data.delete(k),
    });
    await c.set('a', { n: 1 }, 30);
    assert.deepEqual(await c.get('a'), { n: 1 });
    await c.invalidate('a');
    assert.equal(await c.get('a'), null);
});
test('Excel round trip', async () => {
    const rows = [['item', 2]];
    assert.deepEqual(
        await services.excel.read(await services.excel.write(rows)),
        rows,
    );
});
test('PNG verification and size limits', async () => {
    const app = require('express')(),
        { PNG } = require('pngjs');
    app.post('/', services.upload('file', 512), (req, res) =>
        res.json({ name: req.file.filename }),
    );
    app.use(require('../src/core/errorHandler').errorHandler);
    const send = (b) => request(app).post('/').attach('file', b, 'a.png');
    await send(Buffer.alloc(513)).expect(413);
    await send(Buffer.alloc(10)).expect(422);
    await send(PNG.sync.write(new PNG({ width: 2, height: 2 }))).expect(200);
});
test('Socket.IO with mock verifier, health and shutdown', async (t) => {
    const fs = require('fs'),
        rootDir = fs.mkdtempSync('/tmp/kh-http-');
    fs.writeFileSync(rootDir + '/.env.test', '');
    const app = kh.createApp({ rootDir, env: 'test', logger: console });
    app.locals.db = {
        healthCheck: async () => ({ status: 'healthy', databases: [] }),
    };
    const api = request(app);
    await api.get('/health/ready').expect(200);
    const server = await kh.startServer({
        app,
        port: 0,
        handleSignals: false,
        setup: (s) =>
            (app.locals.io = services.sockets(s, {
                verify: (v) => v === 'valid' && { id: 1 },
            })),
    });
    t.after(() => server.shutdown());
    const connect = (token) =>
        require('socket.io-client').io(
            'http://127.0.0.1:' + server.server.address().port,
            { auth: { token }, reconnection: false },
        );
    const bad = connect('invalid');
    await require('events').once(bad, 'connect_error');
    bad.close();
    const client = connect('valid');
    await require('events').once(client, 'connect');
    assert.equal(
        (await client.timeout(1000).emitWithAck('dashboard')).connections,
        1,
    );
    assert.equal(app.locals.io.sockets.adapter.rooms.has('user:2'), false);
    await server.shutdown();
    assert.equal(server.server.listening, false);
    client.close();
});
test('mailer uses constrained transport (mock SMTP)', (t) => {
    const nodemailer = require('nodemailer');
    t.mock.method(nodemailer, 'createTransport', (opts) => {
        assert.ok(
            opts.requireTLS && opts.disableFileAccess && opts.disableUrlAccess,
        );
        return { sendMail: (message) => message, close() {} };
    });
    const mail = services.mail({ MAIL_FROM: 'local@example.org' });
    assert.deepEqual(
        mail.send({ to: 'test@example.org', text: 'Hi', attachments: [{}] }),
        {
            from: 'local@example.org',
            to: 'test@example.org',
            text: 'Hi',
            subject: undefined,
            html: undefined,
        },
    );
    mail.close();
});
