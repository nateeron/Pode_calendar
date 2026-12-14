#!/usr/bin/env bash
# Replace /root/pode-src with the contents of pode-calendar.zip (no leftover old files).
set -euo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  echo "ใช้คำสั่ง: sudo bash deploy/unpack.sh" >&2
  exit 1
fi

ZIP="${1:-/root/pode-calendar.zip}"
DEST="${2:-/root/pode-src}"

if [[ ! -f "$ZIP" ]]; then
  echo "ไม่พบไฟล์ $ZIP" >&2
  echo "อัปโหลด pode-calendar.zip ไปที่ /root/ ก่อน" >&2
  exit 1
fi

if ! command -v unzip >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update
  apt-get install -y unzip
fi

rm -rf "$DEST"
mkdir -p "$DEST"
unzip -o -q "$ZIP" -d "$DEST"

echo "แตกซิปแล้วที่ $DEST"
echo "ขั้นต่อไป: cd $DEST && bash deploy/ubuntu.sh"