#!/usr/bin/env bash
# Restore a backup made by backup.sh.   ./scripts/restore.sh backups/mega-20261126-020000
# WARNING: replaces the current database and uploaded files.
set -euo pipefail
cd "$(dirname "$0")/.."
BASE=${1:?Usage: restore.sh backups/mega-YYYYmmdd-HHMMSS (without extension)}
[ -f "$BASE.sql.gz" ] || { echo "Not found: $BASE.sql.gz"; exit 1; }
read -r -p "This REPLACES all current data with $BASE. Type YES to continue: " ok
[ "$ok" = "YES" ] || { echo "Cancelled."; exit 1; }
docker compose stop app
gunzip -c "$BASE.sql.gz" | docker compose exec -T db psql -U mega -d mega_payment -v ON_ERROR_STOP=1 >/dev/null
if [ -f "$BASE.uploads.tar.gz" ]; then
  docker compose run --rm --no-deps -T app sh -c 'rm -rf /data/uploads/* && tar -C /data -xzf -' < "$BASE.uploads.tar.gz"
fi
docker compose start app
echo "Restored from $BASE"
