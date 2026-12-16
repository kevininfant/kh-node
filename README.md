# KH-NODE

KH-NODE is an Express MVC framework and command-line project generator by Kevin G. It scaffolds JavaScript or TypeScript REST APIs with a consistent structure for routes, controllers, services, models, and validation. Start with a database-free app or add a database, authentication, background jobs, and deployment tooling as your project grows.

[Quick start](#quick-start) · [Product API](#build-a-database-backed-product-api) · [Optional features](#customize-a-project) · [Testing and deployment](#test-and-deploy) · [Roadmap](#roadmap)

## Features and benefits

| Feature | What it gives you | Benefit |
| --- | --- | --- |
| Project generator | Interactive setup and repeatable CLI flags for JavaScript or TypeScript apps | Start a project quickly and reproduce the same setup in CI. |
| MVC and CRUD generation | Models, validators, services, controllers, versioned routes, and optional migrations, seeders, and tests | Generate the repetitive code for an API resource from one field definition. |
| List queries | Pagination, search, sorting, filtering, and field selection on generated resources | Build table and search views without writing each query from scratch. |
| Database adapters | MySQL and PostgreSQL via Sequelize or Knex, plus MongoDB via Mongoose. One app can use multiple connections. | Choose the data store that fits each part of the app and manage SQL schema changes with migration history. |
| Authentication and authorization | JWT sign-in, optional refresh-token rotation, logout, roles, and permissions | Protect endpoints and control which actions signed-in users can perform. |
| HTTP and security utilities | Request IDs, logging, centralized errors, health checks, configurable rate limits, and AES-GCM encryption | Trace requests, monitor availability, limit request volume, and encrypt selected application data. |
| API discovery | Automatic loading of versioned routes, a CLI route list, and optional Swagger UI and OpenAPI output for generated resources | Add endpoints with less routing boilerplate and give API consumers a way to explore them. |
| Redis, BullMQ, and cron | Cache with expiration, background job retries, and Redis-backed scheduling locks | Move slow work out of HTTP requests and coordinate scheduled jobs across workers. |
| Integrations | Authenticated Socket.IO, SMTP mail, Excel workbook helpers, and PNG upload middleware | Add live updates, email, spreadsheet workflows, and image uploads using reusable utilities. |
| Testing and deployment | Node test runner and Supertest setup, optional PM2 and Docker files, and a framework CI workflow | Verify app behavior and start from a consistent deployment configuration. |

## Quick start

### 1. Check your tools

Use **Node.js 26 and npm 11** to match the tested development setup. The package declares support for Node 22 from 22.22.2, Node 24 from 24.15.0, and Node 26 or later.

```sh
node --version
npm --version
```

### 2. Generate a project

With access to the npm package, run this from the directory where you want to create `hello`:

```sh
npm exec --yes --package=@kevinrio/kh-node -- kh-node new hello --interactive
```

Choose JavaScript or TypeScript, select no database for this walkthrough, enable Swagger and automated testing, and choose to install dependencies. Projects created with the packaged CLI depend on the same framework version by default.

From the framework checkout, you can generate the same starter with repeatable options:

```sh
npm ci
node bin/cli.js new hello --non-interactive --features swagger,testing --install
```

Choose one of the two commands. The generator expects a new directory and a lowercase project name. Projects generated from the checkout reference that checkout by default. To install the framework from a local archive, pass `--framework file:/absolute/path/kevinrio-kh-node-1.0.1.tgz`.

### 3. Check configuration

Run these commands inside the generated project. If you skipped dependency installation, run `npm install` there first.

```sh
cd hello
npx kh-node doctor --env development
```

Expect `Configuration valid` and `Dependencies resolved`.

### 4. Start the app

```sh
npm run dev
```

The development server uses port 3000 by default. Keep it running and use another terminal for the remaining commands. To run the development server on a specific address and port, use `npx kh-node serve --host 127.0.0.1 --port 3000` in place of `npm run dev`.

### 5. Verify the app

From a second terminal, in the generated app directory:

```sh
curl --fail --silent --show-error http://127.0.0.1:3000/health/live
curl --fail --silent --show-error http://127.0.0.1:3000/health/ready
curl --fail --silent --show-error http://127.0.0.1:3000/api/v1/welcome
npx kh-node routes
npm test
```

Liveness confirms the HTTP process responds. Readiness includes checks for configured databases. The welcome endpoint returns the application name and environment. With Swagger enabled in development, open [Swagger UI](http://127.0.0.1:3000/docs) or fetch [OpenAPI JSON](http://127.0.0.1:3000/openapi.json). Resource endpoints appear in Swagger once you generate them.

## Build a database-backed Product API

This walkthrough creates a second app using PostgreSQL and Knex. Stop the `hello` server with Ctrl+C before running `catalog` on the same port.

### 6. Create the catalog app

Run these commands from the framework checkout. Run `npm ci` first if you used the npm shortcut for `hello`.

```sh
node bin/cli.js new catalog --non-interactive \
  --database postgresql --orm knex --features swagger,testing --install
cd catalog
```

### 7. Connect the development database

Create a PostgreSQL database named `catalog_development` and give your development user permission to create tables in it. If you already have a development database, use its name instead. Update these settings in `.env.development`:

| Variable | Value for this walkthrough |
| --- | --- |
| `POSTGRES_HOST` | `127.0.0.1` for a local PostgreSQL server |
| `POSTGRES_PORT` | `5432` unless your installation uses a different port |
| `POSTGRES_DATABASE` | `catalog_development` |
| `POSTGRES_USER` | Your PostgreSQL development user |
| `POSTGRES_PASSWORD` | The password for that user |

Check the settings and dependencies:

```sh
npx kh-node doctor --env development
```

The generator creates `.env.development`, `.env.test`, `.env.production`, and a shareable `.env.example`. Shell environment variables take precedence. Use separate databases and credentials for development, test, and production.

### 8. Generate the Product resource

```sh
npx kh-node make:resource Product --database postgresql --api-version v1 --seeder \
  --fields '{"name":{"type":"string","required":true,"unique":true},"price":{"type":"number","required":true}}'
npx kh-node routes
```

Expect the CLI to list `/api/v1/products`. Review the generated files in `src/` before applying the migration.

### 9. Apply the migration and add sample data

```sh
npx kh-node migrate:status --database postgresql --env development
```

Review the pending migration files, then apply them and run the named seeder:

```sh
npx kh-node migrate --database postgresql --env development
npx kh-node migrate:status --database postgresql --env development
npx kh-node db:seed --database postgresql --name ProductSeeder --env development
```

The migration status should show the products migration as executed. The generated seeder uses the unique name field so it can be run again without duplicating the sample row.

### 10. Start the catalog API

```sh
npm run dev
```

Leave the server running in this terminal. In a second terminal, open the generated `catalog` directory for the remaining commands.

### 11. Create and list products

Run these commands from a second terminal. Use `Notebook` once or change the name on subsequent runs because names are unique.

```sh
base=http://127.0.0.1:3000
curl --fail-with-body -X POST "$base/api/v1/products" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Notebook","price":12.5}'
curl --fail-with-body "$base/api/v1/products?page=1&limit=10&search=Note&sort=price&order=desc"
```

The POST returns HTTP 201 with the new product under `data`. Copy its `data.id` for the next step. The list returns `data` and pagination details under `meta`.

Generated list endpoints support field selection with `fields=id,name` and filtering by supported fields, such as `price=12.5`. The page size is capped at 100. Validation errors return HTTP 422 and uniqueness conflicts return HTTP 409.

### 12. Read, replace, and update one product

In the same terminal, replace `PRODUCT_ID` with the ID from the POST response.

```sh
product_id=PRODUCT_ID
product="$base/api/v1/products/$product_id"
curl --fail-with-body "$product"
curl --fail-with-body -X PUT "$product" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Notebook","price":13}'
curl --fail-with-body -X PATCH "$product" \
  -H 'Content-Type: application/json' \
  -d '{"price":14}'
```

PUT sends the full product. PATCH changes just the price.

### 13. Delete the example product

Check that `product_id` identifies the Notebook you created. This cleanup is optional.

```sh
curl --fail-with-body -X DELETE "$product"
curl -i "$product"
```

The GET should return HTTP 404 after deletion.

### 14. Explore and export the API documentation

```sh
npx kh-node docs
npx kh-node docs:generate
```

Open the URL printed by `docs` to try the Product routes in Swagger UI. The export is written to `src/docs/openapi.json`. Use `--force` when you intend to replace an existing export.

## Generated application structure

| Path | Purpose |
| --- | --- |
| `src/app.js`, `src/server.js` | Build the Express app, then start HTTP and configured services. TypeScript projects use `.ts` entry points. |
| `src/routes/v1/` | Wire endpoints to controllers. The loader discovers generated `.router.js` and `.router.ts` files. |
| `src/controllers/`, `src/validations/` | Handle HTTP requests and validate inputs. |
| `src/services/`, `src/models/` | Keep application logic and database mappings outside controllers. |
| `src/database/migrations/`, `src/database/seeders/` | Version SQL schema changes and prepare sample data when a database is selected. |
| `tests/` | Store generated tests when testing is enabled. |
| `kh-node.config.json` | Record language, database, logger, and selected project features. |

## Customize a project

Use the steps below for features your app needs. Commands beginning with `node bin/cli.js new` run from the framework checkout. Commands beginning with `npx kh-node` run from the generated app directory.

### 15. Choose a language, database, and features

Run `node bin/cli.js new --help` to see the available flags. Without explicit options, non-interactive generation uses JavaScript, no database, Winston, and manual dependency installation.

| If you need | Use these project options |
| --- | --- |
| TypeScript | `--language typescript`. Run `npm run build` in the app to type-check it. |
| MySQL | `--database mysql --orm sequelize` or `--orm knex`. Configure `MYSQL_*` in the app's environment file. |
| PostgreSQL | `--database postgresql --orm knex` or `--orm sequelize`. Configure `POSTGRES_*`. |
| MongoDB | `--database mongodb`. Set `MONGODB_URI`. Mongoose resources skip SQL migrations. |
| Multiple connections | For example, `--database postgresql,mongodb --orm knex`. Set both connections and pass `--database` when generating resources, migrating SQL, or seeding. |
| Sample CRUD | `--sample-crud` with a database. The project includes a generated Product resource. |
| Console logging or Git | `--logger console` or `--git`. |

Pass optional features as a comma-separated list. Supported values are `jwt`, `refresh`, `swagger`, `socket`, `redis`, `queue`, `cron`, `mailer`, `excel`, `upload`, `rateLimit`, `encryption`, `pm2`, `docker`, and `testing`.

### 16. Add an API version or generate individual components

From the catalog app, create a version and a Category resource:

```sh
npx kh-node make:version v2
npx kh-node make:resource Category --database postgresql --api-version v2 --table categories
npx kh-node routes
```

Expect `/api/v2/categories` in the route list. Review and apply its migration as in step 9 before calling the endpoint. Restart the server so it discovers the new router.

For individual files, use `make:model`, `make:controller`, `make:service`, `make:validation`, `make:router`, or `make:test`. Run `npx kh-node make:resource --interactive` for a guided setup.

### 17. Create an app with authentication

From the framework checkout, generate a separate app for authentication and real-time features:

```sh
node bin/cli.js new accounts --non-interactive \
  --features jwt,refresh,socket,rateLimit,encryption,testing --rbac --install
cd accounts
npx kh-node doctor --env development
npx kh-node serve --host 127.0.0.1 --port 3002
```

The generator supplies development values for `JWT_ACCESS_SECRET` and `ENCRYPTION_KEY`. Authentication persists accounts and sessions in per-environment SQLite files under `.kh-data/`. Set rate limits with `RATE_LIMIT_WINDOW_MS` and `RATE_LIMIT_MAX`.

### 18. Register, sign in, refresh, and sign out

From a second terminal, send a disposable local account to the registration endpoint. Passwords must have 12–256 characters.

```sh
auth=http://127.0.0.1:3002/api/v1/auth
account='{"email":"demo@example.com","password":"local-demo-password"}'
curl --fail-with-body -X POST "$auth/register" \
  -H 'Content-Type: application/json' -d "$account"
curl --fail-with-body -X POST "$auth/login" \
  -H 'Content-Type: application/json' -d "$account"
```

Registration returns HTTP 201. Sign-in returns HTTP 200 with `data.accessToken` and `data.refreshToken`. Send the access token in the `Authorization: Bearer ACCESS_TOKEN` header on protected requests.

Paste the refresh token from sign-in when prompted:

```bash
read -r -s -p 'Refresh token: ' refresh_token
curl --fail-with-body -X POST "$auth/refresh" \
  -H 'Content-Type: application/json' \
  -d "{\"refreshToken\":\"$refresh_token\"}"
unset refresh_token
```

The endpoint returns a new access token and refresh token. Paste the new access token to revoke that session:

```bash
read -r -s -p 'New access token: ' access_token
curl --fail-with-body -X POST "$auth/logout" \
  -H "Authorization: Bearer $access_token"
unset access_token
```

For a **database-backed app created with JWT enabled**, add `--auth` when generating a protected resource and `--role` or `--permission` when needed. Assign roles and permissions in trusted server code with `app.locals.auth.grant(userId, role, permissions)`. Use `npx kh-node make:middleware Auth` to scaffold middleware you can attach to your own routes.

### 19. Connect Socket.IO or use encryption

1. Keep the `accounts` app running and sign in again if you logged out.
2. Connect a Socket.IO client with `io('http://127.0.0.1:3002', { auth: { token: accessToken } })`. Configure `SOCKET_CORS_ORIGIN` for your browser client's origin. The generated `examples/dashboard.js` shows how to request the user's connection count with the `dashboard` event.
3. For application data encryption, use `app.locals.encryption.encrypt(value)` and `app.locals.encryption.decrypt(value)` in server code. The key is 64 hexadecimal characters and is specific to the environment.

### 20. Configure Redis, jobs, and cron

With a Redis instance available, generate a separate app for background work:

```sh
node bin/cli.js new tasks --non-interactive --features redis,queue,cron --install
cd tasks
npx kh-node make:cron DailyReport
```

1. Set `REDIS_URL` in `.env.development` and optionally adjust `REDIS_TTL`.
2. To consume background jobs, export an async function from `src/queue/worker.js` that processes the BullMQ job passed to it.
3. Edit the schedule and `run` function in `src/cron/DailyReport.js`. Set `CRON_ENABLED=true` and choose `CRON_TIMEZONE`.
4. Run `npx kh-node serve --host 127.0.0.1 --port 3003`. Use `app.locals.cache.get`, `set`, and `invalidate` for cache entries and `app.locals.queue.add(name, data)` to enqueue work.

### 21. Configure mail, Excel, or PNG uploads

Choose the integrations you need with `--features mailer,excel,upload` during project creation. For each selected integration:

| Integration | Setup and use |
| --- | --- |
| SMTP mail | Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `MAIL_FROM`. Run `npx kh-node make:mail WelcomeMail`. In server code, pass the generated template's message options to `app.locals.mail.send`. |
| Excel | Call `app.locals.excel.write(rows)` to create a workbook buffer from a two-dimensional array. Call `app.locals.excel.read(buffer)` to read rows from a trusted workbook. |
| PNG uploads | Attach `app.locals.upload` as middleware on the upload route. Send one PNG as the multipart field `file` and save the re-encoded `req.file.buffer` with its generated `req.file.filename`. Adjust `MAX_FILE_SIZE` in the environment file as needed. |

## Test and deploy

### 22. Test the generated app

From the generated `catalog` directory, configure `.env.test` with a disposable PostgreSQL database and run:

```sh
npx kh-node config:check --env test
npm test
```

If your tests query PostgreSQL, apply the migrations to the test database first. Review pending migrations as in step 9 and use `--env test` for each command. For rollback exercises on a disposable database, `migrate:rollback --env test --force` reverses the latest batch and `migrate:reset --env test --force` reverses all recorded migrations. Both can delete data.

### 23. Verify and package the framework

Run these commands from the framework checkout:

```sh
npm test
npm run docs:build
npm pack --dry-run
```

Run `npm pack` if you need a local framework archive to install or distribute.

### 24. Prepare production settings

In your generated app, set the production port, allowed origins, credentials, and connections in `.env.production`. Keep secrets out of Git and persist `.kh-data/` if authentication is enabled. For database-backed deployments, apply schema changes through your deployment process. The database CLI blocks production migrations and seeding.

```sh
npx kh-node config:check --env production
```

### 25. Start the production server

```sh
npx kh-node start:prod --host 127.0.0.1 --port 8080
```

Check `http://127.0.0.1:8080/health/ready`. Swagger is disabled in production.

For projects created with the **PM2** feature, use `npm run start:prod`, `npm run logs:prod`, and `npm run stop:prod`. For projects created with **Docker**, run `npm install` to create the lockfile, keep any generated `kh-node.tgz` in the build context, and run `docker compose up --build`. Choose one launch method for the same port.

## Roadmap

The project tracks the following work before production sign-off. See the test report for the current verification scope.

| Planned work | Benefit |
| --- | --- |
| Validate Docker and Compose startup, external SMTP delivery, the browser Socket.IO example, and hosted CI | Confirm the generated integrations work in their intended environments. |
| Expand compatibility and database testing across supported Node versions, MySQL writes and recovery, and MongoDB replica-set transactions | Reduce upgrade and database deployment surprises. |
| Plan shared session storage, distributed socket invalidation, and shared rate limiting for multi-host deployments | Keep authentication and request limits consistent across app instances. |
| Complete release review and recheck optional dependency trees | Give deployments a clearer record of dependency and release readiness. |

## Further reading

- [Detailed CLI command guide](https://github.com/kevininfant/kh-node/blob/HEAD/docs/commands.md)
- [Development plan](https://github.com/kevininfant/kh-node/blob/HEAD/DEVELOPMENT_PLAN.md)
- [Verification report](https://github.com/kevininfant/kh-node/blob/HEAD/TEST_REPORT.md)
- [Changelog](https://github.com/kevininfant/kh-node/blob/HEAD/CHANGELOG.md)
