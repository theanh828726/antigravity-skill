#!/usr/bin/env sh
# Sao lưu Postgres của Mầm, giữ 14 bản mới nhất.
# Cron gợi ý (2:17 sáng mỗi ngày):  17 2 * * * /đường/dẫn/mam-app/deploy/backup.sh >> /var/log/mam-backup.log 2>&1
set -eu
cd "$(dirname "$0")"
DIR="${BACKUP_DIR:-../backups}"
KEEP="${KEEP:-14}"
mkdir -p "$DIR"
FILE="$DIR/mam-$(date +%Y%m%d-%H%M%S).sql.gz"
docker compose exec -T db pg_dump -U mam -d mam --no-owner --clean --if-exists | gzip -9 > "$FILE.tmp"
# chỉ giữ file khi bản dump không rỗng
if [ "$(gzip -dc "$FILE.tmp" | head -c 100 | wc -c)" -lt 100 ]; then
  rm -f "$FILE.tmp"
  echo "$(date '+%F %T') LỖI: bản sao lưu rỗng" >&2
  exit 1
fi
mv "$FILE.tmp" "$FILE"
ls -1t "$DIR"/mam-*.sql.gz | tail -n +"$((KEEP + 1))" | xargs -r rm -f
echo "$(date '+%F %T') Đã sao lưu: $FILE ($(du -h "$FILE" | cut -f1))"
