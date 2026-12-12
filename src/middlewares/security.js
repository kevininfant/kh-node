const helmet = require('helmet');

function security(config) {
    return helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                objectSrc: ["'none'"],
                frameAncestors: ["'none'"],
            },
        },

        strictTransportSecurity: config.isProduction
            ? {
                  maxAge: 31536000,
                  includeSubDomains: true,
              }
            : false,

        crossOriginResourcePolicy: {
            policy: 'same-origin',
        },

        referrerPolicy: {
            policy: 'no-referrer',
        },
    });
}

module.exports = security;
