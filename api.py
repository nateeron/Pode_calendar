#!/usr/bin/env python3
"""Shared SQLite for calendar marks. Listens on localhost for Nginx."""

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DB_PATH = os.environ.get("PODE_DB", "/var/lib/pode-calendar/pode-calendar.sqlite")
HOST = "127.0.0.1"
PORT = int(os.environ.get("PORT", "1131"))
ACTIONS = {"check", "exercise"}
LOCK = threading.Lock()


def valid_date(value):
    if not isinstance(value, str) or len(value) != 10:
        return False
    if value[4] != "-" or value[7] != "-":
        return False
    year, month, day = value.split("-")
    if not (year.isdigit() and month.isdigit() and day.isdigit()):
        return False
    month_n = int(month)
    day_n = int(day)
    return 1 <= month_n <= 12 and 1 <= day_n <= 31


def valid_action(value):
    return value in ACTIONS


def connect():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute(
        """CREATE TABLE IF NOT EXISTS day_actions (
            date TEXT NOT NULL,
            action TEXT NOT NULL,
            created_at TEXT NOT NULL,
            PRIMARY KEY (date, action)
        )"""
    )
    return conn


def rows_of(conn):
    found = conn.execute(
        "SELECT date, action, created_at FROM day_actions ORDER BY date, action"
    ).fetchall()
    return [{"date": item[0], "action": item[1], "created_at": item[2]} for item in found]


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def send_json(self, code, body):
        data = json.dumps(body).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length < 0 or length > 1_000_000:
            raise ValueError("body")
        raw = self.rfile.read(length) if length else b"{}"
        body = json.loads(raw.decode("utf-8"))
        if not isinstance(body, dict):
            raise ValueError("body")
        return body

    def do_GET(self):
        if self.path.split("?", 1)[0] != "/api/marks":
            self.send_json(404, {"error": "not found"})
            return
        with LOCK:
            conn = connect()
            try:
                marks = rows_of(conn)
            finally:
                conn.close()
        self.send_json(200, {"marks": marks})

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        try:
            body = self.read_json()
        except (ValueError, json.JSONDecodeError):
            self.send_json(400, {"error": "bad json"})
            return
        if path == "/api/toggle":
            self.toggle(body)
            return
        if path == "/api/clear-month":
            self.clear_month(body)
            return
        if path == "/api/merge":
            self.merge(body)
            return
        if path == "/api/replace":
            self.replace(body)
            return
        self.send_json(404, {"error": "not found"})

    def toggle(self, body):
        date = body.get("date")
        action = body.get("action")
        if not valid_date(date) or not valid_action(action):
            self.send_json(400, {"error": "bad mark"})
            return
        with LOCK:
            conn = connect()
            try:
                found = conn.execute(
                    "SELECT 1 FROM day_actions WHERE date = ? AND action = ?",
                    (date, action),
                ).fetchone()
                if found:
                    conn.execute(
                        "DELETE FROM day_actions WHERE date = ? AND action = ?",
                        (date, action),
                    )
                    on = False
                else:
                    conn.execute(
                        "INSERT INTO day_actions (date, action, created_at) VALUES (?, ?, ?)",
                        (date, action, datetime.now(timezone.utc).isoformat()),
                    )
                    on = True
                conn.commit()
            finally:
                conn.close()
        self.send_json(200, {"on": on})

    def clear_month(self, body):
        prefix = body.get("prefix")
        action = body.get("action")
        if (
            not isinstance(prefix, str)
            or len(prefix) != 7
            or prefix[4] != "-"
            or not prefix[:4].isdigit()
            or not prefix[5:].isdigit()
            or not valid_action(action)
        ):
            self.send_json(400, {"error": "bad clear"})
            return
        with LOCK:
            conn = connect()
            try:
                conn.execute(
                    "DELETE FROM day_actions WHERE action = ? AND substr(date, 1, 7) = ?",
                    (action, prefix),
                )
                conn.commit()
            finally:
                conn.close()
        self.send_json(200, {"ok": True})

    def merge(self, body):
        incoming = body.get("marks")
        if not isinstance(incoming, list):
            self.send_json(400, {"error": "bad marks"})
            return
        with LOCK:
            conn = connect()
            try:
                for row in incoming:
                    if not isinstance(row, dict):
                        continue
                    date = row.get("date")
                    action = row.get("action")
                    created = row.get("created_at")
                    if not valid_date(date) or not valid_action(action):
                        continue
                    if not isinstance(created, str) or not created:
                        created = datetime.now(timezone.utc).isoformat()
                    conn.execute(
                        "INSERT OR IGNORE INTO day_actions (date, action, created_at) VALUES (?, ?, ?)",
                        (date, action, created),
                    )
                conn.commit()
                marks = rows_of(conn)
            finally:
                conn.close()
        self.send_json(200, {"marks": marks})

    def replace(self, body):
        incoming = body.get("marks")
        if not isinstance(incoming, list):
            self.send_json(400, {"error": "bad marks"})
            return
        with LOCK:
            conn = connect()
            try:
                conn.execute("DELETE FROM day_actions")
                for row in incoming:
                    if not isinstance(row, dict):
                        continue
                    date = row.get("date")
                    action = row.get("action")
                    created = row.get("created_at")
                    if not valid_date(date) or not valid_action(action):
                        continue
                    if not isinstance(created, str) or not created:
                        created = datetime.now(timezone.utc).isoformat()
                    conn.execute(
                        "INSERT OR IGNORE INTO day_actions (date, action, created_at) VALUES (?, ?, ?)",
                        (date, action, created),
                    )
                conn.commit()
                marks = rows_of(conn)
            finally:
                conn.close()
        self.send_json(200, {"marks": marks})


def main():
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"pode calendar api http://{HOST}:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
