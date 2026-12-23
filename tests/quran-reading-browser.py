# python tests/quran-reading-browser.py from the project root. jsDelivr is mocked with SYNTHETIC shape-correct data (not Quran text): this tests layout and behaviour only, not content.
import json,re,subprocess,threading,functools,http.server as h
from playwright.sync_api import sync_playwright
ROOT='.'
counts=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import{SURAHS}from'./js/quran/surahs.js';console.log(JSON.stringify(SURAHS.map(s=>s.ayahs)))"],cwd=ROOT))
class Q(h.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=h.ThreadingHTTPServer(('127.0.0.1',8766),functools.partial(Q,directory=ROOT));threading.Thread(target=srv.serve_forever,daemon=True).start()
def chap(route):
    n=int(re.search(r'/bn/(\d+)\.json',route.request.url).group(1));c=counts[n-1]
    v=[{"id":i,"text":"ٱلرَّحۡمَٰنُ ٱلرَّحِيمِ "*(1 if i%3 else 5),"translation":f"বাংলা নমুনা অনুবাদ {n}:{i} "+"শব্দ "*(2 if i%2 else 14),"transliteration":"x"} for i in range(1,c+1)]
    route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','content-type':'application/json'},body=json.dumps({"id":n,"name":"x","transliteration":"x","translation":"x","type":"meccan","total_verses":c,"verses":v},ensure_ascii=False))
R={}
def run(p,w,hgt,tag,theme=None):
    br=p.chromium.launch();c=br.new_context(viewport={'width':w,'height':hgt})
    c.route('https://cdn.jsdelivr.net/**',chap);c.route('https://cdn.islamic.network/**',lambda r:r.abort());c.route('https://api.alquran.cloud/**',lambda r:r.abort())
    g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)));g.on('console',lambda m:errs.append('CONSOLE '+m.text) if m.type=='error' and 'Failed to load resource' not in m.text and 'ERR_FAILED' not in m.text else None)
    g.goto('http://127.0.0.1:8766/#quran');g.wait_for_selector('#qr-root')
    g.screenshot(path=f'/tmp/{tag}_1_listen.png')
    g.click('#qr-mode-read');g.wait_for_selector('#rd-search');g.screenshot(path=f'/tmp/{tag}_2_index.png')
    g.fill('#rd-search','fatih');R[tag+' search results']=g.locator('.qr-item').count()
    R[tag+' search kept focus']=g.evaluate("document.activeElement.id")
    g.click('.qr-item');g.wait_for_selector('.rd-ayah');R[tag+' surah1 ayahs']=g.locator('.rd-ayah').count()
    g.screenshot(path=f'/tmp/{tag}_3_surah1.png')
    R[tag+' h-overflow']=g.evaluate("document.documentElement.scrollWidth>innerWidth+1")
    a0=g.evaluate("getComputedStyle(document.querySelector('.rd-ar')).fontSize");g.click('#rd-f-ar-up');g.click('#rd-f-ar-up')
    R[tag+' arabic size']=a0+' -> '+g.evaluate("getComputedStyle(document.querySelector('.rd-ar')).fontSize")
    g.click('#rd-next');g.wait_for_function("document.querySelectorAll('.rd-ayah').length===286");R[tag+' next->surah2 ayahs']=g.locator('.rd-ayah').count()
    g.evaluate("window.scrollTo(0,4000)");g.wait_for_timeout(300)
    R[tag+' sticky bar top']=g.evaluate("Math.round(document.querySelector('.rd-bar').getBoundingClientRect().top)")
    g.screenshot(path=f'/tmp/{tag}_4_scrolled.png')
    R[tag+' bar title']=g.inner_text('.rd-bar-title')
    g.click('#rd-back');g.wait_for_selector('#rd-search');R[tag+' back to index']=True
    g.click('#qr-mode-listen');R[tag+' listen player present']=g.locator('#qr-player, .qr-player').count()>0
    g.click('#qr-mode-read');R[tag+' read state kept']=g.locator('#rd-search').count()==1
    c.unroute('https://cdn.jsdelivr.net/**');c.route('https://cdn.jsdelivr.net/**',lambda r:r.abort());c.set_offline(True)
    g.fill('#rd-search','fatih');g.click('.qr-item');g.wait_for_selector('.rd-ayah');R[tag+' offline cached surah1']=g.locator('.rd-ayah').count()
    g.click('#rd-back');g.fill('#rd-search','');g.fill('#rd-search','imran');g.click('.qr-item');g.wait_for_selector('.rd-error');R[tag+' offline uncached shows error']=g.inner_text('.rd-error p')
    g.screenshot(path=f'/tmp/{tag}_5_offline_err.png')
    R[tag+' errors']=errs;br.close()
with sync_playwright() as p:
    run(p,360,780,'m360');run(p,1280,800,'d1280')
for k,v in R.items():print(k,'=>',v)
