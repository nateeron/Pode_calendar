#!/usr/bin/env bash
# Install or repair Nginx /api proxy and pode-api (SQLite marks on server).
set -eu

if [[ "$(id -u)" -ne 0 ]]; then
  echo "ใช้คำสั่ง: sudo bash deploy/fix-api.sh" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AVAILABLE="/etc/nginx/sites-available/pode-calendar"
ENABLED="/etc/nginx/sites-enabled/pode-calendar"
CONF_D="/etc/nginx/conf.d/pode-calendar-113.conf"
DATA_DIR="/var/lib/pode-calendar"

export DEBIAN_FRONTEND=noninteractive
apt-get install -y nginx python3

echo "ตรวจ config อื่นที่ฟังพอร์ต 113:"
while IFS= read -r -d '' hit; do
  echo "  $hit"
done < <(grep -rl 'listen[^;]*113' /etc/nginx 2>/dev/null | grep -v "$CONF_D" | tr '\n' '\0' || true)

install -d -o www-data -g www-data -m 755 "$DATA_DIR"
install -m 644 "$ROOT/api.py" "$DATA_DIR/api.py"
chown www-data:www-data "$DATA_DIR/api.py"

install -m 644 "$ROOT/deploy/pode-api.service" /etc/systemd/system/pode-api.service
systemctl daemon-reload
systemctl enable pode-api
systemctl restart pode-api

# ใช้ conf.d เพื่อลดโอกาสชนกับ sites-enabled อื่นบนพอร์ต 113
cat > "$CONF_D" <<'NGINX'
server {
    listen 127.0.0.1:113 default_server;
    server_name pode.cayoshibot.com;

    root /var/www/pode-calendar;
    index index.html;

    location ^~ /api/ {
        proxy_pass http://127.0.0.1:1131;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location = /index.html {
        add_header Cache-Control "no-cache" always;
        try_files $uri =404;
    }

    location = /manifest.json {
        add_header Cache-Control "no-cache" always;
        try_files $uri =404;
    }

    location ~* \.(js|css|wasm)$ {
        add_header Cache-Control "no-cache" always;
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ =404;
    }

    location ~* \.wasm$ {
        default_type application/wasm;
    }
}
NGINX

# ปิด site เก่าที่อาจฟัง 113 ซ้ำ (ไม่แตะ site พอร์ต 80)
if [[ -f "$ENABLED" ]]; then
  rm -f "$ENABLED"
  echo "ถอด sites-enabled/pode-calendar ใช้ conf.d แทน"
fi

nginx -t
systemctl reload nginx

echo "ทดสอบ API โดยตรง (1131):"
if ! curl -sf "http://127.0.0.1:1131/api/marks" | grep -q '"marks"'; then
  echo "pode-api ไม่ตอบ" >&2
  journalctl -u pode-api -n 20 --no-pager || true
  exit 1
fi
echo "  OK"

echo "ทดสอบผ่าน Nginx (113):"
if curl -sf -H 'Host: pode.cayoshibot.com' "http://127.0.0.1:113/api/marks" | grep -q '"marks"'; then
  echo "สำเร็จ: /api/marks ใช้ได้แล้ว"
else
  echo "ยังไม่ผ่าน — รัน: ss -tlnp | grep 113; nginx -T | grep -n 'listen 127.0.0.1:113'" >&2
  bash "$ROOT/deploy/diagnose.sh" 2>/dev/null || true
  exit 1
fi