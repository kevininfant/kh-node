# KH-NODE verification · 13 December 2026

## Summary

Node v26.15.0, npm 11.21.3, Linux. The initial npm test run discovered zero tests. The initial CLI failed while importing the missing seeder module. The final automated run passed 19 tests with no skips or failures. Live service and packaging checks ran separately. This is a private release candidate. Production sign-off remains open.

## Commands and evidence

Keys correspond to PROGRESS.md. Tests ran in this checkout or fresh temporary directories. The environment sandbox required external execution for npm network access, subprocess tests and loopback listeners.

| Key | Commands | Results and boundaries |
|---|---|---|
| C | git status, node --version, npm --version, npm ls --depth=0, node --check over bin/src/templates/tests, node -e "require('.')", npm link with temporary prefix, kh-node --help, --version, info, doctor | Passed. No system-wide link. Initial checkout had no commits. No files staged. |
| A | npm test | 19 passed. Includes generated JS/TS CRUD through Supertest with pg-mem, rollback and reset in separate emulators, request validation, query allowlists, encoding, rate limits, AES-GCM, scrypt login, token rotation, authorization, logout, real JWT socket disconnect, PNG decoding, Excel round trip, generators and environment isolation. Mocked SMTP, partial database startup, Inquirer and Redis unit cases. |
| I | kh-node new --interactive, kh-node make:resource --interactive | Real Inquirer prompts passed in an automated pseudo-terminal using pexpect. Also tested without a terminal. |
| D | PG_BIN set to the temporary PostgreSQL bin directory, bash tests/postgres.sh with KH_SMOKE_PROJECT set to a disposable packed project | PostgreSQL 19 on loopback, isolated data directory and generated credentials. Knex and Sequelize passed CRUD, health, migration locking, repeated migration, rollback, reset and failure injection. Forced history insertion failure rolled back DDL. Packed TypeScript CLI passed migrate, migrate:status, db:seed, named ProductSeeder, migrate:rollback --force and migrate:reset --force with --env test. Temporary cluster stopped. |
| Y | MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL=true node test-generator/tests/db-connection.js | Real MySQL test connection and read-only checks succeeded at 127.0.0.1 port 3306 using the supplied test environment. The original failure was PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED. No password reset or persistent database mutations. MySQL write and recovery scenarios remain unverified. |
| M | KH_TEMP_MONGO set to temporary mongodb-memory-server-core, node tests/live.cjs | Real disposable mongod 8.3.16 with Mongoose passed connection, health, repeated seed, insert, patch, search, delete and close. Replica-set transactions untested. |
| R | REDIS_PREFIX set to locally extracted usr directory, bash tests/redis.sh | Redis 7.0.15 on loopback passed cache expiration, two schedulers sharing a lock and BullMQ retry. Resources closed. The initial optional driver failure was fixed by passing the connected node-redis client. |
| B | node tests/performance.cjs | 200 local liveness calls at concurrency 10 in 206 ms in one run. No production load or percentile claims. |
| P | bash tests/package.sh | npm pack --dry-run and npm pack, fresh standalone install, JS and TS project installs, TypeScript no-emit build, two TS and one JS generated tests, CLI test, routes, docs, docs:generate, config:check, doctor, serve and start:prod. Project welcome and readiness responded. OpenAPI returned 200 in development and 404 in production. Both servers closed on SIGTERM. |
| H | pm2-runtime start ecosystem.test.config.cjs | Temporary PM2_HOME and generated config with loopback host override. Production welcome check passed. Compose YAML parsed. No Docker or Podman runtime available. |
| V | npm audit --json in the checkout, standalone tarball consumer and generated TS project | See dependency table. No forced audit fix. |
| W | npm run docs:build | VitePress static build passed. No hosting or external publication. |

## Dependencies

| Scope | Moderate | High | Critical |
|---|---:|---:|---:|
| Original checkout | 9 | 2 | 0 |
| Final checkout including development dependencies | 7 | 0 | 0 |
| Fresh tarball consumer without optional features | 0 | 0 | 0 |
| Generated PostgreSQL, Sequelize, ExcelJS and PM2 project | 8 | 0 | 0 |

Remaining findings involve ExcelJS archive utilities, glob and Sequelize's uuid dependency. Findings include dependent packages. A clean base install does not certify optional dependency trees. VitePress uses a patched Vite override. ExcelJS uses unzipper 0.12.5 and generated pg-hstore uses patched Underscore. Re-audit the release lockfile and each deployment.

## Artifact

The verified kh-node-1.0.0.tgz contains 60 entries. SHA-256 is a2cc43dd8c93ef3c9caf35098cf4e4a18a40071435ab885760c08e22b7e2297b. Only example environment files are included. The tarball is ignored by Git and present at the workspace root. No registry publication occurred.

## Review and release gates

- The existing test project contains two users migrations. The later file is empty. Both were preserved. Reconcile history before applying changes to that database.
- A migration crash can leave the lock row. Verify the active worker, schema and history before recovery. MySQL implicit commits require manual reconciliation. Standalone custom migrations and unmatched seeders require developer-supplied logic.
- SQLite authentication is local to one host. Plan shared session storage, shared rate limiting and distributed socket invalidation before multi-host use. Add operational backups, credential rotation and workload-specific rate limits.
- The dashboard browser example, external SMTP delivery, Docker builds and Compose startup, and hosted CI have no live verification. Test the intended target platforms, supported Node versions and failover behavior before release. Only Node 26 was exercised here.
- Review trust boundaries for uploaded spreadsheets. Current Excel helpers target trusted workbooks. Production MongoDB indexes must be provisioned separately. Auto-generated OpenAPI describes resource endpoints only.
- Resolve or explicitly accept remaining dependency risks. Confirm the private registry, scope, version and access policy with Kevin G. Keep private enabled and require explicit owner authorization before publishing. The CI workflow never publishes.
