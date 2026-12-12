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
