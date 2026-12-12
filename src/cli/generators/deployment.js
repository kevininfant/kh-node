const fs = require('node:fs/promises'),
    path = require('node:path');
module.exports = async function deployment(c, root) {
    const write = (name, text) =>
        fs.writeFile(path.join(root, name), text + '\n', { flag: 'wx' });
    const ts = c.language === 'typescript',
        ext = ts ? 'ts' : 'js';
    const has = (k) => c.features.includes(k);
    if (ts)
        await write(
            'tsconfig.json',
            JSON.stringify(
                {
                    compilerOptions: {
                        target: 'ES2022',
                        module: 'NodeNext',
                        moduleDetection: 'force',
                        noEmit: true,
                        skipLibCheck: true,
                        types: ['node'],
                        erasableSyntaxOnly: true,
                    },
                    include: ['src/**/*.ts'],
                },
                null,
                2,
            ),
        );
    if (has('testing'))
        await write(
            'tests/integration/health.test.js',
            `const test=require('node:test')
test('live',async t=>{
 const app=require('../../src/app.${ext}')({env:'test'})
 t.after(()=>app.locals.auth?.close())
 await require('supertest')(app).get('/health/live').expect(200)
})`,
        );
    if (has('pm2'))
        await write(
            'ecosystem.config.cjs',
            'module.exports=' +
                JSON.stringify(
                    {
                        apps: [
                            {
                                name: c.projectName,
                                script: 'src/server.' + ext,
                                env: {
                                    NODE_ENV: 'production',
                                    HOST: '0.0.0.0',
                                },
                                kill_timeout: 12000,
                            },
                        ],
                    },
                    null,
                    2,
                ),
        );
    if (has('docker')) {
        await write(
            'Dockerfile',
            `FROM node:26-bookworm-slim
WORKDIR /app
COPY package*.json ./
${c.framework === 'file:./kh-node.tgz' ? 'COPY kh-node.tgz ./' : ''}
RUN npm ci --omit=dev && mkdir logs .kh-data && chown node:node logs .kh-data
COPY src ./src
COPY kh-node.config.json ./
ENV NODE_ENV=production HOST=0.0.0.0
USER node
CMD ["node","src/server.${ext}"]`,
        );
        await write(
            '.dockerignore',
            'node_modules\n.env*\n.git\nlogs\n.kh-data\n.npmrc',
        );
        await write(
            'compose.yaml',
            `services:
  api:
    build: .
    ports: ["127.0.0.1:8080:8080"]
    volumes:
      - ./.env.production:/app/.env.production:ro
      - sessions:/app/.kh-data
    init: true
    stop_grace_period: 15s
volumes:
  sessions:`,
        );
    }
    if (has('socket')) {
        await fs.mkdir(root + '/examples', { recursive: true });
        await write(
            'examples/dashboard.js',
            `// Call with the browser Socket.IO client and a signed access token.
export function dashboard(io,token,element){
 const socket=io({auth:{token}})
 socket.on('connect',()=>socket.emit('dashboard',stats=>{element.textContent=String(stats.connections)}))
 return ()=>socket.disconnect()
}`.replace('export function', 'function'),
        );
    }
    await write(
        'README.md',
        '# ' +
            c.projectName +
            '\n\nUse Node 26 and npm install. Configure .env.development, run npx kh-node config:check and npm run dev. Run SQL migrations on an isolated development database before using resources. Keep .env files and .kh-data private. For containers keep the local framework tarball with the build context and run npm install to generate package-lock.json before building. Configure .env.production and persist .kh-data.',
    );
};
