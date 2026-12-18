# Run from anywhere: python tests/smoke.py  (needs playwright + chromium)
import json,re,shutil,tempfile,threading,functools,http.server,pathlib
from playwright.sync_api import sync_playwright
root=pathlib.Path(tempfile.mkdtemp())/'app';shutil.copytree(pathlib.Path(__file__).parents[1],root)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=str(root)));threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_port}/';res={}
def check(name,fn):
    try:fn();res[name]='PASS'
    except Exception as e:res[name]='FAIL '+str(e).split('\n')[0][:120]
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':1280,'height':800},accept_downloads=True);g=c.new_page();errs=[]
    g.on('response',lambda r:r.status>=400 and errs.append(r.url));g.on('pageerror',lambda e:errs.append(str(e)));g.on('console',lambda m:m.type=='error' and errs.append(m.text))
    attr=lambda a:g.get_attribute('html',a)
    def pressed(s):g.click(s);g.wait_for_selector(s+'[aria-pressed=true]')
    g.goto(url);g.evaluate('navigator.serviceWorker.ready.then(()=>1)');g.reload()
    def manifest():
        s=c.new_cdp_session(g);assert not s.send('Page.getAppManifest')['errors']
        for i in json.loads((root/'manifest.json').read_text())['icons']:assert g.request.get(url+i['src']).ok
    def themes():
        g.goto(url+'#settings')
        for v in ['ivory','olive','emerald','olive']:
            pressed('#theme-'+v);assert g.evaluate('document.activeElement.id')=='theme-'+v
            g.reload();g.wait_for_selector(f'html[data-theme={v}]')
    def language():
        pressed('#lang-bn');g.reload();g.wait_for_selector('html[lang=bn]');pressed('#lang-en')
    def nav():
        for r in ['home','salah','quran','dhikr','knowledge','activities','ramadan','settings']:
            g.click(f'nav a[href="#{r}"]:not(.brand)');g.wait_for_selector(f'nav a[href="#{r}"][aria-current]')
        g.focus('.skip');g.keyboard.press('Enter');assert g.url.endswith('#settings')
    def backup():
        with g.expect_download() as d:g.click('#export')
        data=json.load(open(d.value.path()));assert data['app']=='muwazib' and data['settings']['theme']=='olive'
        def load(text,accept=None):
            if accept is not None:g.once('dialog',lambda x:x.accept() if accept else x.dismiss())
            g.set_input_files('#import',files=[{'name':'b.json','mimeType':'application/json','buffer':text.encode()}]);g.wait_for_timeout(500)
        data['settings']['theme']='ivory'
        load(json.dumps(data),False);assert attr('data-theme')=='olive'
        load('{');assert 'JSON' in g.inner_text('#toast');assert attr('data-theme')=='olive'
        load(json.dumps({**data,'backupVersion':9}));assert attr('data-theme')=='olive'
        load(json.dumps(data),True);assert attr('data-theme')=='ivory'
        g.click('#undo');g.wait_for_selector('html[data-theme=olive]')
    def dbfail():
        g.evaluate("()=>{const p=window._p=IDBObjectStore.prototype.put;let n=0;IDBObjectStore.prototype.put=function(...a){if(++n>0)throw new Error('x');return p.apply(this,a)}}")
        g.click('#theme-ivory');g.wait_for_timeout(400);assert attr('data-theme')=='olive'
        assert g.locator('#toast').inner_text()
        g.evaluate('()=>{IDBObjectStore.prototype.put=window._p}');g.reload();g.wait_for_selector('html[data-theme=olive]')
    def offline():
        c.set_offline(True);g.goto(url+'#home');g.reload();g.wait_for_selector('.hero');g.goto(url+'#settings');pressed('#lang-bn')
        with g.expect_download():g.click('#export')
        g.reload();g.wait_for_selector('html[lang=bn]');c.set_offline(False);pressed('#lang-en')
    def responsive():
        for w in [1440,1024,768,430,390,360,320]:
            g.set_viewport_size({'width':w,'height':800})
            for l in ['en','bn']:
                g.goto(url+'#settings');pressed('#lang-'+l)
                for r in ['home','settings','explore','salah']:
                    g.goto(url+'#'+r);g.wait_for_timeout(100);assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,l,r)
        g.goto(url+'#settings');pressed('#lang-en')
    def tabs():
        g.goto(url+'#settings');h=c.new_page();h.goto(url+'#settings');pressed('#theme-ivory');h.wait_for_selector('html[data-theme=ivory]');pressed('#theme-olive');h.close()
    def keyboard():
        g.goto(url+'#settings');g.focus('#theme-ivory');g.keyboard.press('Enter');g.wait_for_selector('html[data-theme=ivory]');g.focus('#theme-olive');g.keyboard.press('Space');g.wait_for_selector('html[data-theme=olive]')
    def installer():
        for outcome in ['dismissed','accepted']:
            g.goto(url+'#settings');g.reload();g.wait_for_selector('#theme-olive')
            g.evaluate("o=>{const e=new Event('beforeinstallprompt');e.prompt=()=>{};e.userChoice=Promise.resolve({outcome:o});dispatchEvent(e)}",outcome)
            g.click('#install');g.wait_for_selector('#install',state='detached')
    def keep():
        g.click('#persist');g.wait_for_timeout(400);assert g.inner_text('#toast') or not g.locator('#persist').count()
    def nostore():
        x=b.new_context();x.add_init_script("indexedDB.open=()=>{throw new Error('blocked')}");h=x.new_page();h.goto(url);h.wait_for_selector('.warn');x.close()
    def axe():
        x=b.new_context(service_workers='block');h=x.new_page();bad=set()
        for th in ['emerald','ivory','olive']:
            for l in ['en','bn']:
                h.goto(url+'#settings');h.click('#theme-'+th);h.wait_for_timeout(150);h.click('#lang-'+l);h.wait_for_timeout(150)
                for r in ['home','settings','explore','salah']:
                    h.goto(url+'#'+r);h.wait_for_timeout(100);h.add_script_tag(path='/tmp/ax/node_modules/axe-core/axe.min.js')
                    bad|={v['id'] for v in h.evaluate('axe.run().then(r=>r.violations)')}
        x.close();assert not bad,bad
    def tracker():
        g.on('dialog',lambda d:d.accept())
        g.goto(url+'#salah');c.set_offline(True);g.reload();g.click('#fajr-on_time');g.wait_for_selector('#fajr-on_time[aria-pressed=true]');g.reload();g.wait_for_selector('#fajr-on_time[aria-pressed=true]')
        g.click('#prev');g.click('#dhuhr-qada');g.wait_for_selector('#dhuhr-qada[aria-pressed=true]');assert g.locator('.owed li').count()==0
        g.click('#rest');g.wait_for_function("document.querySelectorAll('.owed li').length==4")
        g.locator('.owed [data-act=qada]').first.click();g.wait_for_function("document.querySelectorAll('.owed li').length==3")
        g.click('#pal-plum');g.wait_for_selector('.tracker[data-heat=plum]')
        with g.expect_download() as d:g.click('nav a[href="#settings"]') or g.click('#export')
        assert len(json.load(open(d.value.path()))['records'])==6;c.set_offline(False)
        for th in ['emerald','ivory','olive']:
            g.goto(url+'#settings');pressed('#theme-'+th);g.goto(url+'#salah');g.wait_for_selector('.cal');g.add_script_tag(path='/tmp/ax/node_modules/axe-core/axe.min.js')
            bad=g.evaluate('axe.run().then(r=>r.violations.map(v=>v.id+" "+v.nodes[0].target))');assert not bad,bad
        g.set_viewport_size({'width':390,'height':844});g.goto(url+'#salah');g.wait_for_timeout(4800);g.screenshot(path='/tmp/m.png')
        g.set_viewport_size({'width':1280,'height':900});g.screenshot(path='/tmp/s.png');g.goto(url+'#home');g.screenshot(path='/tmp/h.png')
    def migrate():
        x=b.new_context(service_workers='block');h=x.new_page();h.goto(url+'offline.html')
        h.evaluate("""()=>new Promise(res=>{const r=indexedDB.open('muwazib',1);r.onupgradeneeded=()=>r.result.createObjectStore('settings');r.onsuccess=()=>{const t=r.result.transaction('settings','readwrite');t.objectStore('settings').put('olive','theme');t.oncomplete=()=>{r.result.close();res()}}})""")
        h.goto(url+'#salah');h.wait_for_selector('html[data-theme=olive]');h.click('#asr-on_time');h.wait_for_selector('#asr-on_time[aria-pressed=true]');x.close()
    def rapid():
        g.set_viewport_size({'width':390,'height':844});g.goto(url+'#home');g.click('nav a[href="#settings"]')
        g.wait_for_selector('#pal-blue')
        g.evaluate("()=>{for(const id of['theme-ivory','lang-bn','pal-blue'])document.getElementById(id).click()}")
        g.wait_for_selector('#pal-blue[aria-pressed=true]');g.reload();g.wait_for_selector('#theme-ivory[aria-pressed=true]');g.wait_for_selector('#lang-bn[aria-pressed=true]');g.wait_for_selector('#pal-blue[aria-pressed=true]')
        g.click('#defaults');g.wait_for_selector('#theme-emerald[aria-pressed=true]');pressed('#lang-en');pressed('#theme-olive')
    def noflash():
        x=c.new_page();x.route('**/js/app.js',lambda r:r.abort());x.add_init_script("localStorage.setItem('muwazib-theme','olive')");x.goto(url+'offline.html');x.close()
        g.goto(url+'#home');assert g.evaluate("localStorage.getItem('muwazib-theme')")==attr('data-theme')
    def upd():
        g.set_viewport_size({'width':1280,'height':800});g.goto(url+'#settings');f=root/'service-worker.js';cur=re.search(r'muwazib-shell-[\d.]+',f.read_text()).group(0);f.write_text(f.read_text().replace(cur,cur+'-t'))
        g.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.update())');g.wait_for_selector('#update')
        with g.expect_navigation():g.click('#update')
        g.wait_for_selector('html[data-theme=olive]')
    for n,f in [('Manifest and icons',manifest),('Theme switching and persistence',themes),('Language switching',language),('Navigation and skip link',nav),('Backup export, import, undo',backup),('Failed write keeps old setting',dbfail),('Two tabs stay in step',tabs),('Keyboard activation',keyboard),('Install button flow (simulated event)',installer),('Ask to keep data',keep),('Blocked storage warning',nostore),('axe scan: 3 themes, 2 languages, 4 pages',axe),('Offline reload and use',offline),('No sideways overflow, 7 widths',responsive),('Salah: offline save, Qada, palette, export, contrast',tracker),('Upgrade from 0.5.0 database keeps settings',migrate),('Quick taps are all saved; restore defaults',rapid),('Theme mirror matches saved theme',noflash),('Service worker update keeps data',upd)]:check(n,f)
    res['Console errors']='PASS' if not errs else 'FAIL '+errs[0][:120]
    # screenshots for review
    for th,w,r,n in [('emerald',1280,'home','a'),('ivory',1280,'settings','b'),('olive',360,'home','c'),('ivory',1280,'home','d')]:
        g.set_viewport_size({'width':w,'height':800});g.goto(url+'#settings');pressed('#theme-'+th);g.goto(url+'#'+r);g.wait_for_timeout(5000);g.screenshot(path=f'/tmp/{n}.png')
    b.close()
for k,v in res.items():print(k,':',v)
