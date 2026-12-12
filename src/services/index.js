const AppError = require('../core/appError');
const { files } = require('../core/modules');
function cache(client, prefix = 'kh:', ttl = 3600) {
    return {
        async get(k) {
            const raw = await client.get(prefix + k);
            return raw === null ? null : JSON.parse(raw);
        },
        set(k, v, seconds = ttl) {
            if (!Number.isSafeInteger(seconds) || seconds < 1)
                throw Error('Invalid cache TTL');
            return client.set(prefix + k, JSON.stringify(v), { EX: seconds });
        },
        invalidate: (k) => client.del(prefix + k),
    };
}
function upload(field = 'file', size = 5242880) {
    const multer = require('multer');
    if (!Number.isSafeInteger(size) || size <= 0)
        throw Error('Invalid upload limit');
    const receive = multer({
        storage: multer.memoryStorage(),
        limits: { files: 1, fileSize: size, fields: 10, parts: 12 },
    }).single(field);
    return (req, res, next) =>
        receive(req, res, (err) => {
            if (err)
                return next(
                    new AppError(
                        'Upload rejected',
                        err.code === 'LIMIT_FILE_SIZE' ? 413 : 400,
                    ),
                );
            try {
                const f = req.file,
                    b = f.buffer;
                if (
                    f.mimetype !== 'image/png' ||
                    !b
                        .subarray(0, 8)
                        .equals(Buffer.from('89504e470d0a1a0a', 'hex')) ||
                    b.readUInt32BE(16) * b.readUInt32BE(20) > 4000000
                )
                    throw Error();
                const { PNG } = require('pngjs');
                f.buffer = PNG.sync.write(PNG.sync.read(b));
                if (f.buffer.length > size) throw Error();
                f.size = f.buffer.length;
                f.filename = require('node:crypto').randomUUID() + '.png';
            } catch {
                return next(new AppError('Expected a valid PNG', 422));
            }
            next();
        });
}
const excel = {
    async write(rows) {
        const book = new (require('exceljs').Workbook)();
        book.addWorksheet('Data').addRows(rows);
        return book.xlsx.writeBuffer();
    },
    async read(bytes) {
        if (bytes.length > 5242880) throw Error('Workbook too large');
        const book = new (require('exceljs').Workbook)();
        await book.xlsx.load(bytes);
        const rows = [];
        book.worksheets[0].eachRow((row) => rows.push(row.values.slice(1)));
        return rows;
    },
};
function mail(env) {
    const transport = require('nodemailer').createTransport({
        host: env.SMTP_HOST,
        port: Number(env.SMTP_PORT || 587),
        secure: env.SMTP_SECURE === 'true',
        requireTLS: true,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
        disableFileAccess: true,
        disableUrlAccess: true,
    });
    return {
        send: ({ to, subject, text, html }) =>
            transport.sendMail({
                from: env.MAIL_FROM,
                to,
                subject,
                text,
                html,
            }),
        close: () => transport.close(),
    };
}
function sockets(server, auth, origin) {
    const io = new (require('socket.io').Server)(server, {
        cors: { origin },
        maxHttpBufferSize: 65536,
    });
    io.use((s, next) => {
        const user = auth?.verify(s.handshake.auth.token);
        if (!user) return next(Error('Unauthorized'));
        s.data.user = user;
        next();
    });
    io.on('connection', (s) => {
        const room = 'user:' + s.data.user.id;
        s.join(room);
        const { sid, expires } = s.data.user;
        if (sid) s.join('session:' + sid);
        if (expires) {
            const timeout = setTimeout(
                () => s.disconnect(true),
                Math.max(1, expires - Date.now()),
            );
            s.once('disconnect', () => clearTimeout(timeout));
        }
        s.use((packet, next) =>
            auth.verify(s.handshake.auth.token) ? next() : s.disconnect(true),
        );
        s.on('dashboard', (ack) => {
            if (typeof ack === 'function')
                ack({
                    connections: io.sockets.adapter.rooms.get(room)?.size || 0,
                });
        });
    });
    return io;
}
async function initialize(app, root, project, env, cleanup) {
    const has = (k) => project.features?.includes(k),
        locals = app.locals;
    const prefix = project.projectName + ':' + locals.config.env + ':';
    if (has('redis')) {
        if (!env.REDIS_URL) throw Error('Configure REDIS_URL');
        const client = require('redis').createClient({
            url: env.REDIS_URL,
            socket: { reconnectStrategy: false },
        });
        client.on('error', () => locals.logger.error('Redis error'));
        await client.connect();
        cleanup.push(() => client.isOpen && client.close());
        locals.redis = client;
        locals.cache = cache(client, prefix, Number(env.REDIS_TTL || 3600));
    }
    if (has('mailer')) {
        locals.mail = mail(env);
        cleanup.push(() => locals.mail.close());
    }
    if (has('excel')) locals.excel = excel;
    if (has('upload'))
        locals.upload = upload('file', Number(env.MAX_FILE_SIZE || 5242880));
    if (has('queue')) {
        const { Queue, Worker } = require('bullmq');
        const opts = { connection: locals.redis, prefix: prefix + 'jobs' };
        const queue = new Queue('default', {
            ...opts,
            defaultJobOptions: {
                attempts: 3,
                backoff: { type: 'exponential', delay: 1000 },
                removeOnComplete: 100,
                removeOnFail: 500,
            },
        });
        queue.on('error', () => locals.logger.error('Queue error'));
        locals.queue = queue;
        cleanup.push(() => queue.close());
        await queue.waitUntilReady();
        const handler = files(root + '/src/queue', /^worker\.(ts|js)$/)[0];
        if (handler) {
            const worker = new Worker('default', require(handler), opts);
            worker.on('error', () => locals.logger.error('Worker error'));
            worker.on('failed', () => locals.logger.error('Job failed'));
            cleanup.push(() => worker.close());
        }
    }
    if (has('cron') && env.CRON_ENABLED === 'true') {
        if (!locals.redis) throw Error('Cron requires Redis coordination');
        for (const file of files(root + '/src/cron', /\.(js|ts)$/)) {
            const job = require(file);
            const task = require('node-cron').schedule(
                job.schedule,
                async (ctx) => {
                    const lock =
                        prefix +
                        'cron:' +
                        require('node:path').basename(file) +
                        ':' +
                        ctx.date.toISOString();
                    if (
                        await locals.redis.set(lock, '1', {
                            NX: true,
                            EX: 86400,
                        })
                    )
                        await job.run(locals);
                },
                { noOverlap: true, timezone: env.CRON_TIMEZONE || 'UTC' },
            );
            task.on('execution:failed', () =>
                locals.logger.error('Cron failed'),
            );
            cleanup.push(() => task.destroy());
        }
    }
}
module.exports = { initialize, cache, mail, upload, excel, sockets };
