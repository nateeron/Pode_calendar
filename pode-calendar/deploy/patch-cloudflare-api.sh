#!/usr/bin/env bash
# Route /api/* on pode.cayoshibot.com directly to pode-api (port 1131).
set -eu

if [[ "$(id -u)" -ne 0 ]]; then
  echo "ใช้: sudo bash deploy/patch-cloudflare-api.sh" >&2
  exit 1
fi

CONFIG=/etc/cloudflared/config.yml
if [[ ! -f "$CONFIG" ]]; then
  echo "ไม่พบ $CONFIG — รัน deploy/cloudflare.sh ก่อน" >&2
  exit 1
fi

TUNNEL_ID="$(awk '/^tunnel:/{print $2}' "$CONFIG")"
CREDS="$(awk '/credentials-file:/{print $2}' "$CONFIG")"
if [[ -z "$TUNNEL_ID" || -z "$CREDS" ]]; then
  echo "อ่าน tunnel id จาก config ไม่ได้" >&2
  exit 1
fi

cat > "$CONFIG" <<EOF
tunnel: ${TUNNEL_ID}
credentials-file: ${CREDS}

ingress:
  - hostname: pode.cayoshibot.com
    path: /api/.*
    service: http://127.0.0.1:1131
  - hostname: pode.cayoshibot.com
    service: http://127.0.0.1:113
  - service: http_status:404
EOF

sed -i 's/\r$//' "$CONFIG"
systemctl restart cloudflared
sleep 2
systemctl is-active cloudflared

echo "ทดสอบบนเซิร์ฟเวอร์: curl -s http://127.0.0.1:1131/api/marks"
echo "จากภายนอก: https://pode.cayoshibot.com/api/marks"