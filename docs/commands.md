# KH-NODE command guide

Follow steps 1–8 for one working Product API. Commands use Ubuntu Bash, Node 26, JavaScript, MySQL and Sequelize. Run each block only after the previous step succeeds. The commands use your local framework checkout and need no global installation.

## 1. Check the framework

```bash
cd /home/kevin/kh-node
node --version
npm --version
npm ls --depth=0
node bin/cli.js --version
node bin/cli.js info
node bin/cli.js --help
```

If dependencies are missing, run `npm install` here. Run `npm test` here to test the framework itself.

## 2. Choose one project

### A. Create a fresh app

```bash
cd /home/kevin
node /home/kevin/kh-node/bin/cli.js new shop-api \
  --non-interactive --language javascript \
  --database mysql --orm sequelize \
  --features testing,swagger,jwt,refresh,rateLimit \
  --install
cd /home/kevin/shop-api
```

For the guided setup, use the following **instead**. Choose MySQL, Sequelize, Swagger, automated testing and dependency installation. Decline sample Product CRUD if you plan to run step 4.

```bash
cd /home/kevin
node /home/kevin/kh-node/bin/cli.js new --interactive
```

Enter the generated directory. If you selected sample CRUD, skip step 4. The sample has its own fields, so adapt the request bodies in step 7.

### B. Use the existing app

```bash
cd /home/kevin/kh-node/test-generator
ls src/database/migrations
```

This app enables Redis, so its server needs a reachable Redis instance as well as MySQL. It already contains two users migrations. The later one has empty methods. Check the history before making changes. Leave both files in place until you reconcile them. Use a fresh app for an isolated tutorial.

### Check the local executable

From either project directory, run the following. If the local executable is missing, run `npm install` in that project first.

```bash
pwd
ls kh-node.config.json
./node_modules/.bin/kh-node --version
npx kh-node make:resource --help
```

## 3. Configure the database

```bash
nano .env.development
```

Set MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_USER and MYSQL_PASSWORD for an **existing development database**. For shop-api the generated database name is shop_api_development. Supply credentials privately in the file. The CLI creates tables inside a database you have already provisioned. Keep the generated JWT secret private. Shell environment values take precedence over file settings.

```bash
npx kh-node config:check --env development
npx kh-node doctor --env development
```

These check settings and dependencies. The first live SQL check below is migration status. For test-only credentials use the test workflow below consistently.

## 4. Generate the Product API and folders

Run once from the app directory. The generator creates missing directories and refuses to overwrite existing files.

```bash
npx kh-node make:resource Product --non-interactive \
  --database mysql --orm sequelize --api-version v1 --table products \
  --fields '{"name":{"type":"string","required":true,"unique":true},"price":{"type":"number","required":true},"stock":{"type":"integer","default":0}}' \
  --filter-fields name,price,stock --sort-fields name,price,stock \
  --pagination --sorting --filtering --migration --seeder --test --swagger
```

For guided creation, run `npx kh-node make:resource --interactive` instead. Supported field types are string, integer, number and boolean. Add `--auth` to require JWT, and optionally `--role admin` or `--permission products.write`. The tutorial uses public endpoints on localhost.

```bash
find src tests -type f | sort
npx kh-node routes
```

| Generated file | Purpose |
|---|---|
| src/models/Product.model.js | Fields and database mapping |
| src/validations/Product.validation.js | Input validation |
| src/services/Product.service.js | Data access |
| src/controllers/Product.controller.js | HTTP request handling |
| src/routes/v1/Product.router.js | Six REST endpoints |
| src/database/migrations/*_create_products_table.js | Create and reverse the table |
| src/database/seeders/ProductSeeder.seeder.js | Repeatable sample row |
| tests/integration/Product.test.js | Request validation test |

The loader discovers the router automatically. Restart any running server after generation. No manual edit to routes/index.js is needed.

## 5. Review migrations, then seed

```bash
npx kh-node migrate:status --env development
```

Check the database and every pending filename. Status can initialize the history table. Migration execution applies **all pending migrations** on that connection. Stop if any are unexpected.

```bash
npx kh-node migrate --env development
npx kh-node migrate:status --env development
npx kh-node db:seed --name ProductSeeder --env development
```

Expect the products migration to show as Executed. The generated seeder uses the unique name to avoid inserting the sample twice. To run every reviewed seeder instead, use `npx kh-node db:seed --env development`.

## 6. Start the server

```bash
npx kh-node serve --host 127.0.0.1 --port 3000
```

Leave this terminal running. Use Ctrl+C to stop. For automatic restarts, use `npm run dev` instead. Binding to 0.0.0.0 exposes the server on other network interfaces.

## 7. Try all six routes from a second terminal

```bash
base=http://127.0.0.1:3000
products="$base/api/v1/products"
curl -sS "$base/health/ready"
curl -sS "$base/api/v1/welcome"
curl -sS "$products"
curl -sS -X POST "$products" -H 'Content-Type: application/json' \
  -d '{"name":"Notebook","price":120,"stock":10}'
```

Copy the new record's data.id from the POST response. The seeded row may already have ID 1. Use the new ID for the next commands.

```bash
read -rp 'New Notebook ID: ' id
curl -sS "$products/${id:?Enter the new ID}"
curl -sS -X PUT "$products/${id:?}" -H 'Content-Type: application/json' \
  -d '{"name":"Notebook","price":135,"stock":12}'
curl -sS -X PATCH "$products/${id:?}" -H 'Content-Type: application/json' \
  -d '{"stock":8}'
curl -sS "$products?page=1&limit=10&search=Note&sort=price&order=desc&stock=8&fields=id,name,price"
```

Optional cleanup deletes the selected record. Verify the ID belongs to your new Notebook first.

```bash
curl -sS -X DELETE "$products/${id:?}"
```

## 8. View docs and run project tests

From the generated app directory in the second terminal, run the following.

```bash
npx kh-node routes
npx kh-node docs
npx kh-node docs:generate
npx kh-node test
```

Visit [Swagger UI](http://127.0.0.1:3000/docs) and [OpenAPI JSON](http://127.0.0.1:3000/openapi.json) while the development server runs. The docs command prints a URL. The generate command writes src/docs/openapi.json. Only use `--force` if you intend to replace that file. Swagger is disabled in production.

## Other workflows

### Generate each MVC file separately

Use another resource name to avoid conflicts with Product. These commands generate the code for Category. Run them together so the imports resolve.

```bash
npx kh-node make:model Category --table categories --fields '{"name":{"type":"string","required":true,"unique":true}}'
npx kh-node make:validation Category
npx kh-node make:service Category
npx kh-node make:controller Category
npx kh-node make:router Category
npx kh-node make:test Category
npx kh-node make:migration create_categories_table
npx kh-node make:seeder CategorySeeder
```

**Edit the new migration before running migrate.** Standalone migrations start with empty up and down functions. For this example, replace the contents of the newly created create_categories_table migration with the following fixed schema snapshot.

```js
module.exports = require('kh-node').resource.migration({
  orm: 'sequelize',
  table: 'categories',
  fields: { name: { type: 'string', required: true, unique: true } }
})
```

The default naming rule adds an s. The explicit table flag above keeps the model and seeder consistent with the migration. A seeder without a matching model needs a custom run function.

```bash
npx kh-node migrate:status
npx kh-node migrate
npx kh-node db:seed --name CategorySeeder
npx kh-node routes
```

### Middleware, API versions, mail and cron

```bash
npx kh-node make:middleware Auth
npx kh-node make:version v2
npx kh-node make:resource Invoice --api-version v2 --seeder --test
npx kh-node make:mail WelcomeMail
npx kh-node make:cron DailyReport
```

Invoice needs its own migration and seed run. Use --auth when generating a protected resource. Auth middleware is opt-in. Global middleware files use the .global.js suffix. Mail templates require a configured mailer to send. Cron requires the cron feature, Redis and CRON_ENABLED=true. File generation alone does not activate these services.

### Separate MySQL test environment

Run this from the existing test-generator project if you intend to use its .env.test. Confirm it targets kh_node_test on 127.0.0.1 port 3306 with user kh_node_user. Keep the password in that file. This test-only public-key option is for the trusted local MySQL instance that required it.

```bash
cd /home/kevin/kh-node/test-generator
export MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL=true
npx kh-node config:check --env test
npx kh-node migrate:status --env test
```

Only on a disposable test database, after reviewing all pending migrations and generating Product in this same project, continue with the following.

```bash
npx kh-node migrate --env test
npx kh-node db:seed --env test --name ProductSeeder
NODE_ENV=test node src/server.js
```

Use the port in .env.test. The serve command always selects development. After stopping the test server, run `unset MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL`.

### Rollback or reset

**Destructive.** Use only on a disposable database after checking its history. Choose one operation. Rollback reverses the latest batch. Reset reverses all recorded migrations. Either may drop tables and their data.

```bash
npx kh-node migrate:rollback --env test --force
```

```bash
npx kh-node migrate:reset --env test --force
```

### TypeScript, PostgreSQL, Knex and MongoDB

Run from the parent folder to create a different project. Configure both databases before starting the app. Specify the connection on every database-specific command. MongoDB uses Mongoose and skips SQL migrations.

```bash
cd /home/kevin
node /home/kevin/kh-node/bin/cli.js new inventory-api --non-interactive \
  --language typescript --database postgresql,mongodb --orm knex \
  --features testing,swagger --install
cd inventory-api
npx kh-node make:resource Item --database postgresql --seeder
npx kh-node make:resource Event --database mongodb --seeder
npm run build
npx kh-node migrate:status --database postgresql
npx kh-node migrate --database postgresql
npx kh-node db:seed --database postgresql --name ItemSeeder
npx kh-node db:seed --database mongodb --name EventSeeder
npx kh-node serve
```

### Production and framework packaging

Configure .env.production, secrets, allowed origins and backing services first. Run from the app directory. Production migrations and seeding are disabled by the CLI.

```bash
npx kh-node config:check --env production
npx kh-node start:prod --host 127.0.0.1 --port 8080
```

Projects generated with pm2 additionally support `npm run start:prod`, `npm run logs:prod` and `npm run stop:prod`. Docker projects support `docker compose up --build` after installing dependencies and configuring the environment.

From the framework root, use the following to test, build documentation and preview the package contents.

```bash
cd /home/kevin/kh-node
npm test
npm run docs:build
npm pack --dry-run
```
