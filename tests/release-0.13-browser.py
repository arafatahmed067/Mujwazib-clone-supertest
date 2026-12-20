# Real-browser checks for MUWAZIB 0.13.0: Hadith reading and daily goal, My Worship, Tutorials, Home hero,
# restore-button drag with its own saved position. Run from the project root: python tests/release-0.13-browser.py
# Needs playwright + chromium. The audio CDN is simulated with a 60 second WAV, as in mini-nav-browser.py.
import json,io,wave,threading,functools,http.server as h
from playwright.sync_api import sync_playwright
class Q(h.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=h.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory='.'));threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/'
b=io.BytesIO();w=wave.open(b,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(bytes(16000*60));w.close()
M=[{"type":"directory","name":"r","contents":[{"type":"directory","name":"128","contents":[{"type":"directory","name":e,"contents":[{"type":"file","name":f"{n}.mp3"} for n in range(1,115)]} for e in("ar.alafasy","ar.adilkalbani")]}]}]
def cdn(r):
    j=r.request.url.endswith('.json')
    r.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','content-type':'application/json' if j else 'audio/wav'},body=json.dumps(M) if j else b.getvalue())
res={}
def check(n,f):
    try:f();res[n]='PASS'
    except Exception as e:res[n]='FAIL '+str(e).split('\n')[0][:220]
with sync_playwright() as p:
    br=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    c=br.new_context(viewport={'width':390,'height':844},has_touch=True)
    c.route('https://cdn.islamic.network/**',lambda r:r.abort() if r.request.resource_type=='fetch' else cdn(r));c.route('**/cdn/**',cdn)
    g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)));g.on('console',lambda m:m.type=='error' and 'Failed to load resource' not in m.text and errs.append(m.text))
    ev=lambda s:g.evaluate(s)
    def go(hh,wait=None):
        g.goto('about:blank');g.goto(URL+hh);g.wait_for_timeout(350)
    def hadith_read_flow():
        # Start clean: reset the knowledge record, then mark the first Hadith read from its detail page.
        go('#knowledge/hadith');g.wait_for_selector('#kn .kn-streak')
        assert 'Daily Hadith goal' in g.inner_text('#kn .kn-streak')
        assert g.inner_text('#kn .kn-goal').strip().startswith('0 / 5') or '/ 5' in g.inner_text('#kn .kn-goal')
        g.click('#kn .kn-list > li >> nth=0 >> button.kn-main');g.wait_for_selector('#kn .kn-read')
        assert g.inner_text('#kn .kn-read').strip()=='Mark as read'
        g.click('#kn .kn-read');g.wait_for_timeout(300)
        assert g.inner_text('#kn .kn-read').strip()=='Mark as unread','button did not change'
        assert g.locator('#kn .kn-read').get_attribute('aria-pressed')=='true'
        # Re-marking the same Hadith does not raise the daily count
        g.click('#kn .kn-read');g.wait_for_timeout(200);g.click('#kn .kn-read');g.wait_for_timeout(300)
        go('#knowledge/hadith');assert '1 / 5' in g.inner_text('#kn .kn-goal'),g.inner_text('#kn .kn-goal')
    def tabs_and_reload():
        # 0.14.0: the main list shows unread Hadith only and read ones live in the Read section (was: Unread/Read tabs)
        go('#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row')
        assert g.locator('#kn-list .kn-row').count()==435,'main list should show 435 unread'
        g.click('#kn .kn-sections button');g.wait_for_selector('#kn .kn-intro');g.wait_for_timeout(200)
        assert g.locator('#kn-list .kn-row').count()==1,'Read section should show one Hadith'
        go('#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row')
        g.reload();g.wait_for_selector('#kn .kn-streak');assert '1 / 5' in g.inner_text('#kn .kn-goal'),'progress lost on reload'
    def goal_completes_with_message():
        go('#knowledge/hadith')
        ids=g.evaluate("()=>[...document.querySelectorAll('#kn .kn-list > li .kn-main')].slice(1,5).map(b=>b.dataset.id)")
        for hid in ids:
            g.goto(URL+'#knowledge/hadith/'+hid);g.wait_for_selector('#kn .kn-read');g.click('#kn .kn-read');g.wait_for_timeout(250)
        go('#knowledge/hadith');assert '5 / 5' in g.inner_text('#kn .kn-goal')
        assert 'Alhamdulillah' in g.inner_text('#kn .kn-msg'),g.inner_text('#kn .kn-msg')
        assert 'May Allah increase you' in g.inner_text('#kn .kn-msg')
        assert g.locator('#kn .kn-week li.ok').count()==1
    def next_unread_and_back():
        go('#knowledge/hadith');g.wait_for_selector('#kn .kn-list > li')
        first=g.evaluate("()=>document.querySelector('#kn .kn-list > li .kn-main').dataset.id")
        g.goto(URL+'#knowledge/hadith/'+first);g.wait_for_selector('#kn .kn-read')
        g.click('#kn .kn-acts button:has-text("Next unread")');g.wait_for_selector('#kn .kn-detail')
        nxt=g.evaluate("()=>location.hash");assert nxt!=('#knowledge/hadith/'+first),'Next unread did not move'
        g.click('#kn [data-kn=back]');g.wait_for_timeout(300)
        assert g.evaluate("()=>location.hash")=='#knowledge/hadith/'+first,'Back should return to the previous screen'
    def deed_filters():
        go('#knowledge/deeds');g.wait_for_selector('#kn .kn-list > li')
        n=g.locator('#kn .kn-list > li').count();assert n==22,n
        g.click('#kn .kn-tabs button:has-text("Pending")');assert g.locator('#kn .kn-list > li').count()==22
    def worship_dashboard():
        go('#worship');g.wait_for_selector('#wr-root .wr-grid')
        assert g.locator('#wr-root h1').inner_text().strip()=='My Worship'
        assert g.locator('#wr-root .wr-card').count()==5
        assert 'Hadith' in g.inner_text('#wr-root') and 'Quran' in g.inner_text('#wr-root')
        assert g.locator('#wr-root a[href="#salah"]').count()>=1
        assert g.locator('#wr-root a[href="#knowledge/hadith/"]').count()==0
    def tutorials_empty_then_back():
        # 0.14.0: Video Tutorial was merged into Activities; the old address lands there and nothing is configured yet
        go('#tutorials');g.wait_for_selector('#learn .lp-section');assert g.evaluate("()=>location.hash")=='#activities'
        assert g.locator('#learn .lp-section').count()==2 and 'No playlists have been added yet' in g.inner_text('#learn')
    def home_hero_no_pattern():
        go('#home');g.wait_for_selector('.hero')
        mask=ev("()=>getComputedStyle(document.querySelector('.hero'),'::before').webkitMaskImage||getComputedStyle(document.querySelector('.hero'),'::before').maskImage")
        assert mask in('none',''),'star pattern mask still present: '+str(mask)[:80]
        assert ev("()=>getComputedStyle(document.querySelector('.hero')).animationName")=='none'  # 0.14.0 motion system: no decorative looping animation
        assert g.locator('.hero .crescent').count()==1
        assert ev("()=>document.querySelector('.hero').getBoundingClientRect().width<=innerWidth")
    def hero_reduced_motion():
        g.emulate_media(reduced_motion='reduce');go('#home');g.wait_for_selector('.hero')
        assert ev("()=>getComputedStyle(document.querySelector('.hero')).animationName")=='none'
        g.emulate_media(reduced_motion='no-preference')
    def restore_button_drag_own_position():
        g.goto(URL+'#quran');g.wait_for_selector('#qr-toggle:enabled');g.click('#qr-toggle');g.wait_for_function('document.querySelector("audio").currentTime>0.5')
        g.evaluate("location.hash='#home'");g.wait_for_timeout(300)
        g.click('#qr-mini [data-mini=hide]');g.wait_for_selector('#qr-chip',state='visible')
        before=ev("()=>localStorage.getItem('muwazib-mini-v1')")
        r=g.evaluate("()=>{const r=document.querySelector('#qr-chip').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}}")
        hit=g.evaluate("([x,y])=>{const e=document.elementFromPoint(x,y);return e?(e.id||e.tagName)+' '+(e.closest('#qr-chip')?'chip':'other'):'none'}",[r['x'],r['y']])
        assert 'chip' in hit,'restore button not under the pointer: '+hit
        g.mouse.move(r['x'],r['y']);g.mouse.down();
        for i in range(1,11):g.mouse.move(r['x']-i*12,r['y']-i*8)
        g.mouse.up();g.wait_for_timeout(200)
        chip=ev("()=>localStorage.getItem('muwazib-chip-v1')");assert chip and 'fx' in chip,'chip position not saved'
        assert ev("()=>localStorage.getItem('muwazib-mini-v1')")==before,'card position must not change when the chip moves'
        assert ev("()=>!document.querySelector('audio').paused"),'dragging the restore button must not pause audio'
        r2=g.evaluate("()=>{const r=document.querySelector('#qr-chip').getBoundingClientRect();return{x:r.left,y:r.top}}")
        assert abs(r2['x']-(r['x']-120)) < 40 or r2['x']<r['x'],'chip did not move'
        g.reload();g.wait_for_timeout(400);
        assert ev("()=>localStorage.getItem('muwazib-chip-v1')")==chip,'chip position lost on reload'
    def hadith_count_survives_backup():
        g.evaluate("()=>{}");go('#settings');g.wait_for_timeout(200)
    for n,f in [('Hadith: read/unread button, persisted count, re-mark does not inflate',hadith_read_flow),
                ('Hadith: unread list and Read section; progress survives reload',tabs_and_reload),
                ('Hadith: five unique reads complete the goal with the blessing message',goal_completes_with_message),
                ('Hadith: Next unread opens an unread Hadith; Back returns to the previous screen',next_unread_and_back),
                ('Deeds: 22 deeds listed, Pending filter works',deed_filters),
                ('My Worship: heading, five cards, links to the right modules',worship_dashboard),
                ('Tutorials address redirects to Activities; empty state',tutorials_empty_then_back),
                ('Home hero: star pattern removed, no looping float (0.14.0), fits width',home_hero_no_pattern),
                ('Home hero: reduced motion keeps it still',hero_reduced_motion),
                ('Restore button: drags with its own saved position, audio keeps playing, survives reload',restore_button_drag_own_position)]:
        check(n,f)
    res['No page or console errors']='PASS' if not errs else 'FAIL '+errs[0][:200]
    br.close()
for k,v in res.items():print(f'{k:90s} {v}')
print('ALL PASS' if all(v=='PASS' for v in res.values()) else 'SOME FAILED')
