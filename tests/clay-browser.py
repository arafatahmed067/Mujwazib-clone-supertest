# Clay style browser verification matrix (mirrors tests/smoke.py).
# Run: python tests/clay-browser.py   (needs playwright + chromium)
import functools, http.server, pathlib, threading
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).parents[1]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(root)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_port}/'

with sync_playwright() as p:
    b = p.chromium.launch()
    # 1. Verify clay.css is NOT requested in default Glass style
    c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    g = c.new_page()
    reqs = []
    g.on('request', lambda r: reqs.append(r.url))
    g.goto(url + '#home', wait_until='networkidle')
    assert not any('clay.css' in u for u in reqs), f'clay.css fetched while Glass: {reqs}'

    # 2. Verify full matrix: 3 themes x 2 styles x 2 languages x 6 screens
    for style in ('glass', 'clay'):
        for th in ('emerald', 'ivory', 'olive'):
            for lang in ('en', 'bn'):
                g.goto(url + '#settings', wait_until='networkidle')
                g.click(f'#theme-{th}')
                g.click(f'#style-{style}')
                g.click(f'#lang-{lang}')
                g.wait_for_timeout(120)
                for route in ('home', 'worship', 'dhikr', 'quran', 'knowledge', 'knowledge/dhikr'):
                    g.goto(url + '#' + route, wait_until='networkidle')
                    g.wait_for_timeout(100)
                    assert g.evaluate('document.documentElement.scrollWidth <= innerWidth'), (style, th, lang, route)
                    if style == 'clay':
                        assert g.get_attribute('html', 'data-style') == 'clay'
                    else:
                        assert g.get_attribute('html', 'data-style') is None

    # 3. Verify reduced motion disables animations
    c.emulate_media(reduced_motion='reduce')
    g.goto(url + '#dhikr', wait_until='networkidle')
    running = g.evaluate("document.getAnimations().filter(a => a.playState === 'running').length")
    assert running == 0, f'Expected 0 running animations with reduced motion, got {running}'
    b.close()
print('CLAY_BROWSER_MATRIX_PASS')
