const { startServer } = require('kh-node');
const buildApp = require('./app');

async function bootstrap() {

    const app = buildApp();

    await startServer({ app });
}

bootstrap().catch(error => {

    console.error('Server startup failed:', error.message);

    process.exitCode = 1;
});
