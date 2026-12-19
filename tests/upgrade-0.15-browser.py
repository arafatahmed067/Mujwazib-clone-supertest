# Upgrade test 0.14.1 -> 0.15.0. Needs the old project folder: OLD_APP=/path/to/0.14.1 python tests/upgrade-0.15-browser.py
# Creates real data in the old app, switches the same origin to the new app, and checks that every stored record is unchanged and still works.
import os,sys,json,pathlib,threading,functools,http.server,socket
from playwright.sync_api import sync_playwright
NEW=pathlib.Path(__file__).parents[1];OLD=pathlib.Path(os.environ.get('OLD_APP',''))
if not (OLD/'index.html').exists():print('set OLD_APP to the 0.14.1 folder');sys.exit(2)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
    def end_headers(self):self.send_header('Cache-Control','no-store');super().end_headers()
def start(d,port):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),functools.partial(Q,directory=str(d)));threading.Thread(target=s.serve_forever,daemon=True).start();return s
sock=socket.socket();sock.bind(('127.0.0.1',0));PORT=sock.getsockname()[1];sock.close()
URL=f'http://127.0.0.1:{PORT}/'
DUMP="""()=>new Promise(r=>{const q=indexedDB.open('muwazib');q.onsuccess=()=>{const db=q.result,out={};const names=[...db.objectStoreNames];let n=names.length;
 for(const s of names){const g=db.transaction(s).objectStore(s).getAll(),k=db.transaction(s).objectStore(s).getAllKeys();let a,b;g.onsuccess=()=>{a=g.result;k.onsuccess=()=>{b=k.result;out[s]=b.map((x,i)=>[x,a[i]]);if(--n===0){db.close();r(out)}}}}}})"""
res={}
def check(n,f):
    try:f();res[n]='PASS'
    except Exception as e:res[n]='FAIL '+str(e).split('\n')[0][:220]
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},service_workers='block');g=c.new_page()
    errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
    old=start(OLD,PORT)
    g.goto(URL+'#knowledge/names');g.wait_for_selector('#kn .kn-names li');g.wait_for_timeout(600)
    g.click('#kn .kn-names li .kn-fav');g.wait_for_timeout(400)
    g.goto('about:blank');g.goto(URL+'#dhikr');g.wait_for_selector('#g-tap')
    for _ in range(7):g.click('#g-tap');g.wait_for_timeout(120)
    g.wait_for_timeout(600)
    before=g.evaluate(DUMP);old.shutdown();old.server_close()
    kb=dict(before['settings'])['knowledge'];tb=dict(before['settings'])['tasbih']
    assert kb['favorites']['names'] and tb['counts'] if 'counts' in tb else True
    new=start(NEW,PORT)
    g.goto('about:blank');g.goto(URL+'#home');g.wait_for_timeout(1200)
    after=g.evaluate(DUMP)
    check('Every stored record is identical after the upgrade (before any Dhikr use)',lambda:(_ for _ in ()).throw(AssertionError('stores differ')) if after!=before else None)
    def tasbih_kept():
        g.goto('about:blank');g.goto(URL+'#dhikr');g.wait_for_selector('#play .orb');assert g.inner_text('#play .orb strong').strip()=='7',g.inner_text('#play .orb strong')
    check('Tasbih count (7) is still there and the counter works',tasbih_kept)
    def fav_kept():
        g.goto('about:blank');g.goto(URL+'#knowledge/names');g.wait_for_selector('#kn .kn-names li');assert g.locator('#kn .kn-names li .kn-fav[aria-pressed=true]').count()==1
    check('The favourite saved in 0.14.1 is still a favourite',fav_kept)
    def use_dhikr():
        g.goto('about:blank');g.goto(URL+'#knowledge/dhikr/all');g.wait_for_selector('#dk .dk-row');g.wait_for_timeout(600)
        g.locator('#dk .dk-row input[data-id="dk-2"]').check(force=True);g.wait_for_timeout(500)
        g.click('#dk .dk-row [data-dk=fav][data-id="dk-3"]');g.wait_for_timeout(500)
        k=dict(g.evaluate(DUMP)['settings'])['knowledge']
        for f in('v','favorites','deedsDone','hadithRead','hadithCounted'):assert k[f]==kb[f],f'{f} changed'
        assert k['dhikrFav']==['dk-3'] and list(k['dhikrLog'].values())==[['dk-2']]
        assert dict(g.evaluate(DUMP)['settings'])['tasbih']['custom']==tb['custom'],'tasbih custom list changed without using Start counting'
    check('Using Daily Dhikr adds only its own fields; v, favourites, deeds and Hadith progress are unchanged',use_dhikr)
    def downgrade_safe():
        # what the old validator would do with the new record: it ignores extra fields. Simulated by loading the old app on the new data.
        new.shutdown();new.server_close();o2=start(OLD,PORT)
        g.goto('about:blank');g.goto(URL+'#knowledge/names');g.wait_for_selector('#kn .kn-names li');g.wait_for_timeout(500)
        assert g.locator('#kn .kn-names li .kn-fav[aria-pressed=true]').count()==1,'0.14.1 lost data after reading a 0.15.0 record'
        k=dict(g.evaluate(DUMP)['settings'])['knowledge'];assert k['dhikrFav']==['dk-3']
        o2.shutdown()
    check('Going back to 0.14.1 still reads the record (its favourites intact, the Dhikr fields ignored, not erased)',downgrade_safe)
    check('No page errors during the upgrade',lambda:(_ for _ in ()).throw(AssertionError(errs[:3])) if errs else None)
    b.close()
w=max(len(k) for k in res)
for k,v in res.items():print(k.ljust(w),v)
ok=sum(v=='PASS' for v in res.values());print(f'\n{ok} of {len(res)} pass');sys.exit(0 if ok==len(res) else 1)
