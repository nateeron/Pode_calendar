#!/usr/bin/env bash
# Show why /api/marks might fail on this server.
set -eu

echo "=== curl API โดยตรง (1131) ==="
curl -sv http://127.0.0.1:1131/api/marks 2>&1 | tail -n 15 || true

echo ""
echo "=== curl ผ่าน Nginx ไม่มี Host ==="
curl -sI http://127.0.0.1:113/api/marks | head -n 8 || true

echo ""
echo "=== curl ผ่าน Nginx + Host pode.cayoshibot.com ==="
curl -sI -H 'Host: pode.cayoshibot.com' http://127.0.0.1:113/api/marks | head -n 8 || true
curl -s -H 'Host: pode.cayoshibot.com' http://127.0.0.1:113/api/marks || true
echo ""

echo "=== sites-enabled ==="
ls -la /etc/nginx/sites-enabled/ || true

echo ""
echo "=== server listen 113 (จาก nginx -T) ==="
nginx -T 2>/dev/null | awk '/listen 127.0.0.1:113/,/^[[:space:]]*}/' | head -n 80 || true