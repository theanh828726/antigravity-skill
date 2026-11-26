#!/usr/bin/env bash
# Backup database + uploaded documents into ./backups (run from the project folder; schedule with cron).
#   ./scripts/backup.sh            -> backups/mega-YYYYmmdd-HHMMSS.sql.gz + .uploads.tar.gz
#   KEEP_DAYS=30 ./scripts/backup.sh   (default keeps 30 days)
set -euo pipefail
cd "$(dirname "$0")/.."
STAMP=$(date +%Y%m%d-%H%M%S)
KEEP_DAYS=${KEEP_DAYS:-30}
mkdir -p backups
echo "Dumping database..."
docker compose exec -T db pg_dump -U mega -d mega_payment --no-owner --clean --if-exists | gzip -9 > "backups/mega-$STAMP.sql.gz"
echo "Archiving uploads..."
docker compose exec -T app tar -C /data -czf - uploads > "backups/mega-$STAMP.uploads.tar.gz"
find backups -type f -name 'mega-*' -mtime +"$KEEP_DAYS" -delete
echo "OK -> backups/mega-$STAMP.sql.gz ($(du -h "backups/mega-$STAMP.sql.gz" | cut -f1)), uploads ($(du -h "backups/mega-$STAMP.uploads.tar.gz" | cut -f1))"
