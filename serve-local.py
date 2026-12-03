"""Serve the TitanByte files for local development."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Timer
import json
import sys
from urllib.parse import urlsplit
import webbrowser

HOST = "127.0.0.1"
PORT = 8080
URL = f"http://{HOST}:{PORT}"
SITE = Path(__file__).resolve().parent / "site"
REDIRECTS = json.loads((SITE.parent / "invoice-studio/revenue/public-redirects.json").read_text(encoding="utf8"))


class PreviewHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        if self.headers.get("Host", "").lower() in {"localhost", f"localhost:{PORT}"}:
            self.send_response(302)
            self.send_header("Location", URL + self.path)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None

        request = urlsplit(self.path)
        target = REDIRECTS.get(request.path.rstrip("/") + "/")
        if target:
            self.send_response(301)
            self.send_header("Location", target + ("?" + request.query if request.query else ""))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None

        # Preview requests always read the current file, including after rapid edits.
        if "If-Modified-Since" in self.headers:
            del self.headers["If-Modified-Since"]
        return super().send_head()

    def send_error(self, code, message=None, explain=None):
        if code == 404 and "text/html" in self.headers.get("Accept", ""):
            page = (SITE / "404.html").read_bytes()
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(page)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(page)
            return
        super().send_error(code, message, explain)


def main():
    handler = partial(PreviewHandler, directory=SITE)
    with ThreadingHTTPServer((HOST, PORT), handler) as httpd:
        print("TitanByte preview at " + URL + "/", flush=True)
        if "--open" in sys.argv[1:]:
            Timer(0.15, webbrowser.open, args=(URL + "/?preview=tools-preview-6",)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
