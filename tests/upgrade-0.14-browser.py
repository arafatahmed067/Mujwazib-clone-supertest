# Data preservation 0.13.0 -> 0.14.0 on one origin. Run: OLD_APP=/path/to/0.13.0 python tests/upgrade-0.14-browser.py
# The old app writes real data (prayers, Hadith read, favourites, deed done, language, palette); the new app opens the same browser profile.
import os,sys,json,threading,functools,http.server as h,pathlib
from playwright.sync_api import sync_playwright
NEW=pathlib.Path(__file__).parents[1];OLD=pathlib.Path(os.environ.get('OLD_APP',''))
if not (OLD/'index.html').exists():print('SKIP: set OLD_APP to the 0.13.0 project folder');sys.exit(0)
cur={'d':str(OLD)}
class Q(h.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k):super().__init__(*a,directory=cur['d'],**k)
    def log_message(s,*a):pass
    def end_headers(s):s.send_header('Cache-Control','no-store');super().end_headers()   # a real update refetches files; do not let the test browser reuse the old ones
srv=h.ThreadingHTTPServer(('127.0.0.1',0),Q);threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/';res={};errs=[]
def check(n,f):
    try:f();res[n]='PASS'
    except Exception as e:res[n]='FAIL '+str(e).split('\n')[0][:200]
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':1280,'height':800},service_workers='block');g=c.new_page()
    g.on('pageerror',lambda e:errs.append(str(e)))
    go=lambda hs:(g.goto('about:blank'),g.goto(URL+hs),g.wait_for_timeout(700))
    # ---- write data with 0.13.0 ----
    go('#salah');g.wait_for_selector('#fajr-on_time');g.click('#fajr-on_time');g.wait_for_timeout(250);g.click('#dhuhr-on_time');g.wait_for_timeout(250)
    go('#knowledge/hadith');g.wait_for_selector('#kn .kn-list > li .kn-main');ids=g.evaluate("()=>[...document.querySelectorAll('#kn .kn-list > li .kn-main')].slice(0,3).map(b=>b.dataset.id)")
    for i in ids[:2]:go('#knowledge/hadith/'+i);g.wait_for_selector('.kn-read');g.click('.kn-read');g.wait_for_timeout(300)
    go('#knowledge/hadith/'+ids[2]);g.wait_for_selector('.kn-acts .kn-fav');g.click('.kn-acts .kn-fav');g.wait_for_timeout(300)
    go('#knowledge/deeds/deed-gentleness');g.wait_for_selector('.kn-acts');g.click('.kn-acts button:not(.kn-fav)');g.wait_for_timeout(300)
    go('#settings');g.click('[data-language=bn]');g.wait_for_timeout(300)
    old=g.evaluate("""()=>new Promise(r=>{const q=indexedDB.open('muwazib');q.onsuccess=()=>{const db=q.result,o={};let n=0;const names=[...db.objectStoreNames];names.forEach(s=>{const t=db.transaction(s).objectStore(s).getAll(),k=db.transaction(s).objectStore(s).getAllKeys();t.onsuccess=()=>{k.onsuccess=()=>{o[s]=Object.fromEntries(k.result.map((x,i)=>[x,t.result[i]]));if(++n===names.length)r(o)}}})}})""")
    # ---- switch to 0.14.0, same origin and profile ----
    cur['d']=str(NEW);g.close();g=c.new_page();g.on('pageerror',lambda e:errs.append(str(e)))
    go('#home')
    new=g.evaluate("""()=>new Promise(r=>{const q=indexedDB.open('muwazib');q.onsuccess=()=>{const db=q.result,o={};let n=0;const names=[...db.objectStoreNames];names.forEach(s=>{const t=db.transaction(s).objectStore(s).getAll(),k=db.transaction(s).objectStore(s).getAllKeys();t.onsuccess=()=>{k.onsuccess=()=>{o[s]=Object.fromEntries(k.result.map((x,i)=>[x,t.result[i]]));if(++n===names.length)r(o)}}})}})""")
    def stores_same():
        for s in ('prayers','settings','knowledge','quran'):
            if s in old:
                for k,v in old[s].items():assert new[s].get(k)==v,(s,k)
    check('Every stored record from 0.13.0 is unchanged after opening 0.14.0 (same keys, same values)',stores_same)
    def same_version():assert old and set(old)==set(new)
    check('Same stores as 0.13.0: no schema change, nothing to migrate',same_version)
    def prayers():
        go('#home');g.wait_for_selector('.heat-grid .hc.now');assert 'l2' in g.get_attribute('.hc.now','class'),'today shows 2 prayers in the new calendar'
    check('Prayer records still drive the home calendar',prayers)
    def hadith():
        go('#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row');assert g.locator('#kn-list .kn-row').count()==434
        assert not g.locator(f'#kn-list .kn-main[data-id="{ids[0]}"]').count()
        g.click('.kn-sections button');g.wait_for_selector('#kn .kn-intro');assert g.locator('#kn-list .kn-row').count()==2
        assert g.locator(f'#kn-list .kn-main[data-id="{ids[0]}"]').count()==1 and g.locator(f'#kn-list .kn-main[data-id="{ids[1]}"]').count()==1
    check('Hadith read before the upgrade are in Read (2), the main list shows 434',hadith)
    def fav():
        go('#knowledge/hadith/'+ids[2]);g.wait_for_selector('.kn-acts .kn-fav');assert g.get_attribute('.kn-acts .kn-fav','aria-pressed')=='true'
    check('Favourite kept',fav)
    def deed():
        go('#knowledge/deeds/deed-gentleness');g.wait_for_selector('.kn-acts');assert g.get_attribute('.kn-acts button[data-kn=done]','aria-pressed')=='true'
    check('Good Deed completion kept',deed)
    def lang():
        go('#settings');assert g.evaluate("()=>document.documentElement.lang")=='bn'
    check('Language preference kept',lang)
    def goal():
        go('#knowledge/hadith');g.wait_for_selector('.kn-goal');assert '২ / ৫' in g.inner_text('.kn-goal'),g.inner_text('.kn-goal')
    check('Daily goal count kept',goal)
    b.close()
for k,v in res.items():print(('PASS ' if v=='PASS' else 'FAIL ')+k+('' if v=='PASS' else '\n    '+v))
print('page errors:',errs[:3] or 'none');sys.exit(1 if any(v!='PASS' for v in res.values()) or errs else 0)
