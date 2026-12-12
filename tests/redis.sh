set -eu
R=${REDIS_PREFIX:?Set REDIS_PREFIX to the extracted usr directory}
D=$(mktemp -d)
LD_LIBRARY_PATH=$R/lib/x86_64-linux-gnu "$R/bin/redis-server" --bind 127.0.0.1 --port 55327 --dir "$D" --save "" > "$D/log" &
PID=$!
trap 'kill "$PID" || true; wait "$PID" || true' EXIT
sleep 0.3
kill -0 "$PID"
timeout -k 1 10 node tests/redis.cjs 2>"$D/stderr" || { head -4 "$D/stderr";exit 1; }
