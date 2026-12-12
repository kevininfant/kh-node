const fs = require('fs-extra');
const path = require('node:path');
const chalk = require('chalk');

async function generateApplication(config, projectPath) {
    const ts = config.language === 'typescript';
    const files = {
        // Application configuration
        'src/app.js': `
const path = require('node:path');
const { createApp } = require('kh-node');
const routes = require('./routes');

function buildApp(options = {}) {

    return createApp({
        ...options,
        rootDir: path.resolve(__dirname, '..'),
        routes
    });
}

module.exports = buildApp;
`,

        // HTTP server
        'src/server.js': `
const path = require('node:path');
const { bootstrap } = require('kh-node');
const buildApp = require('./app');

async function main() {
    const app = buildApp();

    await bootstrap({
        app,host:process.env.HOST,
        rootDir: path.resolve(__dirname, '..')
    });
}

main().catch(() => {
    console.error('Application startup failed');
    process.exitCode = 1;
});
`,

        // Main router
        'src/routes/index.js': `
const express = require('express');
const v1Routes = require('./v1');

const router = express.Router();

router.use('/', v1Routes);

module.exports = router;
`,

        // API version 1 router
        'src/routes/v1/index.js': `
const express = require('express');
const welcomeController = require(
    '../../controllers/welcome.controller'
);

const router = express.Router();

router.get('/welcome', welcomeController.index);

module.exports = router;
`,

        // Sample controller
        'src/controllers/welcome.controller.js': `
const { success } = require('kh-node');

function index(req, res) {

    return success(
        res,
        {
            application: req.app.locals.config.appName,
            environment: req.app.locals.config.env
        },
        'Welcome to KH-NODE Framework'
    );
}

module.exports = { index };
`,
    };

    // Generate application files
    for (const [fileName, content] of Object.entries(files)) {
        const filePath = path.join(
            projectPath,
            ts ? fileName.replace(/js$/, 'ts') : fileName,
        );

        await fs.ensureDir(path.dirname(filePath));

        await fs.writeFile(
            filePath,
            (ts
                ? content
                      .replaceAll("'./routes'", "'./routes/index.ts'")
                      .replaceAll("'./v1'", "'./v1/index.ts'")
                      .replaceAll("'./app'", "'./app.ts'")
                      .replace("welcome.controller'", "welcome.controller.ts'")
                      .replace(
                          'index(req, res)',
                          "index(req: import('express').Request, res: import('express').Response)",
                      )
                : content
            ).trimStart(),
            { flag: 'wx' },
        );

        console.log(chalk.green('✔ Created ' + fileName));
    }

    return projectPath;
}

module.exports = generateApplication;
