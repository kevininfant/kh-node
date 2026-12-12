const crypto = require('node:crypto'),
    jwt = require('jsonwebtoken'),
    fs = require('node:fs');
const { success } = require('../core/response'),
    AppError = require('../core/appError');
const digest = (v) => crypto.createHash('sha256').update(v).digest('hex');
const derive = require('node:util').promisify(crypto.scrypt);
const denied = () => new AppError('Authentication required', 401);
function authorize({ role, permission } = {}) {
    return (req, res, next) => {
        const token = /^Bearer (\S+)$/.exec(
            req.headers.authorization || '',
        )?.[1];
        const user = req.app.locals.auth?.verify(token);
        if (!user) throw denied();
        if (
            (role && user.role !== role) ||
            (permission && !user.permissions.includes(permission))
        )
            throw new AppError('Forbidden', 403);
        req.user = user;
        next();
    };
}
function auth(app, root, features, env = process.env) {
    const secret = env.JWT_ACCESS_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32)
        throw Error('Configure JWT_ACCESS_SECRET');
    const dir = root + '/.kh-data';
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const db = new (require('node:sqlite').DatabaseSync)(
        dir + '/' + app.locals.config.env + '.sqlite',
    );
    db.exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,salt TEXT,hash TEXT,role TEXT DEFAULT 'user',permissions TEXT DEFAULT '[]');
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,uid TEXT,refresh TEXT UNIQUE,expires INTEGER)`);
    const sql = (s) => db.prepare(s);
    const refresh = features.includes('refresh');
    const lifetime = refresh ? 604800000 : 900000;
    const revoke = (sid) =>
        app.locals.io?.in('session:' + sid).disconnectSockets(true);
    sql('DELETE FROM sessions WHERE expires<=?').run(Date.now());
    function issue(uid, previous) {
        const sid = crypto.randomUUID(),
            value = crypto.randomBytes(48).toString('base64url'),
            hash = digest(value);
        const accessToken = jwt.sign({ sub: uid, sid }, secret, {
            algorithm: 'HS256',
            issuer: 'kh-node',
            audience: 'api',
            expiresIn: '15m',
        });
        if (previous) {
            if (
                !sql(
                    'UPDATE sessions SET id=?,refresh=? WHERE refresh=? AND expires>?',
                ).run(sid, hash, previous.hash, Date.now()).changes
            )
                throw denied();
            revoke(previous.sid);
        } else
            sql('INSERT INTO sessions VALUES(?,?,?,?)').run(
                sid,
                uid,
                hash,
                Date.now() + lifetime,
            );
        return { accessToken, ...(refresh ? { refreshToken: value } : {}) };
    }
    function verify(token) {
        let claims;
        try {
            claims = jwt.verify(token, secret, {
                algorithms: ['HS256'],
                issuer: 'kh-node',
                audience: 'api',
            });
        } catch {
            return null;
        }
        const row = sql(
            'SELECT users.id,email,role,permissions,expires FROM users JOIN sessions ON users.id=uid WHERE sessions.id=? AND uid=? AND expires>?',
        ).get(claims.sid, claims.sub, Date.now());
        return (
            row && {
                ...row,
                sid: claims.sid,
                expires: Math.min(row.expires, claims.exp * 1000),
                permissions: JSON.parse(row.permissions),
            }
        );
    }
    const router = require('express').Router();
    router.use(limiter(20, 60000));
    for (const mode of ['register', 'login'])
        router.post('/' + mode, async (req, res) => {
            const { email, password } = req.body || {};
            if (
                typeof email !== 'string' ||
                email.length > 254 ||
                !/^\S+@\S+\.\S+$/.test(email) ||
                typeof password !== 'string' ||
                password.length < 12 ||
                password.length > 256
            )
                throw new AppError('Validation failed', 422);
            const key = email.toLowerCase();
            const row = sql('SELECT * FROM users WHERE email=?').get(key);
            const salt = row?.salt || crypto.randomBytes(16).toString('hex');
            const hash = await derive(password, salt, 64);
            if (mode === 'register') {
                const uid = crypto.randomUUID();
                if (
                    !sql(
                        'INSERT OR IGNORE INTO users(id,email,salt,hash) VALUES(?,?,?,?)',
                    ).run(uid, key, salt, hash.toString('hex')).changes
                )
                    throw new AppError('Account unavailable', 409);
                return success(res, issue(uid), 'Registered', 201);
            }
            if (
                !row ||
                !crypto.timingSafeEqual(hash, Buffer.from(row.hash, 'hex'))
            )
                throw denied();
            success(res, issue(row.id));
        });
    if (refresh)
        router.post('/refresh', (req, res) => {
            const value = req.body?.refreshToken;
            if (typeof value !== 'string' || value.length !== 64)
                throw denied();
            const hash = digest(value),
                row = sql('SELECT uid,id FROM sessions WHERE refresh=?').get(
                    hash,
                );
            if (!row) throw denied();
            success(res, issue(row.uid, { hash, sid: row.id }));
        });
    router.post('/logout', authorize(), (req, res) => {
        sql('DELETE FROM sessions WHERE id=?').run(req.user.sid);
        revoke(req.user.sid);
        success(res);
    });
    app.use(app.locals.config.apiPrefix + '/auth', router);
    return {
        verify,
        close: () => db.close(),
        grant(id, role, permissions = []) {
            if (
                typeof role !== 'string' ||
                !Array.isArray(permissions) ||
                !permissions.every((p) => typeof p === 'string')
            )
                throw Error('Invalid permissions');
            sql('UPDATE users SET role=?,permissions=? WHERE id=?').run(
                role,
                JSON.stringify(permissions),
                id,
            );
        },
    };
}
function limiter(limit, windowMs) {
    if (
        ![limit, windowMs].every(
            (n) => Number.isSafeInteger(n) && n > 0 && n <= 2147483647,
        )
    )
        throw Error('Invalid rate limit');
    return require('express-rate-limit').rateLimit({
        limit,
        windowMs,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req, res, next) =>
            next(new AppError('Too many requests', 429)),
    });
}
function encryption(hex) {
    if (!/^[a-f0-9]{64}$/i.test(hex)) throw Error('Invalid encryption key');
    const key = Buffer.from(hex, 'hex');
    return {
        encrypt(value) {
            const iv = crypto.randomBytes(12),
                cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
            const data = Buffer.concat([
                cipher.update(value, 'utf8'),
                cipher.final(),
            ]);
            return Buffer.concat([iv, cipher.getAuthTag(), data]).toString(
                'base64url',
            );
        },
        decrypt(value) {
            const b = Buffer.from(value, 'base64url');
            if (b.length < 28) throw Error('Invalid ciphertext');
            const d = crypto.createDecipheriv(
                'aes-256-gcm',
                key,
                b.subarray(0, 12),
            );
            d.setAuthTag(b.subarray(12, 28));
            return Buffer.concat([
                d.update(b.subarray(28)),
                d.final(),
            ]).toString('utf8');
        },
    };
}
module.exports = { authorize, auth, limiter, encryption };
