#!/usr/bin/env bash
# Run on server: bash deploy/apply-nginx-113.sh
set -eu

mkdir -p /root/nginx-backup
[[ -f /etc/nginx/sites-available/pode-calendar ]] && \
  mv -f /etc/nginx/sites-available/pode-calendar "/root/nginx-backup/pode-calendar.$(date +%s).bak" || true
rm -f /etc/nginx/sites-enabled/pode-calendar

CONF_D=/etc/nginx/conf.d/pode-calendar-113.conf
cat > "$CONF_D" <<'NGINX'
server {
    listen 127.0.0.1:113 default_server;
    server_name pode.cayoshibot.com _;

    root /var/www/pode-calendar;
    index index.html;

    location = /api/marks {
        proxy_pass http://127.0.0.1:1131/api/marks;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }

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

sed -i 's/\r$//' "$CONF_D"

nginx -t
systemctl restart nginx

echo "1131: $(curl -s http://127.0.0.1:1131/api/marks)"
echo "113:  $(curl -s -H 'Host: pode.cayoshibot.com' http://127.0.0.1:113/api/marks)"
grep -rn 'listen.*113' /etc/nginx/ || true