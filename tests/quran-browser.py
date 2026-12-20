# python tests/quran-browser.py from the project root. CDN is simulated; direct fetch is refused to exercise the fallback.
import json,io,wave,threading,functools,http.server as h
from playwright.sync_api import sync_playwright
H=functools.partial(h.SimpleHTTPRequestHandler,directory='.');H.log_message=None
class Q(h.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=h.ThreadingHTTPServer(('127.0.0.1',8765),functools.partial(Q,directory='.'));threading.Thread(target=srv.serve_forever,daemon=True).start()
b=io.BytesIO();w=wave.open(b,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(bytes(16000*60));w.close()
M=[{"type":"directory","name":"r","contents":[{"type":"directory","name":"128","contents":[{"type":"directory","name":"ar.adilkalbani","contents":[{"type":"file","name":f"{n}.mp3"} for n in range(1,115)]},{"type":"directory","name":"ar.alafasy","contents":[{"type":"file","name":f"{n}.mp3"} for n in range(1,115)]}]}]}]
def cdn(r):
    j=r.request.url.endswith('.json')
    r.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','content-type':'application/json' if j else 'audio/wav'},body=json.dumps(M) if j else b.getvalue())
with sync_playwright() as p:
    br=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']);c=br.new_context(viewport={'width':360,'height':780});c.route('https://cdn.islamic.network/**',lambda r:r.abort() if r.request.resource_type=='fetch' else cdn(r));c.route('**/cdn/**',cdn)
    g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
    g.goto('http://127.0.0.1:8765/#quran');g.wait_for_selector('#qr-toggle:enabled')
    g.click('#qr-toggle');g.wait_for_timeout(1500);print('time',g.inner_text('#qr-time'))
    g.screenshot(path='/tmp/a.png');g.click('#qr-pick');g.screenshot(path='/tmp/b.png');g.click('[data-close]')
    g.click('#qr-pick');g.fill('.pk input','kalbani');print('filtered',g.locator('.pk-item').count());g.click('.pk-item');g.wait_for_timeout(800);print('switched',g.evaluate('document.querySelector("audio").src').split('/')[-2])
    g.click('#qr-pick');g.fill('.pk input','ar.alafasy');g.click('.pk-item');g.evaluate('document.querySelector("audio").currentTime=30');g.wait_for_timeout(500);print('stream seek (mock has no Range support)',g.inner_text('#qr-time'))
    g.fill('#qr-search','  yaseen ');print('search',g.locator('.qr-item').count());g.fill('#qr-search','الفاتحة');print('arabic',g.locator('.qr-item').count());g.click('#qr-clear');print('cleared',g.locator('.qr-item').count())
    g.click('#qr-dlbtn');g.wait_for_selector('#qr-rm')
    g.goto('http://127.0.0.1:8765/#home');g.wait_for_timeout(500);print('mini',g.is_visible('#qr-mini'))
    g.evaluate('navigator.serviceWorker.ready');g.reload();g.goto('http://127.0.0.1:8765/#quran');g.wait_for_selector('#qr-rm')
    c.set_offline(True);g.reload();g.wait_for_selector('#qr-toggle:enabled');g.click('#qr-toggle');g.wait_for_timeout(1500)
    g.evaluate('document.querySelector("audio").currentTime=30');g.wait_for_timeout(500);print('offline seek',g.inner_text('#qr-time'))
    g.click('#qr-pick');print('offline reciters',g.locator('.pk-item').count());g.click('[data-close]');print('banner',g.is_visible('#net'))
    for r in ['salah','settings','home']: g.click(f'nav a[href="#{r}"] >> visible=true');g.wait_for_timeout(200);print(r,g.locator('main h1').count())
    g.click('nav a[href="#quran"]')
    print('offline',g.inner_text('#qr-time'),g.evaluate('document.querySelector("audio").src.slice(0,5)'))
    print([x for x in g.evaluate('[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>e.tagName+"."+e.className+" "+Math.round(e.getBoundingClientRect().right))')][:8])
    print('overflow',g.evaluate('document.documentElement.scrollWidth>innerWidth'),errs)
