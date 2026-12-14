"""HTTP entry point. Binds to loopback by default; the container image sets HOST=0.0.0.0
inside the container, and compose publishes the port on the host's 127.0.0.1 only."""

import json
import os
import signal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from app.routes import handle

HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "{{port}}"))


class Handler(BaseHTTPRequestHandler):
    # Shorter than every caller's timeout, so no caller waits on a request nobody serves.
    timeout = 15

    def do_GET(self) -> None:  # noqa: N802 - name required by BaseHTTPRequestHandler
        status, body = handle("GET", urlsplit(self.path).path)
        payload = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("x-content-type-options", "nosniff")
        self.send_header("content-length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    signal.signal(signal.SIGTERM, lambda *_: server.shutdown())
    print(f"{{name}} listening on {HOST}:{PORT}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
