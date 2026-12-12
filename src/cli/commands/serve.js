const chalk = require('chalk');
const startServer = require('../../core/server');

async function serve(options = {}) {
    try {
        const port =
            options.port === undefined ? undefined : Number(options.port);

        if (
            port !== undefined &&
            (!Number.isInteger(port) || port < 1 || port > 65535)
        ) {
            throw new Error('Invalid port number');
        }

        const root = process.cwd();
        const project = require('node:fs').existsSync(
            root + '/kh-node.config.json',
        );
        const app = project
            ? require(
                  root +
                      '/src/app.' +
                      (require(root + '/kh-node.config.json').language ===
                      'typescript'
                          ? 'ts'
                          : 'js'),
              )({ env: options.env })
            : undefined;
        await (project ? require('../../core/bootstrap') : startServer)({
            app,
            env: options.env || 'development',
            port,
            host: options.host || '127.0.0.1',
            rootDir: process.cwd(),
        });
    } catch (err) {
        if (err.code === 'EADDRINUSE') {
            console.error(chalk.red('Error: Port is already in use'));

            console.log(chalk.yellow('Try: kh-node serve --port 3002'));
        } else if (err.code === 'EACCES') {
            console.error(chalk.red('Error: Port access denied'));
        } else {
            console.error(
                chalk.red(
                    `Error: ${err.code || 'Unable to start application'}`,
                ),
            );
        }

        process.exitCode = 1;
    }
}

module.exports = serve;
