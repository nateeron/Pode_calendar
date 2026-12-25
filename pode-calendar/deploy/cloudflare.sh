#!/usr/bin/env bash
# Point https://pode.cayoshibot.com at the local Nginx port 113.
set -eu

if [[ "$(id -u)" -ne 0 ]]; then
  echo "ใช้คำสั่ง: sudo bash deploy/cloudflare.sh" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
if ! command -v cloudflared >/dev/null 2>&1; then
  curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
  echo "deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main" > /etc/apt/sources.list.d/cloudflared.list
  apt-get update
  apt-get install -y cloudflared
fi

if [[ ! -f /root/.cloudflared/cert.pem ]]; then
  echo "เปิดลิงก์ด้านล่าง แล้วเลือกโดเมน cayoshibot.com"
  cloudflared tunnel login
fi

if ! cloudflared tunnel list | grep -q 'pode-calendar'; then
  cloudflared tunnel create pode-calendar
fi

TUNNEL_ID="$(cloudflared tunnel list | awk '/pode-calendar/ {print $1; exit}')"
if [[ -z "$TUNNEL_ID" ]]; then
  echo "หา tunnel pode-calendar ไม่เจอ" >&2
  exit 1
fi

mkdir -p /etc/cloudflared
install -m 600 "/root/.cloudflared/${TUNNEL_ID}.json" "/etc/cloudflared/${TUNNEL_ID}.json"
cat > /etc/cloudflared/config.yml <<EOF
tunnel: ${TUNNEL_ID}
credentials-file: /etc/cloudflared/${TUNNEL_ID}.json

ingress:
  - hostname: pode.cayoshibot.com
    path: /api/.*
    service: http://127.0.0.1:1131
  - hostname: pode.cayoshibot.com
    service: http://127.0.0.1:113
  - service: http_status:404
EOF

cloudflared tunnel route dns --overwrite-dns pode-calendar pode.cayoshibot.com || true
cloudflared service uninstall || true
cloudflared --config /etc/cloudflared/config.yml service install
systemctl enable cloudflared
systemctl restart cloudflared
systemctl --no-pager --full status cloudflared

echo "เปิดได้ที่ https://pode.cayoshibot.com"
