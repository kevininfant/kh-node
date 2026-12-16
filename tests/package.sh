set -eu
ROOT=$PWD
DIR=$(mktemp -d)
echo "Artifacts $DIR"
npm pack --dry-run --json > "$DIR"/manifest.json
TARBALL="$DIR/$(npm pack --pack-destination "$DIR" --silent)"
mkdir "$DIR/consumer"
cd "$DIR/consumer"
npm init -y >/dev/null
npm install --no-audit --prefer-offline "$TARBALL"
npm audit --json >"$DIR"/installed-audit.json || true
CLI=$DIR/consumer/node_modules/.bin/kh-node
"$CLI" --help > help.txt
"$CLI" info
"$CLI" --version
"$CLI" doctor
cd "$DIR"
"$CLI" new registry-app --non-interactive
node -e '
const assert = require("node:assert/strict");
const framework = require(process.argv[1]);
const app = require(process.argv[2]);
assert.equal(app.dependencies["kh-node"], `npm:${framework.name}@${framework.version}`);
' "$ROOT/package.json" "$DIR/registry-app/package.json"
"$CLI" new storefront --non-interactive --language typescript --features testing,docker,pm2,swagger,jwt,refresh,upload,mailer,excel,encryption --database postgresql --orm sequelize --sample-crud --framework "file:$TARBALL"
cd storefront
npm install --prefer-offline --no-audit
npm audit --json >"$DIR"/storefront-audit.json || true
npm run build
npm test
export POSTGRES_USER=kh_test
node_modules/.bin/kh-node config:check
node_modules/.bin/kh-node doctor
node_modules/.bin/kh-node routes
node_modules/.bin/kh-node docs
node_modules/.bin/kh-node docs:generate
node_modules/.bin/kh-node test
cd ..
"$CLI" new plain --non-interactive --logger console --features testing,swagger --framework "file:$TARBALL" --install
cd plain
npm test
node "$ROOT/tests/smoke.cjs"
