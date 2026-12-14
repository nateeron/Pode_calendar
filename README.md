# ปฏิทินวันหยุด

เว็บแอปหน้าเดียวสำหรับมือถือ แสดงวันหยุดประเทศไทย **พ.ศ. 2570 (ค.ศ. 2027)** แตะวันเพื่อเครื่องหมายถูก กดค้างเพื่อเลือกออกกำลังกาย

**เว็บจริง:** `https://pode.cayoshibot.com` (ไม่ต้องใส่พอร์ต)

**ทดสอบบน PC:** รัน `run.bat` แล้วเปิด `http://localhost:8080` (ไม่มี API บนเครื่อง — เครื่องหมายเก็บในเบราว์เซอร์ชั่วคราว)

---

## โครงสร้างบนเซิร์ฟเวอร์

| ส่วน | ที่อยู่ / พอร์ต | หน้าที่ |
| --- | --- | --- |
| ไฟล์เว็บ (HTML, JS, CSS) | `/var/www/pode-calendar` | ปฏิทินที่ผู้ใช้เห็น |
| Nginx | `127.0.0.1:113` | เสิร์ฟไฟล์เว็บ |
| API `pode-api` (Python) | `127.0.0.1:1131` | อ่าน/เขียนเครื่องหมาย |
| SQLite | `/var/lib/pode-calendar/pode-calendar.sqlite` | ข้อมูลเครื่องหมายถูก + ออกกำลังกาย (ร่วมกันทุกเครื่อง) |
| สคริปต์ติดตั้ง | `/root/pode-src` | อย่ารัน `ubuntu.sh` ใน `/var/www/pode-calendar` |
| Cloudflare Tunnel | `/etc/cloudflared/config.yml` | รับ `https://pode.cayoshibot.com` จากอินเทอร์เน็ต |

```
อินเทอร์เน็ต → Cloudflare Tunnel
                 ├─ path /api/*  → http://127.0.0.1:1131  (SQLite API)
                 └─ นอกนั้น      → http://127.0.0.1:113   (Nginx เว็บ)
```

มุมซ้ายล่างของหน้าเว็บแสดง **เลข build** (เวลาที่รัน `build.bat` บน Windows) ใช้ตรวจว่าโหลดชุดใหม่หรือยัง

---

## บน Windows

| ไฟล์ | ทำอะไร |
| --- | --- |
| `build.bat` | สร้างโฟลเดอร์ `build/` และ `pode-calendar.zip` สำหรับอัปโหลดไป Ubuntu |
| `run.bat` | build แล้วเปิดเซิร์ฟเวอร์ทดสอบจากโฟลเดอร์ `build/` ที่พอร์ต 8080 |

หลังแก้โค้ด ต้องรัน `build.bat` ใหม่ทุกครั้งก่อนอัปโหลด zip

---

## ติดตั้งครั้งแรก (Ubuntu)

### ขั้นที่ 1 — สร้าง zip และอัปโหลด

1. รัน `build.bat` ในโฟลเดอร์ `Pode_calendar`
2. อัปโหลด `pode-calendar.zip` ไปที่ **`/root/pode-calendar.zip`** (ไม่ใช่โฟลเดอร์เว็บ)

### ขั้นที่ 2 — แตกซิปและติดตั้ง

```bash
apt-get install -y unzip
rm -rf /root/pode-src
mkdir -p /root/pode-src
unzip -o /root/pode-calendar.zip -d /root/pode-src
cd /root/pode-src
sed -i 's/\r$//' deploy/*.sh
bash deploy/ubuntu.sh
```

`ubuntu.sh` จะติดตั้ง Nginx, คัดลอกเว็บไป `/var/www/pode-calendar`, ติดตั้ง `pode-api`, วาง config Nginx ที่ `conf.d`

ตรวจเบื้องต้น:

```bash
curl -sI http://127.0.0.1:113
curl -s http://127.0.0.1:1131/api/marks
```

บรรทัดที่สองต้องได้ JSON เช่น `{"marks":[]}`

### ขั้นที่ 3 — Cloudflare Tunnel (ครั้งเดียว)

```bash
cd /root/pode-src
bash deploy/cloudflare.sh
```

ล็อกอิน Cloudflare เลือกโดเมน `cayoshibot.com` สร้าง tunnel `pode-calendar`

**DNS** (เมนู DNS ของ `cayoshibot.com`) — ลบ A/AAAA ของ `pode` ถ้ามี ให้เหลือ:

| Type | Name | Target | Proxy |
| --- | --- | --- | --- |
| CNAME | pode | `….cfargotunnel.com` (จาก tunnel) | เปิด (ส้ม) |

`cloudflare.sh` ชุดใหม่ตั้ง ingress ให้ **`/api/*` ไปพอร์ต 1131** โดยตรง และหน้าเว็บไปพอร์ต 113

ถ้าติดตั้ง tunnel ก่อนหน้านี้แล้ว API ยังไม่ทำงาน รัน:

```bash
cd /root/pode-src
sed -i 's/\r$//' deploy/*.sh
bash deploy/patch-cloudflare-api.sh
systemctl restart cloudflared
```

### ขั้นที่ 4 — ตรวจว่าพร้อมใช้

```bash
cd /root/pode-src
bash deploy/verify.sh
```

จากเครื่องใดก็ได้:

```bash
curl -s https://pode.cayoshibot.com/api/marks
```

ต้องได้ JSON ไม่ใช่ HTML `<h1>404 Not Found</h1>`

---

## อัปเดตเว็บ (ทุกครั้งที่แก้โค้ด)

1. **Windows:** รัน `build.bat` → ได้ `pode-calendar.zip` ชุดใหม่  
2. อัปโหลดทับ `/root/pode-calendar.zip`  
3. **Ubuntu:**

```bash
cd /root/pode-src
# หรือถ้ายังไม่มีโฟลเดอร์:
# rm -rf /root/pode-src && mkdir -p /root/pode-src && unzip -o /root/pode-calendar.zip -d /root/pode-src && cd /root/pode-src

sed -i 's/\r$//' deploy/*.sh
bash deploy/unpack.sh
bash deploy/ubuntu.sh
bash deploy/verify.sh
```

`unpack.sh` **ลบ `/root/pode-src` แล้วแตกซิปใหม่** — อย่าใช้แค่ `unzip -d` อย่างเดียว เพราะไฟล์เก่า (เช่น `db.<เลข build เก่า>.js`) จะค้าง

**ไม่ลบข้อมูลเครื่องหมาย:** อัปเดตเปลี่ยนเฉพาะไฟล์ใน `/var/www/pode-calendar` ไฟล์ `/var/lib/pode-calendar/pode-calendar.sqlite` คงอยู่

**ไม่ต้อง** รัน `cloudflare.sh` ซ้ำ ยกเว้น tunnel / โดเมนเสีย

หลังอัปเดต เปิดเว็บแล้วรีเฟรช ถ้ายังเห็นของเก่า: Cloudflare → **Caching → Purge Everything**

ตรวจไอคอนใหม่ (ขนาดราว 676 KB):

```bash
stat -c '%s' /var/www/pode-calendar/assets/dumbbell.png
```

---

## ข้อมูล SQLite และการซิงก์

- บนเว็บจริง แอป **GET/POST `/api/*`** → อ่าน/เขียน SQLite บนเซิร์ฟเวอร์  
- ทุกเครื่องที่เปิด `https://pode.cayoshibot.com` เห็นชุดเดียวกัน  
- แอปดึงอัปเดตอัตโนมัติประมาณทุก 12 วินาที และเมื่อกลับมาเปิดแท็บ  
- ตาราง `day_actions`: `date`, `action`, `created_at` — `check` = ถูก, `exercise` = ออกกำลังกาย  

ดูข้อมูลบนเซิร์ฟเวอร์:

```bash
sqlite3 /var/lib/pode-calendar/pode-calendar.sqlite "SELECT * FROM day_actions;"
```

---

## สคริปต์ใน `deploy/` (หลังแตก zip)

| สคริปต์ | เมื่อไหร่ใช้ |
| --- | --- |
| `unpack.sh` | แตก `/root/pode-calendar.zip` ทับ `/root/pode-src` แบบล้างของเก่า |
| `ubuntu.sh` | ติดตั้ง/อัปเดตเว็บ + Nginx + `pode-api` |
| `cloudflare.sh` | ตั้ง Tunnel ครั้งแรก (หรือติดตั้งใหม่) |
| `patch-cloudflare-api.sh` | แก้ tunnel ให้ `/api/*` → 1131 (ใช้เมื่อ API ไม่ขึ้น) |
| `fix-api.sh` | ซ่อม `pode-api` + Nginx proxy |
| `apply-nginx-113.sh` | วาง config Nginx พอร์ต 113 ใน `conf.d` |
| `verify.sh` | ตรวจเว็บ + API หลัง deploy |
| `diagnose.sh` | ไล่ปัญหา Nginx / API |

สคริปต์ `.sh` ที่ build จาก Windows อาจมี CRLF — รัน `sed -i 's/\r$//' deploy/*.sh` ก่อน `bash deploy/…` เสมอ

---

## แก้ปัญหา (Troubleshooting)

### แถบ «ไม่ได้เชื่อมต่อ SQLite บนเซิร์ฟเวอร์»

แอปเรียก `/api/marks` ไม่ได้

```bash
# 1) API ตัวจริง
curl -s http://127.0.0.1:1131/api/marks

# 2) จากอินเทอร์เน็ต (ผ่าน tunnel)
curl -s https://pode.cayoshibot.com/api/marks
```

| ผล | แก้ |
| --- | --- |
| ข้อ 1 ไม่ได้ JSON | `systemctl status pode-api` → `bash deploy/fix-api.sh` |
| ข้อ 1 ได้ แต่ข้อ 2 เป็น HTML 404 | `bash deploy/patch-cloudflare-api.sh` แล้ว `systemctl restart cloudflared` |
| ทั้งคู่ได้ JSON แต่เว็บยังเตือน | Purge Cloudflare + รีเฟรช ดูเลข build มุมซ้ายล่าง |

### ค้าง «กำลังเปิดปฏิทิน…»

- อัปโหลด zip ใหม่ + `unpack.sh` + `ubuntu.sh`  
- Purge แคช Cloudflare  
- อย่าเปิด `/build/` คู่กับ `serve.py` จากโฟลเดอร์ราก  

### `unzip: cannot find /root/pode-calendar.zip`

อัปโหลด zip ไป **`/root/pode-calendar.zip`** ไม่ใช่ `/var/www/…`

### `bash deploy/fix-api.sh: set: pipefail` / invalid option

รัน `sed -i 's/\r$//' deploy/*.sh` แล้วลองใหม่

### ทดสอบ `curl` ผิด path

ต้องเป็น `/api/marks` **ไม่มี** ตัวอื่นติดท้าย (เช่น `marks~` จะ 404 เสมอ)

### บริการที่ควร active

```bash
systemctl status nginx cloudflared pode-api
```

---

## สรุป path สำคัญ

| Path | ความหมาย |
| --- | --- |
| `/root/pode-calendar.zip` | zip ที่อัปโหลดจาก Windows |
| `/root/pode-src` | โฟลเดอร์หลังแตกซิป (รัน `deploy/*.sh` ที่นี่) |
| `/var/www/pode-calendar` | ไฟล์เว็บที่ผู้ใช้โหลด |
| `/var/lib/pode-calendar/pode-calendar.sqlite` | ฐานข้อมูลเครื่องหมาย |
| `/etc/nginx/conf.d/pode-calendar-113.conf` | Nginx พอร์ต 113 |
| `/etc/cloudflared/config.yml` | Tunnel + routing `/api` |

---

## ทดสอบบน PC (ไม่ใช้เซิร์ฟเวอร์)

```bash
run.bat
```

หรือ `python serve.py` ในโฟลเดอร์ `build` หลัง `build.bat` — พอร์ต **8080** ไม่มี `/api` จึงเป็นโหมดเบราว์เซอร์เท่านั้น