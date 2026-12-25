# Daily Dhikr 0.15.0 browser tests. Run: python tests/dhikr-browser.py   (needs playwright + chromium)
# Serves the project folder locally, so this proves MUWAZIB's behaviour, not Vercel. The Quran CDN lookup (/cdn/manifest.json) is a Vercel rewrite and
# is expected to fail on a local server; it is the same pre-existing message that 0.14.1 shows.
import json,sys,pathlib,threading,functools,http.server,re,tempfile
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).parents[1]
SRC=json.loads((ROOT/'data/source/deenone_all_duas.json').read_text(encoding='utf-8'))
BY={d['global_id']:d for d in SRC['duas']}
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
    def end_headers(self):self.send_header('Cache-Control','no-cache');super().end_headers()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=str(ROOT)));threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/'
res={};errs=[];reqs=[]
def check(n,f):
    try:f();res[n]='PASS'
    except Exception as e:res[n]='FAIL '+str(e).split('\n')[0][:200]
IDB="""(store)=>new Promise(r=>{const q=indexedDB.open('muwazib');q.onsuccess=()=>{const db=q.result;const g=db.transaction('settings').objectStore('settings').get(store);g.onsuccess=()=>{db.close();r(g.result??null)}}})"""
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},accept_downloads=True);g=c.new_page()
    def hook(pg):
        pg.on('pageerror',lambda e:errs.append('PAGE '+str(e)))
        pg.on('console',lambda m:m.type=='error' and errs.append('CONSOLE '+m.text))
        pg.on('request',lambda r:reqs.append(r.url))
        pg.on('response',lambda r:r.status>=400 and errs.append('HTTP %s %s'%(r.status,r.url)))
    hook(g)
    def go(h):
        g.goto('about:blank');g.goto(URL+h);g.wait_for_timeout(350)
    def dk():g.wait_for_selector('#dk',timeout=8000)
    def rows():return g.locator('#dk .dk-row').count()
    def kn():return g.evaluate(IDB,'knowledge')
    def type_q(t):
        g.fill('#dk-q',t);g.wait_for_timeout(400)
    def ids():return g.evaluate("()=>[...document.querySelectorAll('#dk .dk-row .kn-main')].map(b=>b.dataset.id)")

    # ---------- DATA ----------
    def home_count():
        go('#knowledge');g.wait_for_selector('#kn .kn-cards');g.wait_for_function("()=>document.body.innerText.includes('421 entries')")
    check('Knowledge home card shows the real imported count (421)',home_count)
    def dashboard():
        go('#knowledge/dhikr');dk();g.wait_for_selector('#dk .dk-today')
        assert g.locator('#dk section:nth-of-type(2) .kn-cards button').count()==4,'occasions'
        assert g.locator('#dk .kn-cards button').count()==22,g.locator('#dk .kn-cards button').count()
        assert 'Complete library · 421' in g.inner_text('#dk .dk-quick')
    check('Dashboard: 4 daily occasions + 3 dhikr categories + 15 other categories, total 421',dashboard)
    def library_all():
        go('#knowledge/dhikr/all');dk();g.wait_for_selector('#dk .dk-row')
        assert rows()==60,'lazy first page '+str(rows())
        for _ in range(12):
            m=g.locator('#dk .dk-more button')
            if not m.count():break
            m.click();g.wait_for_timeout(250)
        got=ids();assert len(got)==421 and len(set(got))==421,(len(got),len(set(got)))
        assert got==['dk-%d'%x for x in sorted(BY)],'order is original ID'
    check('Library: all 421 reachable, each once, original ID order, first page is lazy (60)',library_all)
    def categories():
        go('#knowledge/dhikr/c-17');dk();g.wait_for_selector('#dk .dk-row')
        assert '/ 77' in g.inner_text('#dk .dk-prog'),g.inner_text('#dk .dk-prog')
        assert g.locator('#dk .dk-group h3').count()>=1
        go('#knowledge/dhikr/c-8');dk();g.wait_for_selector('#dk .dk-row');assert '/ 102' in g.inner_text('#dk .dk-prog')
        go('#knowledge/dhikr/o-sleep');dk();g.wait_for_selector('#dk .dk-row');assert rows()==19,rows();assert '/ 19' in g.inner_text('#dk .dk-prog')
        go('#knowledge/dhikr/o-morning-evening');dk();g.wait_for_selector('#dk .dk-row');assert '/ 28' in g.inner_text('#dk .dk-prog')
        go('#knowledge/dhikr/o-waking');dk();g.wait_for_selector('#dk .dk-row');assert rows()==4
        go('#knowledge/dhikr/o-after-salah');dk();g.wait_for_selector('#dk .dk-row');assert '/ 31' in g.inner_text('#dk .dk-prog')
    check('Category and occasion pages show the real source counts (77, 102, 19, 28, 4, 31)',categories)
    def browse_by_chapter():
        go('#knowledge/dhikr/c-8');dk();g.wait_for_selector('#dk .dk-row')
        n=g.locator('select[data-dk-sel="grp"] option').count();assert n>5,n
        g.select_option('select[data-dk-sel="grp"]',index=3);g.wait_for_timeout(300);r=rows();assert 0<r<102,r
        g.select_option('select[data-dk-sel="sort"]','id');g.wait_for_timeout(300);assert g.locator('#dk .dk-group').count()==0
    check('Browse by chapter inside a category; sort by Original ID removes chapter headings',browse_by_chapter)

    # ---------- SEARCH ----------
    def search_bn():
        go('#knowledge/dhikr/all');dk();g.wait_for_selector('#dk-q');type_q('ঘুম উঠা');assert 'dk-2' in ids()
        type_q('যিকর');n1=int(re.search(r'of (\d+)',g.inner_text('#dk .dk-count')).group(1));type_q('যিক্‌র');n2=int(re.search(r'of (\d+)',g.inner_text('#dk .dk-count')).group(1));assert n1==n2>100,(n1,n2)
    check('Search: Bangla (tags and spelling variants with/without the joiner)',search_bn)
    def search_en():
        type_q('resurrection');assert 'dk-2' in ids()
        type_q('zzzzqqq');assert 'No entries match' in g.inner_text('#dk-list');assert g.locator('#dk [data-dk=clear]').count()==1
        g.click('#dk [data-dk=clear]');g.wait_for_timeout(300);assert rows()==60
    check('Search: English, empty state and Clear filters',search_en)
    def search_ar():
        type_q('الحمد لله الذي احيانا');assert 'dk-2' in ids(),'unvowelled Arabic'
        ar=BY[2]['arabic'].split(' ');type_q(' '.join(ar[:3]));assert 'dk-2' in ids(),'vowelled Arabic'
    check('Search: Arabic typed with and without vowel marks',search_ar)
    def search_ref():
        type_q('২৭১১');assert 'dk-2' in ids();type_q('2711');assert 'dk-2' in ids();type_q('dk-2');assert 'dk-2' in ids()
    check('Search: reference, Latin/Bangla digits and entry ID',search_ref)
    def filters_sort():
        go('#knowledge/dhikr/all');dk();g.select_option('select[data-dk-sel="cat"]','1');g.wait_for_timeout(300);assert '/ 26' in g.inner_text('#dk .dk-prog') or rows()>0
        g.select_option('select[data-dk-sel="sort"]','category');g.wait_for_timeout(300);assert g.locator('#dk .dk-group').count()>=1
    check('Filters: category select and sort by category',filters_sort)

    # ---------- DETAIL ----------
    def detail():
        go('#knowledge/dhikr/dk-2');dk();g.wait_for_selector('.dk-ar')
        ar=g.locator('.dk-ar');assert ar.get_attribute('dir')=='rtl' and ar.get_attribute('lang')=='ar'
        assert ar.inner_text().strip()==BY[2]['arabic'].strip(),'Arabic differs from source'
        assert g.inner_text('.dk-tr').strip()==BY[2]['transliteration'].strip();assert g.inner_text('.dk-bn').strip()==BY[2]['translation'].strip()
        assert g.inner_text('.dk-ref').strip()==BY[2]['reference'].strip()
        assert g.evaluate("()=>document.fonts.check('24px AR','\u0628')"),'bundled Arabic font not loaded'
        assert g.evaluate("()=>{const a=document.querySelector('.dk-ar');return a.scrollWidth<=a.clientWidth+1}"),'Arabic clipped'
        assert 'not independently verified' in g.inner_text('.dk-src').lower() or 'independently' in g.inner_text('.dk-src')
    check('Detail: Arabic RTL + bundled font, Bangla pronunciation and meaning, reference identical to the source',detail)
    def detail_gaps():
        go('#knowledge/dhikr/dk-72');dk();g.wait_for_selector('.dk-detail')
        assert g.locator('.dk-ar').count()==0 and 'leaves these empty' in g.inner_text('.dk-gaps')
        assert g.locator('.dk-enx,[data-dk=en]').count()==0,'Bangla title must not be offered as English'
        go('#knowledge/dhikr/dk-5');dk();g.wait_for_selector('.dk-detail');assert BY[5]['reference']=='' and g.locator('.dk-ar').count()==1 and g.locator('.dk-ref').count()==0 and 'gives no reference' in g.inner_text('.dk-src'),'entry without a reference'
        go('#knowledge/dhikr/dk-999');dk();assert 'Nothing matches' in g.inner_text('#dk'),g.inner_text('#dk')
    check('Incomplete entries stay visible, name what the source leaves empty; unknown ID is handled',detail_gaps)
    def arsize():
        go('#knowledge/dhikr/dk-2');g.wait_for_selector('.dk-ar');f0=g.evaluate("()=>parseFloat(getComputedStyle(document.querySelector('.dk-ar')).fontSize)")
        g.click('[data-dk=ar][data-v="1"]');g.wait_for_timeout(500);f1=g.evaluate("()=>parseFloat(getComputedStyle(document.querySelector('.dk-ar')).fontSize)");assert f1>f0,(f0,f1)
        g.reload();g.wait_for_selector('.dk-ar');assert g.evaluate("()=>parseFloat(getComputedStyle(document.querySelector('.dk-ar')).fontSize)")==f1,'size not kept'
        g.click('[data-dk=ar][data-v="-1"]');g.wait_for_timeout(400)
    check('Arabic size control works and is remembered',arsize)

    # ---------- COMPLETION ----------
    def completion():
        go('#knowledge/dhikr/all');dk();g.wait_for_selector('#dk .dk-row')
        g.locator('#dk .dk-row input[data-id="dk-2"]').check(force=True);g.wait_for_timeout(500)
        assert g.locator('#dk input[data-id="dk-2"]').is_checked()
        k=kn();today=g.evaluate("()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}")
        assert k['dhikrLog'][today]==['dk-2'],k.get('dhikrLog');assert '1 / 421' in g.inner_text('#dk .dk-prog')
        g.reload();g.wait_for_selector('#dk .dk-row');assert g.locator('#dk input[data-id="dk-2"]').is_checked(),'not kept after reload'
        g.click('[data-dk=status][data-v=done]');g.wait_for_timeout(300);assert ids()==['dk-2']
        g.click('[data-dk=status][data-v=todo]');g.wait_for_timeout(300);assert 'dk-2' not in ids()
        g.click('[data-dk=status][data-v=all]');g.wait_for_timeout(300)
    check('Completion: individual, persisted in IndexedDB under today, kept after reload, Done/Not-done filters',completion)
    def dashboard_progress():
        go('#knowledge/dhikr');dk();g.wait_for_selector('.dk-today')
        t=g.inner_text('.dk-today');assert re.search(r'\b1\b',t) and 'Total completions' in t
        go('#knowledge/dhikr/o-sleep');dk();g.wait_for_selector('#dk .dk-row');assert '0 / 19' in g.inner_text('#dk .dk-prog')
        go('#knowledge/dhikr/c-1');dk();g.wait_for_selector('#dk .dk-row');assert '1 / 26' in g.inner_text('#dk .dk-prog'),g.inner_text('#dk .dk-prog')
    check('Daily progress counts per dashboard, category and occasion (dk-2 is in Sleep & Waking, not in "Before sleep")',dashboard_progress)
    def detail_complete():
        go('#knowledge/dhikr/dk-3');g.wait_for_selector('.dk-do');g.locator('.dk-do input[data-dk=done]').check(force=True);g.wait_for_timeout(500)
        assert g.locator('.dk-do input').is_checked();assert 'Done today' in g.inner_text('.dk-do')
        g.locator('.dk-do input[data-dk=done]').uncheck(force=True);g.wait_for_timeout(500);assert not g.locator('.dk-do input').is_checked()
    check('Completion from the detail page (mark and unmark)',detail_complete)

    # ---------- DATE ROLLOVER ----------
    def rollover():
        pg=c.new_page();hook(pg);pg.clock.install(time='2026-12-17T23:58:00');pg.goto(URL+'#knowledge/dhikr/all');pg.wait_for_selector('#dk .dk-row');pg.wait_for_timeout(700)   # the page redraws once when its data finishes loading
        pg.locator('#dk .dk-row input[data-id="dk-10"]').check(force=True);pg.clock.run_for(800);
        assert pg.locator('#dk input[data-id="dk-10"]').is_checked()
        k=pg.evaluate(IDB,'knowledge');assert k['dhikrLog']['2026-12-17'].count('dk-10')==1,k['dhikrLog']
        pg.clock.run_for(180000);pg.wait_for_timeout(400)
        assert not pg.locator('#dk input[data-id="dk-10"]').is_checked(),'still shown as done on the new day'
        k=pg.evaluate(IDB,'knowledge');assert 'dk-10' in k['dhikrLog']['2026-12-17'],'yesterday must be kept'
        pg.locator('#dk .dk-row input[data-id="dk-10"]').check(force=True);pg.clock.run_for(800)
        k=pg.evaluate(IDB,'knowledge');assert k['dhikrLog']['2026-12-18'].count('dk-10')==1 and k['dhikrLog']['2026-12-17'].count('dk-10')==1,k['dhikrLog']   # other entries may also be done on the real day
        pg.close()
    check('Date rollover at local midnight: yesterday not shown as done, history kept, no duplicate record',rollover)

    # ---------- FAVOURITES ----------
    def favs():
        go('#knowledge/dhikr/all');dk();g.wait_for_selector('#dk .dk-row')
        g.click('#dk .dk-row [data-dk=fav][data-id="dk-4"]');g.wait_for_timeout(400)
        assert g.get_attribute('#dk [data-dk=fav][data-id="dk-4"]','aria-pressed')=='true';assert 'dk-4' in kn()['dhikrFav']
        g.reload();g.wait_for_selector('#dk .dk-row');assert g.get_attribute('#dk [data-dk=fav][data-id="dk-4"]','aria-pressed')=='true'
        g.click('[data-dk=status][data-v=fav]');g.wait_for_timeout(300);assert ids()==['dk-4']
        g.click('#dk [data-dk=fav][data-id="dk-4"]');g.wait_for_timeout(500);assert 'No entries match' in g.inner_text('#dk-list')
        g.click('[data-dk=status][data-v=all]');g.wait_for_timeout(300)
    check('Favourites: toggle, persisted, Favourites filter, remove',favs)
    def lifetime_fav_survive_new_day():
        go('#knowledge/dhikr/dk-6');g.wait_for_selector('.dk-fav');g.click('.dk-do .dk-fav');g.wait_for_timeout(400);assert 'dk-6' in kn()['dhikrFav']
    check('Favourite from the detail page',lifetime_fav_survive_new_day)

    # ---------- LANGUAGE ----------
    def english_default_and_toggle():
        go('#knowledge/dhikr/dk-2');g.wait_for_selector('.dk-ar');assert g.locator('.dk-enx').count()==1,'English UI shows English by default'
        g.click('[data-dk=en]');g.wait_for_timeout(400);assert g.locator('.dk-enx').count()==0;assert kn()['dhikrPrefs']['en']=='off'
        g.click('[data-dk=en]');g.wait_for_timeout(400);assert g.locator('.dk-enx').count()==1
    check('English: shown by default in the English interface; toggle hides and shows it and is remembered',english_default_and_toggle)
    def bangla():
        go('#settings');g.click('#lang-bn');g.wait_for_timeout(400)
        go('#knowledge/dhikr');dk();g.wait_for_selector('.dk-today');t=g.inner_text('#dk');assert 'দৈনিক সময়' in t and 'সকাল ও সন্ধ্যা' in t,t[:200]
        assert g.get_attribute('html','lang')=='bn'
        go('#knowledge/dhikr/dk-2');g.wait_for_selector('.dk-ar');assert 'উচ্চারণ' in g.inner_text('.dk-detail') and 'অর্থ' in g.inner_text('.dk-detail')
        g.evaluate("()=>{}");
        # entry titles stay Bangla; Bangla UI hides English until asked
        k=kn();k_pref=k.get('dhikrPrefs',{}).get('en');
        assert g.locator('.dk-enx').count()==(1 if k_pref=='on' else 0),'Bangla interface hides English unless the person turned it on'
    check('Bangla interface: dashboard and detail labels, English tucked away unless chosen',bangla)
    def bangla_list():
        go('#knowledge/dhikr/all');dk();g.wait_for_selector('#dk .dk-row');t=g.inner_text('#dk .dk-count');assert 'টির মধ্যে' in t,t
        go('#settings');g.click('#lang-en');g.wait_for_timeout(400)
    check('Bangla interface: library counts localised; switching back keeps Dhikr data',bangla_list)

    # ---------- TASBIH ----------
    def tasbih():
        go('#knowledge/dhikr/dk-2');g.wait_for_selector('[data-dk=start]');g.click('[data-dk=start]');g.wait_for_selector('#play .orb',timeout=8000)
        assert g.evaluate("()=>location.hash")=='#dhikr/from/dk-2'
        assert BY[2]['name'][:20] in g.inner_text('#play .current'),g.inner_text('#play .current')
        assert 'Back to Dhikr' in g.inner_text('#play')
        for _ in range(3):g.click('#g-tap');g.wait_for_timeout(120)
        assert g.inner_text('#play .orb strong').strip()=='3'
        g.click('#play .dk-return a');g.wait_for_selector('.dk-ar');assert 'dk-2' in g.evaluate("()=>location.hash")
        g.click('[data-dk=start]');g.wait_for_selector('#play .orb');assert g.inner_text('#play .orb strong').strip()=='3','count kept, same Dhikr reused'
        t=g.evaluate(IDB,'tasbih');assert len([x for x in t['custom'] if x['id']=='dk-2'])==1 and t['at']=='dk-2'
        assert not t['targets'].get('dk-2'),'no target may be invented'
        assert t['cycle']==33 and t['vib'] is True,'existing Tasbih settings untouched'
    check('Tasbih: Start counting selects the entry, no invented target, existing counter counts, way back, reuse, settings untouched',tasbih)
    def tasbih_plain():
        go('#dhikr');g.wait_for_selector('#play .orb');assert g.locator('#play .dk-return').count()==0,'no back link when Tasbih is opened normally'
    check('Tasbih opened normally shows no Dhikr back link',tasbih_plain)

    # ---------- BACKUP ----------
    def backup():
        go('#knowledge/dhikr/all');dk();g.wait_for_selector('#dk .dk-row');g.locator('#dk .dk-row input[data-id="dk-20"]').check(force=True);g.wait_for_timeout(500)
        go('#settings');g.wait_for_selector('#export')
        with g.expect_download() as d:g.click('#export')
        path=d.value.path();data=json.load(open(path));assert data['backupVersion']==3 and data['appVersion']=='0.15.0'
        kk=data['knowledge'];assert any('dk-20' in v for v in kk['dhikrLog'].values()) and 'dk-4' not in kk['dhikrFav'] and 'dk-6' in kk['dhikrFav'];assert 'hadithRead' in kk and 'favorites' in kk
        # change state, then restore the backup
        go('#knowledge/dhikr/all');dk();g.wait_for_selector('#dk .dk-row');g.locator('#dk .dk-row input[data-id="dk-20"]').uncheck(force=True);g.wait_for_timeout(500)
        go('#settings');g.wait_for_selector('#import',state='attached');g.once('dialog',lambda x:x.accept());g.set_input_files('#import',path);g.wait_for_timeout(1200)
        go('#knowledge/dhikr/all');dk();g.wait_for_selector('#dk .dk-row');assert g.locator('#dk input[data-id="dk-20"]').is_checked(),'restore did not bring the completion back'
        # malformed Dhikr data must be rejected and leave data alone
        bad=json.loads(json.dumps(data));bad['knowledge']['dhikrLog']={'2026-12-17':['<script>alert(1)</script>']}
        before=kn();go('#settings');g.wait_for_selector('#import',state='attached')   # rejected before any confirm dialog, so none is expected
        g.set_input_files('#import',files=[{'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()}]);g.wait_for_timeout(900)
        assert kn()==before,'a malformed backup changed stored data'
        # an old 0.14.x backup (no Dhikr fields) still imports and keeps Dhikr data out of it
        old=json.loads(json.dumps(data));old['appVersion']='0.14.1';
        for f in ('dhikrLog','dhikrFav','dhikrPrefs'):old['knowledge'].pop(f,None)
        g.once('dialog',lambda x:x.accept());g.set_input_files('#import',files=[{'name':'old.json','mimeType':'application/json','buffer':json.dumps(old).encode()}]);g.wait_for_timeout(1000)
        k2=kn();assert k2['v']==2 and 'favorites' in k2
    check('Backup: Dhikr data exported, restored, malformed data rejected untouched, old backups still import',backup)

    # ---------- LAYOUT ----------
    def layout():
        for w,h in((320,640),(390,844),(768,1024),(1280,800)):
            g.set_viewport_size({'width':w,'height':h})
            for hs in('#knowledge/dhikr','#knowledge/dhikr/all','#knowledge/dhikr/c-8','#knowledge/dhikr/dk-2','#knowledge/dhikr/dk-1'):
                go(hs)
                try:dk()
                except Exception:raise AssertionError(f'no #dk on {hs} at {w}px; hash={g.evaluate("()=>location.hash")}; body={g.evaluate("()=>document.body.innerText.slice(0,120)")!r}')
                g.wait_for_timeout(250)
                ov=g.evaluate("()=>document.documentElement.scrollWidth-innerWidth");assert ov<=1,f'{hs} overflows {ov}px at {w}'
                if 'dk-' in hs:assert g.evaluate("()=>{const a=document.querySelector('.dk-ar');return !a||a.scrollWidth<=a.clientWidth+1}"),f'Arabic clipped at {w}'
        g.set_viewport_size({'width':390,'height':844})
    check('No sideways overflow or clipped Arabic at 320, 390, 768 and 1280 px',layout)
    def touch_targets():
        go('#knowledge/dhikr/all');dk();g.wait_for_selector('#dk .dk-row')
        s=g.evaluate("()=>[...document.querySelectorAll('#dk .dk-row .dk-cw,#dk .dk-row .dk-fav,#dk .dk-row .kn-main')].slice(0,9).map(e=>{const b=e.getBoundingClientRect();return Math.min(b.width,b.height)})");assert min(s)>=43,s
        r=g.evaluate("()=>{const o=document.querySelector('.dk-row'),a=o.querySelector('.dk-cw').getBoundingClientRect(),m=o.querySelector('.kn-main').getBoundingClientRect();return a.right<=m.left+0.5}");assert r,'checkbox overlaps title'
    check('Row controls are at least 44px and do not overlap the title',touch_targets)
    def themes():
        for th in('ivory','olive','emerald'):
            go('#settings');g.click(f'#theme-{th}');g.wait_for_timeout(300);go('#knowledge/dhikr/dk-2');g.wait_for_selector('.dk-ar')
            assert g.get_attribute('html','data-theme')==th
            col=g.evaluate("()=>getComputedStyle(document.querySelector('.dk-ar')).color");assert col!='rgba(0, 0, 0, 0)'
    check('All three themes render the detail page',themes)

    # ---------- OFFLINE ----------
    def offline():
        go('#home');g.evaluate("()=>navigator.serviceWorker.ready.then(()=>1)");g.wait_for_timeout(1500);g.reload();g.wait_for_timeout(800)
        go('#knowledge/dhikr');dk();g.wait_for_timeout(800)
        c.set_offline(True)
        try:
            g.goto(URL+'#knowledge/dhikr/all');g.reload();dk();g.wait_for_selector('#dk .dk-row',timeout=8000);assert rows()==60
            type_q('resurrection');assert 'dk-2' in ids(),'offline search'
            g.goto(URL+'#knowledge/dhikr/dk-2');g.reload();g.wait_for_selector('.dk-ar',timeout=8000);assert g.evaluate("()=>document.fonts.check('24px AR','\u0628')"),'font offline'
        finally:c.set_offline(False)
    check('Offline: library, search and detail (data + Arabic font) work with the network off',offline)
    def no_runtime_api():
        bad=[u for u in reqs if 'githubusercontent' in u or 'github.com' in u or 'deenone' in u.lower() and not u.startswith(URL)]
        assert not bad,bad[:3]
        assert any(u.endswith('data/deenone-duas.json') for u in reqs),'local dataset was never requested'
    check('Runtime never calls the DeenOne/GitHub API; data comes from the bundled local file',no_runtime_api)
    def console_clean():
        bad=[e for e in errs if 'cdn/manifest.json' not in e and 'ERR_NAME_NOT_RESOLVED' not in e and 'Failed to load resource' not in e]
        assert not bad,bad[:4]
    check('No page errors or unexpected console errors (only the known Quran CDN lookup)',console_clean)
    b.close()
w=max(len(k) for k in res)
for k,v in res.items():print(k.ljust(w),v)
ok=sum(v=='PASS' for v in res.values());print(f'\n{ok} of {len(res)} pass');sys.exit(0 if ok==len(res) else 1)
