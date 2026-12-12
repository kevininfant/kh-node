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
