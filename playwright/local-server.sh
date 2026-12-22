#!/bin/sh
set -eu

db=ledgerline-e2e-local-db
cleanup() {
  docker rm -f "$db" >/dev/null 2>&1 || true
}
cleanup
trap cleanup EXIT
trap 'exit 143' INT TERM

docker run -d --rm --name "$db" \
  -e POSTGRES_DB=ledgerline -e POSTGRES_USER=ledgerline -e POSTGRES_PASSWORD=e2e \
  -p 127.0.0.1:5433:5432 --tmpfs /var/lib/postgresql/data postgres:17-alpine >/dev/null
until docker exec "$db" pg_isready -h 127.0.0.1 -U ledgerline -d ledgerline >/dev/null 2>&1; do
  sleep 0.2
done

cd ../server
PORT=8081 DATABASE_URL=postgres://ledgerline@127.0.0.1:5433/ledgerline DATABASE_PASSWORD=e2e cargo run
