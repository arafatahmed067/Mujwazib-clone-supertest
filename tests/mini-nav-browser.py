# Real-browser checks for the floating Quran mini player and Knowledge navigation (0.12.0).
# Run from the project root: python tests/mini-nav-browser.py   (needs playwright + chromium)
# The audio CDN is simulated with a 60 second WAV. Touch drag uses Chrome DevTools touch events (emulation, not a physical phone).
import json,io,wave,threading,functools,http.server as h,sys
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
    except Exception as e:res[n]='FAIL '+str(e).split('\n')[0][:200]
HOOK="window.__ms={};const _s=navigator.mediaSession&&navigator.mediaSession.setActionHandler.bind(navigator.mediaSession);if(_s)navigator.mediaSession.setActionHandler=(a,f)=>{window.__ms[a]=f;return _s(a,f)}"
with sync_playwright() as p:
    br=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    c=br.new_context(viewport={'width':390,'height':780},has_touch=True);c.add_init_script(HOOK)
    c.route('https://cdn.islamic.network/**',lambda r:r.abort() if r.request.resource_type=='fetch' else cdn(r));c.route('**/cdn/**',cdn)
    g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
    ev=lambda s:g.evaluate(s)
    A='document.querySelector("audio")'
    def rect(sel):return g.evaluate('s=>{const r=document.querySelector(s).getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height,r:r.right,b:r.bottom}}',sel)
    def inside(sel):
        r=rect(sel);vw,vh=ev('[innerWidth,innerHeight]');assert r['x']>=-.5 and r['y']>=-.5 and r['r']<=vw+.5 and r['b']<=vh+.5,f'{sel} outside viewport {r} {vw}x{vh}'
    def start():
        g.goto(URL+'#quran');g.wait_for_selector('#qr-toggle:enabled');g.click('#qr-toggle');g.wait_for_function(f'{A}.currentTime>0.5')
    def go(hh):g.evaluate(f'location.hash="{hh}"');g.wait_for_timeout(250)
    # ---------- Task A ----------
    def bg_everywhere():
        start();assert not g.is_visible('#qr-mini'),'mini must be hidden on the Quran screen'
        for r in['knowledge','dhikr','salah','settings','home','explore']:
            go(r);assert ev(f'!{A}.paused'),f'audio paused on #{r}';assert g.is_visible('#qr-mini'),f'mini not shown on #{r}'
        t=ev(f'{A}.currentTime');g.wait_for_timeout(1200);assert ev(f'{A}.currentTime')>t,'time not advancing'
        assert ev('document.querySelectorAll("audio").length')==1,'duplicate audio elements'
    check('Audio keeps playing across sections incl. Home; one audio element',bg_everywhere)
    def hide_restore():
        t=ev(f'{A}.currentTime');g.click('[data-mini=hide]');g.wait_for_timeout(200)
        assert not g.is_visible('#qr-mini') and g.is_visible('#qr-chip'),'chip not shown'
        assert ev(f'!{A}.paused') and ev(f'{A}.currentTime')>=t,'hide changed playback'
        inside('#qr-chip');src=ev(f'{A}.src');g.click('#qr-chip');g.wait_for_timeout(200)
        assert g.is_visible('#qr-mini') and not g.is_visible('#qr-chip');assert ev(f'{A}.src')==src and ev(f'{A}.currentTime')>=t,'restore restarted audio'
        assert ev('document.querySelectorAll("audio").length')==1
    check('Hide keeps audio, chip restores without restarting',hide_restore)
    def mouse_drag():
        r0=rect('#qr-mini');g.mouse.move(r0['x']+14,r0['y']+22);g.mouse.down();g.mouse.move(r0['x']-100,r0['y']-300,steps=8);g.mouse.up();g.wait_for_timeout(350)
        r1=rect('#qr-mini');assert abs(r1['y']-r0['y'])>50,f'did not move {r0} {r1}';inside('#qr-mini');assert ev('location.hash')=='#explore','drag navigated away'
        assert ev('!document.querySelector("audio").paused'),'drag paused audio'
    check('Mouse drag moves the player, stays in viewport, no click fired',mouse_drag)
    def drag_info_no_nav():
        r=rect('#qr-mini');h0=ev('location.hash');g.mouse.move(r['x']+80,r['y']+16);g.mouse.down();g.mouse.move(r['x']+20,r['y']+90,steps=6);g.mouse.up();g.wait_for_timeout(300)
        assert ev('location.hash')==h0,'dragging the title opened the Quran page'
        r=rect('#qr-mini');g.mouse.click(r['x']+80,r['y']+16);g.wait_for_timeout(400);assert ev('location.hash')=='#quran','plain click on title should open Quran'
    check('Dragging the title does not navigate; a plain click opens Quran',drag_info_no_nav)
    def persist_pos():
        go('home');s=ev('localStorage.getItem("muwazib-mini-v1")');assert s and 'fx' in s,s
        a=rect('#qr-mini');go('salah');go('knowledge');b2=rect('#qr-mini');assert abs(a['x']-b2['x'])<2 and abs(a['y']-b2['y'])<2,'position not kept across navigation'
        g.reload();g.wait_for_timeout(600);go('home')
        ev(f'{A}.paused');
    check('Position saved and kept across navigation',persist_pos)
    def touch_drag():
        start();go('home');cd=c.new_cdp_session(g);r=rect('#qr-mini');x,y=r['x']+14,r['y']+22
        cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
        for i in range(1,9):cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x-12*i,'y':y-40*i}]})
        cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});g.wait_for_timeout(400)
        r2=rect('#qr-mini');assert r2['y']<r['y']-60,f'touch drag did not move {r} {r2}';inside('#qr-mini');assert ev('scrollY')==0
    check('Touch drag (DevTools touch emulation) moves the player',touch_drag)
    def bounds_and_resize():
        r=rect('#qr-mini');g.mouse.move(r['x']+14,r['y']+22);g.mouse.down();g.mouse.move(-500,5000,steps=6);g.mouse.up();g.wait_for_timeout(350)
        inside('#qr-mini');nb=rect('#nav');assert rect('#qr-mini')['b']<=nb['y']+1,'player overlaps the bottom navigation'
        g.set_viewport_size({'width':320,'height':520});g.wait_for_timeout(400);inside('#qr-mini')
        g.set_viewport_size({'width':1100,'height':700});g.wait_for_timeout(400);inside('#qr-mini');n=rect('#nav');assert rect('#qr-mini')['x']>=n['r']-1,'player over desktop sidebar'
        g.set_viewport_size({'width':390,'height':780});g.wait_for_timeout(300)
    check('Constrained to viewport, clear of navigation, re-clamped on resize',bounds_and_resize)
    def invalid_saved():
        for bad in['"garbage"','{"fx":"a","fy":null}','{"fx":9e99,"fy":-5}','null','[1,2]']:
            g.evaluate('v=>localStorage.setItem("muwazib-mini-v1",v)',bad);g.reload();g.wait_for_selector('#nav a[href="#settings"]');start();go('home');inside('#qr-mini')
        assert not errs,errs
    check('Invalid saved positions are handled safely',invalid_saved)
    def prev_next():
        g.goto(URL+'#quran');g.wait_for_selector('#qr-toggle:enabled');g.click('#qr-s-5');g.wait_for_function(f'{A}.currentTime>0.3')
        ed=ev(f'{A}.src').split('/')[-2];go('home');g.click('[data-mini=next]');g.wait_for_function(f'{A}.src.endsWith("/6.mp3")&&!{A}.paused')
        assert ev(f'{A}.src').split('/')[-2]==ed,'reciter changed';assert 'Al-Maidah' in g.inner_text('#qr-mini .mini-info b') or '6.' in g.inner_text('#qr-mini .mini-info b')
        g.click('[data-mini=prev]');g.click('[data-mini=prev]');g.wait_for_function(f'{A}.src.endsWith("/4.mp3")')
        g.goto(URL+'#quran');g.wait_for_selector('#qr-now');assert g.inner_text('#qr-now').startswith('4.'),'main player not in sync: '+g.inner_text('#qr-now')
        assert ev('document.querySelectorAll("audio").length')==1
    check('Next/Previous keep reciter, play, and sync the main player',prev_next)
    def boundaries():
        g.goto(URL+'#quran');g.wait_for_selector('#qr-s-1');g.click('#qr-s-1');g.wait_for_function(f'{A}.currentTime>0.2');go('home')
        assert g.is_disabled('[data-mini=prev]') and not g.is_disabled('[data-mini=next]')
        g.goto(URL+'#quran');g.wait_for_selector('#qr-search');g.fill('#qr-search','114');g.click('#qr-s-114');g.wait_for_function(f'{A}.currentTime>0.2');go('home')
        assert g.is_disabled('[data-mini=next]') and not g.is_disabled('[data-mini=prev]');g.evaluate('document.querySelector("[data-mini=next]").click()');g.wait_for_timeout(300)
        assert ev(f'{A}.src').endswith('/114.mp3'),'wrapped past 114'
    check('Surah 1 has no Previous, Surah 114 has no Next, no wrap-around',boundaries)
    def play_pause_sync():
        g.click('[data-mini=toggle]');g.wait_for_timeout(300);assert ev(f'{A}.paused');assert 'Play' in g.get_attribute('[data-mini=toggle]','aria-label')
        g.goto(URL+'#quran');g.wait_for_selector('#qr-toggle');assert 'Play' in g.get_attribute('#qr-toggle','aria-label'),'main shows wrong state'
        g.click('#qr-toggle');g.wait_for_timeout(500);go('home');assert 'Pause' in g.get_attribute('[data-mini=toggle]','aria-label') and ev(f'!{A}.paused')
    check('Play/Pause stays in sync both ways',play_pause_sync)
    def media_session():
        n=ev(f'{A}.src');ev('window.__ms.previoustrack()');g.wait_for_timeout(500);assert ev(f'{A}.src')!=n,'previoustrack did nothing'
        ev('window.__ms.nexttrack()');g.wait_for_timeout(500);assert ev(f'{A}.src')==n,'nexttrack did nothing'
        ev('window.__ms.pause()');g.wait_for_timeout(300);assert ev(f'{A}.paused');ev('window.__ms.play()');g.wait_for_timeout(400);assert ev(f'!{A}.paused')
        t=ev('navigator.mediaSession.metadata&&navigator.mediaSession.metadata.title');assert t and t.startswith('114'),t
    check('Media Session handlers share the same engine',media_session)
    def stop_works():
        g.goto(URL+'#quran');g.wait_for_selector('#qr-dlbtn:enabled');g.click('#qr-dlbtn');g.wait_for_selector('#qr-rm');go('home')
        g.click('[data-mini=stop]');g.wait_for_timeout(400)
        assert ev(f'{A}.paused') and ev(f'!{A}.getAttribute("src")'),'audio not unloaded'
        assert not g.is_visible('#qr-mini') and not g.is_visible('#qr-chip'),'mini/chip still visible after Stop'
        g.goto(URL+'#quran');g.wait_for_selector('#qr-rm',timeout=4000);assert g.is_visible('#qr-rm'),'download lost'
        assert ev('document.querySelectorAll("audio").length')==1
        g.click('#qr-toggle');g.wait_for_function(f'{A}.currentTime>0.2');go('home');assert g.is_visible('#qr-mini'),'mini should return after a new play'
    check('Stop stops, hides mini and chip, keeps downloads, new play brings it back',stop_works)
    def hide_then_stop_reset():
        g.click('[data-mini=hide]');assert g.is_visible('#qr-chip');go('quran');assert not g.is_visible('#qr-chip'),'chip visible on the Quran screen';go('home');assert g.is_visible('#qr-chip')
    check('Restore chip hidden on Quran screen, shown elsewhere',hide_then_stop_reset)
    def keyboard():
        g.click('#qr-chip');g.focus('.qr-grip');r=rect('#qr-mini');g.keyboard.press('ArrowUp');g.keyboard.press('ArrowLeft');g.wait_for_timeout(400);r2=rect('#qr-mini')
        assert r2['y']<r['y'] or r2['x']<r['x'],'arrow keys did not move';inside('#qr-mini')
        for l in['stop','hide','prev','next','toggle']:assert g.get_attribute(f'[data-mini={l}]','aria-label'),l
    check('Keyboard move and accessible labels',keyboard)
    def bn_labels():
        g.click('#nav a[href="#settings"] >> visible=true');g.click('#lang-bn');g.wait_for_timeout(500);assert 'আগের' in g.get_attribute('[data-mini=prev]','aria-label');g.click('#lang-en')
    check('Bangla labels on the mini player',bn_labels)
    # ---------- Task B ----------
    g2=c.new_page();e2=[];g2.on('pageerror',lambda e:e2.append(str(e)))
    H=lambda:g2.evaluate('location.hash');L=lambda:g2.evaluate('history.length')
    def at(h,sel=None):
        assert H()==h,f'hash {H()} != {h}'
        if sel:g2.wait_for_selector(sel,timeout=3000)
    def kn(pg):
        pg.click('.areas a[href="#knowledge"]')
    def from_home():
        g2.goto(URL+'#home');g2.wait_for_selector('#nav a[href="#settings"]');kn(g2);g2.wait_for_selector('#kn .kn-cards')
        g2.click('#kn .kn-cards button:has-text("Hadith")');g2.wait_for_selector('#kn .kn-list > li');at('#knowledge/hadith')
        g2.click('#kn .kn-main >> nth=0');g2.wait_for_selector('#kn .kn-detail');assert H().startswith('#knowledge/hadith/hdt-')
    def back_chain(mode):
        for want,sel in[('#knowledge/hadith','#kn .kn-list > li'),('#knowledge','#kn .kn-cards'),('#home','.hero')]:
            g2.go_back() if mode=='browser' else (g2.click('#kn [data-kn=back]') if want!='#home' else g2.go_back())
            g2.wait_for_selector(sel,timeout=3000);at(want)
    def hadith_browser_back():from_home();back_chain('browser')
    check('Home > Knowledge > Hadith > detail, then browser Back x3 (list, Knowledge, Home)',hadith_browser_back)
    def hadith_inapp_back():from_home();back_chain('app')
    check('Same chain with the in-app Back button',hadith_inapp_back)
    def fwd():
        from_home();g2.go_back();g2.wait_for_selector('#kn .kn-list > li');g2.go_forward();g2.wait_for_selector('#kn .kn-detail');assert H().startswith('#knowledge/hadith/hdt-')
        g2.go_back();g2.go_back();g2.go_back();g2.wait_for_selector('.hero');g2.go_forward();g2.wait_for_selector('#kn .kn-cards');at('#knowledge')
    check('Browser Forward restores the matching screen',fwd)
    def android_style():
        from_home();n=L();cd=c.new_cdp_session(g2);cd.send('Page.enable')
        g2.evaluate('history.back()');g2.wait_for_selector('#kn .kn-list > li');at('#knowledge/hadith');assert L()==n,'history length changed on back'
    check('System back (history.back, as Android gesture does) goes to the parent list',android_style)
    def no_dupes():
        g2.goto(URL+'#knowledge');g2.wait_for_selector('#kn .kn-cards');n=L()
        for i in range(3):
            g2.click('#kn .kn-cards button:has-text("Hadith")');g2.wait_for_selector('#kn .kn-list > li');g2.go_back();g2.wait_for_selector('#kn .kn-cards')
        assert L()==n+1,f'history grew: {n} -> {L()}'
        g2.click('#kn .kn-cards button:has-text("Hadith")');g2.wait_for_selector('#kn .kn-list > li');n=L()
        g2.evaluate('location.hash="knowledge/hadith"');g2.wait_for_timeout(200);assert L()==n and H()=='#knowledge/hadith','same address added an entry'
    check('Repeated open/close and re-opening the same address add no duplicate entries',no_dupes)
    def dhikr_names_deeds():
        g2.goto(URL+'#home');g2.wait_for_selector('#nav a[href="#settings"]');kn(g2);g2.wait_for_selector('#kn .kn-cards')
        for name,sel in[('Dhikr','#kn .kn-note'),('Asma','#kn .kn-names')]:
            g2.click(f'#kn .kn-cards button:has-text("{name}")');g2.wait_for_selector(sel);g2.go_back();g2.wait_for_selector('#kn .kn-cards');at('#knowledge');g2.go_back();g2.wait_for_selector('.hero');g2.go_forward();g2.wait_for_selector('#kn .kn-cards')
        g2.click('#kn .kn-cards button:has-text("Beneficial")');g2.wait_for_selector('#kn .kn-list > li');g2.click('#kn .kn-main >> nth=0');g2.wait_for_selector('#kn .kn-detail');assert H().startswith('#knowledge/deeds/')
        g2.go_back();g2.wait_for_selector('#kn .kn-list > li');at('#knowledge/deeds');g2.go_back();g2.wait_for_selector('#kn .kn-cards');at('#knowledge')
    check('Dhikr, Names and Deeds (list + detail) walk back correctly',dhikr_names_deeds)
    def deed_to_hadith_ref():
        g2.goto(URL+'#knowledge/deeds');g2.wait_for_selector('#kn .kn-list > li');g2.click('#kn .kn-main >> nth=0');g2.wait_for_selector('#kn .kn-detail');d=H()
        g2.click('#kn .kn-seesrc');g2.wait_for_selector('#kn blockquote');assert H().startswith('#knowledge/hadith/hdt-')
        g2.click('#kn [data-kn=back]');g2.wait_for_selector('#kn .kn-seesrc');at(d)
    check('Deed > referenced Hadith: Back returns to that deed',deed_to_hadith_ref)
    def refresh_direct():
        g2.goto(URL+'#knowledge/hadith');g2.wait_for_selector('#kn .kn-list > li');g2.click('#kn .kn-main >> nth=0');g2.wait_for_selector('#kn .kn-detail');d=H()
        g2.reload();g2.wait_for_selector('#kn .kn-detail');at(d);g2.go_back();g2.wait_for_selector('#kn .kn-list > li');at('#knowledge/hadith')
        g2.goto(URL+'#knowledge/hadith/hdt-4560');g2.wait_for_selector('#kn .kn-detail');g2.click('#kn [data-kn=back]');g2.wait_for_selector('#kn .kn-list > li');at('#knowledge/hadith')
        g2.goto(URL+'#knowledge/bogus/zzz');g2.wait_for_selector('#kn .kn-cards');at('#knowledge')
        g2.goto(URL+'#knowledge');g2.wait_for_selector('#kn .kn-cards')
    check('Direct links and refresh keep the screen; bad links fall back to landing',refresh_direct)
    def state_kept():
        g2.goto(URL+'#knowledge/hadith');g2.wait_for_selector('#kn #kn-q');g2.fill('#kn-q','intention');g2.wait_for_timeout(200);n=g2.locator('#kn .kn-list > li').count();assert 0<n<123
        g2.click('#kn .kn-main >> nth=0');g2.wait_for_selector('#kn .kn-detail');g2.click('#kn .kn-seg button:has-text("বাংলা")');g2.go_back();g2.wait_for_selector('#kn .kn-list > li')
        assert g2.input_value('#kn-q')=='intention' and g2.locator('#kn .kn-list > li').count()==n,'search lost'
        g2.fill('#kn-q','');g2.wait_for_timeout(200);g2.evaluate('scrollTo(0,900)');g2.wait_for_timeout(200);y=g2.evaluate('scrollY');assert y>300
        g2.click('#kn .kn-main >> nth=8') if False else g2.evaluate('document.querySelectorAll("#kn .kn-main")[12].click()');g2.wait_for_selector('#kn .kn-detail');assert g2.evaluate('scrollY')<50
        assert 'বাংলা' in g2.inner_text('#kn .kn-seg button[aria-pressed=true]') or g2.get_attribute('#kn blockquote','lang')=='bn','reader language reset'
        g2.go_back();g2.wait_for_selector('#kn .kn-list > li');g2.wait_for_timeout(300);assert abs(g2.evaluate('scrollY')-y)<40,f'scroll not restored {g2.evaluate("scrollY")} vs {y}'
    check('Search, reader language and scroll position kept after returning from a detail',state_kept)
    def reopen_fresh():
        g2.goto(URL+'#knowledge/names');g2.wait_for_selector('#kn .kn-names');g2.click('#nav a[href="#home"] >> visible=true');g2.wait_for_selector('.hero');kn(g2);g2.wait_for_selector('#kn .kn-cards');at('#knowledge')
    check('Reopening Knowledge from the menu shows the landing page, not a stale subpage',reopen_fresh)
    def nav_from_inside():
        g2.goto(URL+'#knowledge/deeds');g2.wait_for_selector('#kn .kn-list > li');g2.evaluate('location.hash="knowledge"');g2.wait_for_selector('#kn .kn-cards');at('#knowledge')
        g2.go_back();g2.wait_for_selector('#kn .kn-list > li');at('#knowledge/deeds')
    check('Tapping Knowledge in the menu from a subpage goes to landing; Back returns',nav_from_inside)
    check('No page errors',lambda:(None if not errs and not e2 else (_ for _ in()).throw(Exception(str(errs+e2)))))
    br.close()
w=max(len(k) for k in res)
for k,v in res.items():print(k.ljust(w),v)
sys.exit(1 if any(v!='PASS' for v in res.values()) else 0)
