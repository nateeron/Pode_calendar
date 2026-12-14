#!/usr/bin/env bash
# Quick checks after deploy (run on the Ubuntu server as root).
set -euo pipefail

BASE="${1:-http://127.0.0.1:113}"
echo "ตรวจที่ $BASE"

fail=0

check() {
  if "$@"; then
    echo "  OK  $*"
  else
    echo "  FAIL $*"
    fail=1
  fi
}

check curl -sfI "$BASE/index.html" >/dev/null
check curl -sf "$BASE/holidays-2027.json" | grep -q '"year": 2027'

if curl -sf "$BASE/api/marks" | grep -q '"marks"'; then
  echo "  OK  API /api/marks"
else
  echo "  FAIL API /api/marks (รัน bash deploy/ubuntu.sh ใหม่ และ systemctl status pode-api)"
  fail=1
fi

html="$(curl -sf "$BASE/index.html")"
if echo "$html" | grep -q 'import("./app.js'; then
  echo "  OK  index.html โหลดแอปแบบใหม่"
elif echo "$html" | grep -q 'app.js?v='; then
  echo "  WARN index.html ยังเป็นรูปแบบเก่า — อัปโหลด zip ล่าสุดแล้วรัน ubuntu.sh"
  fail=1
else
  echo "  FAIL index.html ไม่พบ app.js"
  fail=1
fi

app="$(curl -sf "$BASE/app.js" 2>/dev/null || curl -sf "$(echo "$html" | grep -oE 'app\.js\?v=[0-9]+' | head -1 | sed "s|^|$BASE/|")" 2>/dev/null || true)"
if echo "$app" | grep -q 'from "./db.'; then
  echo "  OK  app.js อ้าง db แบบมีเลข build"
elif echo "$app" | grep -q 'function readRows'; then
  echo "  OK  app.js มี readRows ในตัว (กันชนแคช db.js)"
else
  echo "  WARN app.js ยัง import readRows จาก db.js — เสี่ยงค้างถ้าแคช db.js เก่า"
  fail=1
fi

echo "ไฟล์ใน /var/www/pode-calendar:"
ls -la /var/www/pode-calendar/app.js /var/www/pode-calendar/db.js /var/www/pode-calendar/db.*.js 2>/dev/null || ls -la /var/www/pode-calendar/app.js /var/www/pode-calendar/db.js

if [[ "$fail" -ne 0 ]]; then
  echo ""
  echo "แก้ไข: อัปโหลด pode-calendar.zip ไป /root/ แล้ว"
  echo "  bash deploy/unpack.sh && cd /root/pode-src && bash deploy/ubuntu.sh"
  echo "จากนั้น Purge Cache ใน Cloudflare แล้วรีเฟรชมือถือ"
  exit 1
fi

echo ""
echo "พร้อมใช้งาน"