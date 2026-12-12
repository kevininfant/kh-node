const fs = require('node:fs'),
    path = require('node:path');
function files(dir, pattern) {
    return fs.existsSync(dir)
        ? fs
              .readdirSync(dir, { withFileTypes: true })
              .filter((e) => e.isFile() && pattern.test(e.name))
              .map((e) => path.join(dir, e.name))
              .sort()
        : [];
}
function modules(root, prefix = '/api/v1') {
    const routes = [],
        paths = {},
        seen = new Set();
    const base = path.resolve(root, 'src/routes');
    for (const v of fs.existsSync(base)
        ? fs.readdirSync(base).filter((k) => /^v[1-9]\d*$/.test(k))
        : []) {
        for (const file of files(path.join(base, v), /\.router\.(js|ts)$/)) {
            const router = require(file),
                s = router.spec;
            const url = prefix.replace(/\/v\d+$/, '') + '/' + v + '/' + s.table;
            if (seen.has(url.toLowerCase()))
                throw Error('Duplicate resource route');
            seen.add(url.toLowerCase());
            routes.push([url, router]);
            if (s.swagger === false) continue;
            for (const [suffix, methods] of [
                ['', ['get', 'post']],
                ['/{id}', ['get', 'put', 'patch', 'delete']],
            ]) {
                paths[url + suffix] = {};
                for (const method of methods) {
                    const props = Object.fromEntries(
                        Object.entries(s.fields).map(([k, f]) => [
                            k,
                            { type: f.type },
                        ]),
                    );
                    paths[url + suffix][method] = {
                        summary: method + ' ' + s.name,
                        parameters: suffix
                            ? [
                                  {
                                      name: 'id',
                                      in: 'path',
                                      required: true,
                                      schema: { type: 'string' },
                                  },
                              ]
                            : [],
                        ...(s.auth || s.role || s.permission
                            ? { security: [{ bearer: [] }] }
                            : {}),
                        ...(['post', 'patch', 'put'].includes(method)
                            ? {
                                  requestBody: {
                                      content: {
                                          'application/json': {
                                              schema: {
                                                  type: 'object',
                                                  properties: props,
                                              },
                                          },
                                      },
                                  },
                              }
                            : {}),
                        responses: {
                            [method === 'post' ? 201 : 200]: {
                                description: 'Success',
                            },
                        },
                    };
                }
            }
        }
    }
    return {
        routes,
        doc: {
            openapi: '3.0.3',
            info: { title: 'KH-NODE API', version: '1.0.0' },
            components: {
                securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
            },
            paths,
        },
    };
}
module.exports = { modules, files };
