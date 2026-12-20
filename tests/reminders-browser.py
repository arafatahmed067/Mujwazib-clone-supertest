"""MUWAZIB 0.21.0 browser verification for Prayer Reminders & .ics export.
NOTE: Requires Playwright (not installed in this build environment -> mark as not run).
"""
import http.server
import socketserver
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run():
    from playwright.sync_api import sync_playwright

    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT), **kwargs)

        def log_message(self, fmt, *args):
            pass

    with socketserver.TCPServer(("127.0.0.1", 0), QuietHandler) as httpd:
        port = httpd.server_address[1]
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()
                page = browser.new_page()
                page.goto(f"http://127.0.0.1:{port}/#settings", wait_until="networkidle")
                assert page.locator("#rem-enable-btn").is_visible()
                assert page.locator("#rem-test-btn").is_visible()
                assert page.locator("#ics-export-btn").is_visible()
                page.click("#rem-test-btn")
                assert page.locator("#rem-status").inner_text().strip() != ""
                browser.close()
        finally:
            httpd.shutdown()


if __name__ == "__main__":
    run()
