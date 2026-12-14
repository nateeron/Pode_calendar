#!/usr/bin/env bash
# Run on server: bash deploy/apply-nginx-113.sh
set -eu

mkdir -p /root/nginx-backup
if [[ -f /etc/nginx/sites-available/pode-calendar ]]; then
  mv -f /etc/nginx/sites-available/pode-calendar /root/nginx-backup/pode-calendar."$(date +%Y%m%d%H%M%S)".bak
fi
rm -f /etc/nginx/sites-enabled/pode-calendar

CONF_D=/etc/nginx/conf.d/pode-calendar-113.conf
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

if ! grep -q 'include /etc/nginx/conf.d/\*.conf' /etc/nginx/nginx.conf; then
  echo "คำเตือน: nginx.conf ไม่ include conf.d — ต้องแก้ nginx.conf" >&2
fi

echo "Config ที่อ้างถึงพอร์ต 113:"
grep -rn 'listen[^;]*113' /etc/nginx/ || true

nginx -t
systemctl reload nginx

echo ""
echo "1131: $(curl -s http://127.0.0.1:1131/api/marks)"
echo "113:  $(curl -s -H 'Host: pode.cayoshibot.com' http://127.0.0.1:113/api/marks)"