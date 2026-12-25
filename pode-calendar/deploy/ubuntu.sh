#!/usr/bin/env bash
# Install the calendar on Ubuntu with Nginx.
set -eu

if [[ "$(id -u)" -ne 0 ]]; then
  echo "ใช้คำสั่ง: sudo bash deploy/ubuntu.sh" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="/var/www/pode-calendar"
if [[ "$ROOT" == "$DEST" ]]; then
  echo "อย่ารันสคริปต์จากใน $DEST" >&2
  echo "แตก pode-calendar.zip ไว้ที่ /root/pode-src แล้วรันจากที่นั่น" >&2
  exit 1
fi
AVAILABLE="/etc/nginx/sites-available/pode-calendar"
ENABLED="/etc/nginx/sites-enabled/pode-calendar"

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y nginx python3

rm -rf "$DEST"
mkdir -p "$DEST"
tar -C "$ROOT" \
  --exclude=deploy \
  --exclude=api.py \
  --exclude=build \
  --exclude=.git \
  --exclude=README.md \
  --exclude=build.bat \
  --exclude=pode-calendar.zip \
  --exclude=iconDumble.png \
  --exclude=2026-12-14_13-19-10.png \
  -cf - . | tar -C "$DEST" -xf -
chmod -R a+rX "$DEST"

DATA_DIR="/var/lib/pode-calendar"
DB_FILE="$DATA_DIR/pode-calendar.sqlite"
install -d -o www-data -g www-data -m 755 "$DATA_DIR"
if systemctl is-active --quiet pode-api; then
  systemctl stop pode-api
fi
install -m 644 "$ROOT/api.py" "$DATA_DIR/api.py"
chown www-data:www-data "$DATA_DIR" "$DATA_DIR/api.py"
if [[ -f "$DB_FILE" ]]; then
  chown www-data:www-data "$DB_FILE"
fi
if [[ -f "$DB_FILE-wal" ]]; then
  chown www-data:www-data "$DB_FILE-wal"
fi
if [[ -f "$DB_FILE-shm" ]]; then
  chown www-data:www-data "$DB_FILE-shm"
fi
install -m 644 "$ROOT/deploy/pode-api.service" /etc/systemd/system/pode-api.service
systemctl daemon-reload
systemctl enable pode-api
systemctl restart pode-api
python3 - "$DB_FILE" <<'PY'
import os, sqlite3, sys
path = sys.argv[1]
if not os.path.exists(path):
    print("ยังไม่มีไฟล์ข้อมูล จะสร้างเมื่อมีการบันทึกครั้งแรก")
else:
    conn = sqlite3.connect(path)
    try:
        count = conn.execute("SELECT COUNT(*) FROM day_actions").fetchone()[0]
    except sqlite3.Error:
        count = 0
    print(f"ข้อมูลเดิมยังอยู่ {count} รายการ")
PY

CONF_D="/etc/nginx/conf.d/pode-calendar-113.conf"
install -m 644 "$ROOT/deploy/nginx.conf" "$CONF_D"
rm -f "$ENABLED" /etc/nginx/sites-enabled/default

nginx -t
systemctl enable nginx
systemctl reload nginx

echo "Nginx พร้อมที่ http://127.0.0.1:113"
if curl -sf -H 'Host: pode.cayoshibot.com' "http://127.0.0.1:113/api/marks" | grep -q '"marks"'; then
  echo "API SQLite พร้อมที่ /api/marks"
else
  echo "คำเตือน: /api/marks ยังไม่ตอบ — รัน bash deploy/fix-api.sh" >&2
  systemctl status pode-api --no-pager || true
fi
echo "ต่อไปรัน: sudo bash deploy/cloudflare.sh"
echo "เปิดที่ https://pode.cayoshibot.com"
