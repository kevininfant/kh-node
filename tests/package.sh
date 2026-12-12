set -eu
ROOT=$PWD
DIR=$(mktemp -d)
echo "Artifacts $DIR"
npm pack --dry-run --json > "$DIR"/manifest.json
npm pack --pack-destination "$DIR" --silent
mkdir "$DIR/consumer"
cd "$DIR/consumer"
npm init -y >/dev/null
npm install --no-audit --prefer-offline ../kh-node-1.0.0.tgz
npm audit --json >"$DIR"/installed-audit.json || true
CLI=$DIR/consumer/node_modules/.bin/kh-node
"$CLI" --help > help.txt
"$CLI" info
"$CLI" --version
"$CLI" doctor
cd "$DIR"
"$CLI" new storefront --non-interactive --language typescript --features testing,docker,pm2,swagger,jwt,refresh,upload,mailer,excel,encryption --database postgresql --orm sequelize --sample-crud --framework "file:$DIR/kh-node-1.0.0.tgz"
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
"$CLI" new plain --non-interactive --logger console --features testing,swagger --framework "file:$DIR/kh-node-1.0.0.tgz" --install
cd plain
npm test
node "$ROOT/tests/smoke.cjs"
