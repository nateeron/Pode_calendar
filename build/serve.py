#!/usr/bin/env python3
"""Serve the calendar as static files. SQLite runs in the browser."""

import mimetypes
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", "8080"))
mimetypes.add_type("application/wasm", ".wasm")

NO_CACHE_SUFFIXES = (".js", ".css", ".wasm", ".html")


class CalendarHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        path = self.path.split("?", 1)[0]
        if path.endswith(NO_CACHE_SUFFIXES):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    handler = partial(CalendarHandler, directory=ROOT)
    server = ThreadingHTTPServer(("0.0.0.0", PORT), handler)
    print(f"ปฏิทินวันหยุด http://0.0.0.0:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()