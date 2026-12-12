# KH-NODE

CommonJS Express MVC framework and project generator by Kevin G. The package is private. Use Node 26 and npm 11 for the tested development environment. See TEST_REPORT.md in the repository for release limitations.

## Start locally

```sh
npm ci
npm test
node bin/cli.js --help
node bin/cli.js new hello --non-interactive --features testing,swagger --install
cd hello
npx kh-node doctor
npm run dev
```

Open /health/live, /health/ready, /api/v1/welcome and /docs on port 3000. Run commands from the generated directory. Use a separate terminal for CLI work. Run `kh-node serve --host 127.0.0.1 --port 3000` for the development server or `kh-node start:prod` for production. A wildcard bind exposes the server to other hosts.

Run `kh-node new` in a terminal for Inquirer. CI should pass `--non-interactive` and a lowercase project name. Defaults are JavaScript, no database, Winston and no installation. Select `--language typescript`, `--logger console`, `--rbac`, `--sample-crud`, `--install` or `--git` as needed. TypeScript runs directly with Node type stripping and `npm run build` type-checks without emitting JS.

`--features` accepts comma-separated jwt, refresh, swagger, socket, redis, queue, cron, mailer, excel, upload, rateLimit, encryption, pm2, docker and testing. Socket and refresh require JWT. Queue and cron include Redis. SQL adapters resolve drivers from the project. Local projects reference the generating framework directory by default. Use `--framework file:/absolute/path/kh-node-1.0.0.tgz` for portable installations. A Docker selection stages a local tarball when using the framework checkout.

## Configure data access

Choose mysql or postgresql with `--orm sequelize` or `--orm knex`, or mongodb with Mongoose. Example for two connections and a versioned resource follows.

```sh
kh-node new catalog --non-interactive --database postgresql,mongodb --orm knex --features testing,swagger,jwt,refresh --install
cd catalog
# Fill in .env.development and .env.test with separate disposable databases.
npx kh-node config:check --env test
npx kh-node make:resource Product --database postgresql --api-version v1 --seeder --fields '{"name":{"type":"string","required":true,"unique":true},"price":{"type":"number","default":0}}'
npx kh-node migrate --database postgresql --env test
npx kh-node migrate:status --database postgresql --env test
npx kh-node db:seed --database postgresql --name ProductSeeder --env test
npx kh-node test
```

Each environment reads its own .env file. Process variables take precedence. Never reuse production credentials for development or tests. Validate the target before any database command. MySQL loopback tests may explicitly set `MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL=true` with MYSQL_HOST set to 127.0.0.1 on a trusted local machine. Prefer verified TLS or a pinned key outside local tests.

Use `make:migration create_products_table` for custom SQL migrations. Supply the third Sequelize transaction argument in query options on PostgreSQL. Knex receives a transaction object there. MySQL DDL may commit independently of history. After a crash, reconcile schema and kh_migrations before an operator reviews kh_migration_lock. Never clear a lock held by an active process. Rollback reverses the latest batch and reset reverses all recorded migrations. Both require explicit --force and can destroy data. Production CLI mutations are disabled.

`make:seeder ProductSeeder` uses the matching generated model if present, otherwise edit the generated run function before use. Choose a unique field for repeat-safe inserts. Review sample values and foreign keys. Use `db:seed` without a name to run all seeders in filename order. MongoDB indexes are created during development startup. Provision matching unique indexes separately for production.

## MVC and APIs

Generate individual components with `make:model`, `make:controller`, `make:service`, `make:validation`, `make:router`, `make:test` and a common name. Generate the set together with `make:resource Product`. Use `--interactive` for guided configuration. A resource consumes a JSON field map with string, boolean, integer or number types. SQL integer fields can reference another table's id with a references property. Use `--table`, `--api-version v2`, `--role`, `--permission`, `--auth`, `--no-migration`, `--no-test`, `--seeder` and `--no-swagger` to customize output. Never expose sensitive columns through public descriptors.

GET and POST use /api/v1/products. GET, PUT, PATCH and DELETE accept /api/v1/products/:id. Query example follows.

```text
/api/v1/products?page=1&limit=10&search=Pen&sort=price&order=desc&fields=id,name&price=5
```

Generated fields define permitted names. Restrict filtering and sorting further with --filter-fields and --sort-fields followed by comma-separated field names. Search uses the first string field. Lists return data and meta with page, limit, total and totalPages. Limit is capped at 100. PUT replaces optional fields and PATCH updates a subset. Validation errors return 422. Uniqueness conflicts return 409. Unknown routes return 404. JSON output is escaped. Encode untrusted text for the destination context when rendering HTML.

`make:version v2` creates a router entry. Place resource routers under src/routes/v2 with a .router.js or .router.ts suffix. Global middleware uses .global.js or .global.ts in src/middlewares. `make:middleware Auth` generates opt-in authentication middleware. `routes` lists built-in and generated routes. `docs` reports the development Swagger URL and `docs:generate` writes src/docs/openapi.json. Use --force only to replace generated documentation. Production disables Swagger.

## Authentication and operations

POST email and password (12–256 characters) to /api/v1/auth/register or /login under the same prefix. Send the access token as a Bearer credential. With refresh enabled, POST refreshToken to /api/v1/auth/refresh and replace both tokens. POST /api/v1/auth/logout with the access token to revoke the session. Access tokens last 15 minutes. Refresh sessions expire after seven days. Set JWT_ACCESS_SECRET with at least 32 random bytes. Set ENCRYPTION_KEY to 64 random hexadecimal characters. Use trusted server-side `app.locals.auth.grant(id, role, permissions)` to assign access. No public role assignment route is provided.

User hashes and session digests live in per-environment SQLite files in .kh-data. Protect and back up this directory. Multi-host deployments need shared authentication and rate-limit storage. Configure CORS_ORIGIN explicitly and terminate TLS at a trusted endpoint. Request IDs are returned in X-Request-ID. Keep secrets out of URL parameters, logs and Git.

During bootstrap, selected services are available on app.locals. Cache exposes get, set and invalidate. Queue uses BullMQ with three attempts and exponential delay. Export an async worker from src/queue/worker.js or .ts. `make:cron DailyReport` creates a schedule. Set CRON_ENABLED=true and configure Redis for shared execution locks. `make:mail WelcomeMail` creates message options for mail.send. Supply SMTP settings. Excel read and write handle trusted workbooks. Limit decompressed content before processing external spreadsheets. Upload middleware accepts a single PNG named file and decodes and re-encodes it. Store only the sanitized buffer with the generated filename. Socket.IO accepts auth.token, joins the authenticated user's room and supports the dashboard acknowledgement event.

## Verification and deployment

Use `npm run docs:build`, `npm audit`, `npm pack --dry-run` and `npm pack` from the framework checkout. Test the resulting tarball in a clean directory. The Excel feature requires ExcelJS with the patched unzipper override in the generated package. Verify the final application's lockfile independently. Use `node tests/performance.cjs` for a small loopback check.

Review .env.production and generated package-lock.json before deploying. For PM2 run `npm run start:prod` in a project generated with pm2. For containers keep the generated framework archive in the build context and run `docker compose up --build`. Ensure the container user can read the mounted environment file. Provision databases, Redis, SMTP, secrets and persistent storage separately. The CI workflow tests and packages without publishing. Private registry access, package scope, release version and explicit owner approval are required before any publication.
