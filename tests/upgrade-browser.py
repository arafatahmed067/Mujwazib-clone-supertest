# Run from anywhere: python tests/upgrade-browser.py  (needs playwright + chromium)
# Needs the previous release to compare against: set OLD_APP=/path/to/0.6.x/project (defaults to a copy of the old zip if given).
# Writes real prayer and settings data with the old app, opens the new app on the same origin, checks nothing was lost.
import json,os,shutil,tempfile,threading,functools,http.server,pathlib,sys
from playwright.sync_api import sync_playwright
NEW=pathlib.Path(__file__).parents[1]
OLD=pathlib.Path(os.environ.get('OLD_APP',''))
if not (OLD/'index.html').exists():
    print('SKIP: set OLD_APP to the 0.6.x project folder');sys.exit(0)
mix=pathlib.Path(tempfile.mkdtemp())
shutil.copytree(OLD,mix/'old',ignore=shutil.ignore_patterns('tests','.git'))
shutil.copytree(NEW,mix/'new',ignore=shutil.ignore_patterns('tests','.git','*.md'))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=str(mix)))
threading.Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_port}'
rec={'id':'2026-12-10:fajr','date':'2026-12-10','prayer':'fajr','status':'fulfilled','fulfillmentType':'on_time',
 'fulfilledAt':'2026-12-10T05:00:00.000Z','qadaPerformedAt':None,'createdAt':'2026-12-10T05:00:00.000Z','updatedAt':'2026-12-10T05:00:00.000Z'}
rec2={**rec,'id':'2026-12-10:isha','prayer':'isha','status':'missed','fulfillmentType':None,'fulfilledAt':None}
results={}
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context();g=c.new_page();errs=[]
    g.on('pageerror',lambda e:errs.append(str(e)))
    g.goto(base+'/old/index.html#settings');g.wait_for_selector('#theme-ivory')
    g.click('#theme-ivory');g.wait_for_selector('html[data-theme=ivory]')
    g.evaluate("""([a,b])=>new Promise((res,rej)=>{const r=indexedDB.open('muwazib',2);r.onsuccess=()=>{const db=r.result;const t=db.transaction(['prayers'],'readwrite');
      const s=t.objectStore('prayers');s.put(a);s.put(b);t.oncomplete=()=>{db.close();res(true)};t.onerror=()=>rej(t.error)}})""",[rec,rec2])
    before=g.evaluate("""()=>new Promise(res=>{const r=indexedDB.open('muwazib');r.onsuccess=()=>{const db=r.result;const t=db.transaction(['prayers','settings']);
      const a=t.objectStore('prayers').getAll();const s=t.objectStore('settings').get('theme');t.oncomplete=()=>{res({v:db.version,n:a.result.length,theme:s.result,ids:a.result.map(x=>x.id).sort()});db.close()}}})""")
    results['old data written']=f"v{before['v']}, {before['n']} prayer records, theme {before['theme']}"
    g.goto(base+'/new/index.html#home');g.wait_for_selector('#nav a');g.wait_for_timeout(800)
    after=g.evaluate("""()=>new Promise(res=>{const r=indexedDB.open('muwazib');r.onsuccess=()=>{const db=r.result;const names=[...db.objectStoreNames].sort();
      const t=db.transaction(['prayers','settings']);const a=t.objectStore('prayers').getAll();const s=t.objectStore('settings').get('theme');
      t.oncomplete=()=>{res({v:db.version,names,n:a.result.length,theme:s.result,ids:a.result.map(x=>x.id).sort(),status:a.result.find(x=>x.id.endsWith('isha'))?.status});db.close()}}})""")
    results['schema upgraded to 3 with new stores']='PASS' if after['v']==3 and {'quran','audio','prayers','settings'}<=set(after['names']) else f"FAIL {after}"
    results['prayer records preserved (count, ids, status)']='PASS' if after['ids']==before['ids'] and after['status']=='missed' else f"FAIL {after['ids']}"
    results['settings preserved']='PASS' if after['theme']=='ivory' else f"FAIL theme={after['theme']}"
    g.goto(base+'/new/index.html#quran');g.wait_for_selector('#qr-root .qr-list li');results['Quran opens after upgrade']='PASS'
    results['no JavaScript errors']='PASS' if not errs else 'FAIL '+'; '.join(errs[:2])
    b.close()
for k,v in results.items():print(f'{k}: {v}')
print('ALL PASSED' if all(v.startswith('PASS') or not v.startswith('FAIL') for v in results.values()) else 'SOME FAILED')
srv.shutdown()
