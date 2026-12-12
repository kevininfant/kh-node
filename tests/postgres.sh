set -eu
B=${PG_BIN:?Set PG_BIN to the disposable PostgreSQL bin directory}
D=$(mktemp -d)
export KH_TEMP_DB="$D"
openssl rand -hex 32 > "$D/password"
"$B/initdb" -A scram-sha-256 --pwfile="$D/password" -U kh_test -D "$D/data" --locale=C -E UTF8 > "$D/initlog"
"$B/pg_ctl" -D "$D/data" -l "$D/log" -o "-k $D -h 127.0.0.1 -p 55939" -w start
trap '"$B/pg_ctl" -D "$D/data" -w stop' EXIT
node tests/live.cjs
if [ -n "${KH_SMOKE_PROJECT:-}" ]; then
  cd "$KH_SMOKE_PROJECT"
  export POSTGRES_USER=kh_test POSTGRES_PORT=55939 POSTGRES_DATABASE=postgres POSTGRES_HOST=127.0.0.1
  POSTGRES_PASSWORD=$(cat "$D/password")
  export POSTGRES_PASSWORD
  CLI=node_modules/.bin/kh-node
  "$CLI" migrate --env test
  "$CLI" migrate:status --env test
  "$CLI" db:seed --env test
  "$CLI" db:seed --name ProductSeeder --env test
  "$CLI" migrate:rollback --env test --force
  "$CLI" migrate --env test
  "$CLI" migrate:reset --env test --force
fi
