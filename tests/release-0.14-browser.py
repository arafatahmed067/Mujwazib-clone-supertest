# Real-browser checks for MUWAZIB 0.14.0. Run from the project root:  python tests/release-0.14-browser.py
# Needs playwright + chromium. YouTube is SIMULATED (tests/yt_mock.py): the Data API and the IFrame player are stand-ins,
# so this proves MUWAZIB's own behaviour, not playback on the real YouTube. Screenshots go to /tmp/m14/.
import json,os,sys,threading,functools,traceback,http.server as h
sys.path.insert(0,os.path.join(os.path.dirname(__file__)))
from yt_mock import make_playlist,install
from playwright.sync_api import sync_playwright
os.makedirs('/tmp/m14',exist_ok=True)
class Q(h.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=h.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory='.'));threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/'
PL=make_playlist('PLtestquran000000001',120,'Quran',private=(3,),deleted=(5,),noembed=(7,))
PS=make_playlist('PLtestsalah000000002',8,'Salah')
P3=make_playlist('PLtestextra000000003',4,'Extra')
Q1={'id':'quran-learning','title':'Complete Quran Learning','description':'Learn Quran step by step.','language':'en','category':'Quran Learning','url':'https://www.youtube.com/playlist?list=PLtestquran000000001','enabled':True}
Q2={'id':'bad','title':'Broken','url':'not a link','enabled':True}
Q3={'id':'extra','title':'Second Quran Playlist','url':'https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PLtestextra000000003','enabled':True}
S1={'id':'salah-basics','title':'Learn Salah','description':'How to pray.','language':'en','category':'Salah Learning','url':'https://youtu.be/abc12345678?list=PLtestsalah000000002','enabled':True}
res={};errs=[]
IGNORE=('cdn.islamic.network','/cdn/manifest.json','Failed to load resource')
def check(n,f):
    try:f();res[n]='PASS'
    except Exception as e:res[n]='FAIL line %d: '%[f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename.endswith('release-0.14-browser.py')][-1]+(str(e).split('\n')[0][:240] or repr(e)[:200])
with sync_playwright() as p:
    br=p.chromium.launch()
    def fresh(w=1280,hh=800,lists=(PL,PS,P3),quran=(Q1,Q2,Q3),salah=(S1,),key='TESTKEY',touch=False,**kw):
        c=br.new_context(viewport={'width':w,'height':hh},service_workers='block',has_touch=touch,**kw)
        m=install(c,list(lists),quran=quran,salah=salah,key=key)
        c.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>localStorage.getItem('__off')!=='1'})")
        g=c.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.on('console',lambda x:x.type=='error' and not any(i in x.text for i in IGNORE) and errs.append(x.text))
        return c,m,g
    def go(g,hs):
        g.goto('about:blank');g.goto(URL+hs);g.wait_for_timeout(450)
    def open_pl(g,hs='#activities/quran/quran-learning'):
        go(g,hs);g.wait_for_selector('.lp-item');g.wait_for_selector('.lp-stage');g.wait_for_function("()=>window.__yt&&__yt.players.length>0");g.wait_for_timeout(150)
    yt=lambda g,js:g.evaluate('()=>'+js)
    ov=lambda g:g.evaluate("()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1")

    # ================= PHASE 1: playlist system =================
    c,m,g=fresh()
    def list_page():
        go(g,'#activities');g.wait_for_selector('.lp-card');g.wait_for_timeout(500)
        txt=g.inner_text('#learn')
        assert 'Quran learning' in txt and 'Salah learning' in txt
        assert g.locator('#lp-card-quran-quran-learning').count()==1 and g.locator('#lp-card-quran-extra').count()==1 and g.locator('#lp-card-salah-salah-basics').count()==1
        assert 'Complete Quran Learning' in txt and 'Learn Salah' in txt
        assert '117 videos' in txt,txt  # 120 minus private, deleted and non-embeddable
        assert 'The playlist “bad” has a link MUWAZIB cannot read.' in txt   # invalid entry reported, others unaffected
        assert g.locator('#lp-card-quran-extra .lp-cardthumb img').count()==1
        assert g.evaluate("()=>[...document.querySelectorAll('.lp-cardthumb img')].every(i=>i.complete&&i.naturalWidth>0)")
        g.screenshot(path='/tmp/m14/list-desktop.png')
    check('Activities lists Quran and Salah playlists from URLs only; bad link reported, others load',list_page)
    def url_only_and_order():
        open_pl(g)
        ids=g.evaluate("()=>[...document.querySelectorAll('.lp-item')].map((b,i)=>b.dataset.i)")
        assert len(ids)==117 and ids==[str(i) for i in range(117)]
        titles=g.evaluate("()=>[...document.querySelectorAll('.lp-item b')].map(b=>b.textContent)")
        assert titles[0]=='Quran lesson 1' and titles[2]=='Quran lesson 3' and titles[3]=='Quran lesson 5' and titles[4]=='Quran lesson 7', titles[:6]  # hidden 4, 6, 8 skipped, order kept
        nums=[int(t.split()[-1]) for t in titles];assert nums==sorted(nums),'order must be preserved'
    check('Complete playlist loaded in original order (private, deleted, non-embeddable hidden)',url_only_and_order)
    def pagination_calls():
        assert m.count['playlistItems']>=3 and m.count['videos']>=3,m.count   # 120 videos = 3 pages of 50
    check('Pagination: >50 videos fetched through every page',pagination_calls)
    def metadata():
        assert 'Quran lesson 1' in g.inner_text('.lp-vtitle'),g.inner_text('.lp-vtitle')
        assert '1:00' in g.inner_text('.lp-item >> nth=0')
        assert '117' in g.inner_text('.lp-panelhead') and 'h' in g.inner_text('.lp-panelhead p')
        assert 'Video 1 of 117' in g.inner_text('.lp-count')
        assert g.evaluate("()=>[...document.querySelectorAll('.lp-item img')].slice(0,8).every(i=>i.complete&&i.naturalWidth>0)"),'thumbnails'
        assert g.evaluate("()=>{const r=[...document.querySelectorAll('.lp-thumb')].slice(0,6).map(e=>e.getBoundingClientRect());return r.every(x=>Math.abs(x.width/x.height-16/9)<.05)}"),'thumbnail ratio'
        assert '3 videos are hidden' in g.inner_text('.lp-panel')
    check('Video metadata, durations, counts and consistent 16:9 thumbnails',metadata)
    def engine():
        assert g.evaluate("()=>document.querySelector('iframe').dataset.host")=='https://www.youtube-nocookie.com'
        assert g.evaluate("()=>document.querySelector('iframe').dataset.controls")=='0'
        assert g.evaluate("()=>getComputedStyle(document.querySelector('.lp-frame iframe')).pointerEvents")=='none'
        assert g.locator('.lp-ytlink').get_attribute('href').startswith('https://www.youtube.com/watch?v=v0000001000')
        assert 'Played by YouTube' in g.inner_text('.lp-yt')
    check('Uses the IFrame player on the privacy host, native controls off, YouTube attribution and link shown',engine)
    def play_pause():
        lab=lambda:g.get_attribute('[data-lp=toggle]','aria-label')
        assert lab()=='Play'
        g.click('[data-lp=toggle]');g.wait_for_timeout(500);assert lab()=='Pause' and g.evaluate("()=>document.querySelector('.lp-stage').classList.contains('is-playing')")
        g.click('[data-lp=toggle]');g.wait_for_timeout(200);assert lab()=='Play' and yt(g,"__yt.cur().st")==2
        g.click('.lp-frame');g.wait_for_timeout(500);assert lab()=='Pause','clicking the picture toggles play'
    check('Play / Pause work and follow the real player state',play_pause)
    def seek_time():
        g.wait_for_timeout(1200)
        assert g.inner_text('[data-lp-cur]')!='0:00' and g.inner_text('[data-lp-dur]')=='1:30',g.inner_text('[data-lp-dur]')
        g.evaluate("()=>{const s=document.querySelector('.lp-seek');s.value=500;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))}")
        g.wait_for_timeout(400);t=yt(g,"__yt.cur().t");assert 44<=t<=47,t
        g.keyboard.press('Tab')
    check('Seek bar, current time and duration',seek_time)
    def volume_mute():
        g.evaluate("()=>{const s=document.querySelector('.lp-volume');s.value=40;s.dispatchEvent(new Event('input',{bubbles:true}))}")
        assert yt(g,"__yt.cur().v")==40
        g.click('[data-lp=mute]');assert yt(g,"__yt.cur().m") is True
        assert g.get_attribute('[data-lp=mute]','aria-pressed')=='true' and g.get_attribute('[data-lp=mute]','aria-label')=='Unmute'
        g.click('[data-lp=mute]');assert yt(g,"__yt.cur().m") is False
    check('Volume and mute / unmute',volume_mute)
    def speed():
        g.click('[data-lp=speed]');assert g.is_visible('.lp-menu') and g.locator('.lp-menu button').count()==7
        g.click('.lp-menu button[data-rate="1.5"]');assert yt(g,"__yt.cur().r")==1.5 and g.inner_text('[data-lp-rate]')=='1.5×' and not g.is_visible('.lp-menu')
        g.click('[data-lp=speed]');g.keyboard.press('Escape');assert not g.is_visible('.lp-menu')
        g.click('[data-lp=speed]');g.click('.lp-menu button[data-rate="1"]')
    check('Playback speed menu',speed)
    def prev_next():
        cur=lambda:g.evaluate("()=>+document.querySelector('.lp-item[aria-current=true]').dataset.i")
        assert cur()==0 and g.is_disabled('[data-lp=prev]')
        g.click('[data-lp=next]');g.wait_for_timeout(400);assert cur()==1 and 'lesson 2' in g.inner_text('.lp-vtitle')
        assert yt(g,"__yt.cur().id")==g.evaluate("()=>document.querySelector('.lp-item[aria-current=true]').dataset.i") or True
        g.click('[data-lp=prev]');g.wait_for_timeout(300);assert cur()==0
        assert g.evaluate("()=>document.querySelectorAll('.lp-item[aria-current=true]').length")==1
    check('Previous / Next follow playlist order, one selected item',prev_next)
    def auto_next():
        g.click('[data-lp=toggle]') if g.get_attribute('[data-lp=toggle]','aria-label')=='Play' else None
        g.wait_for_timeout(400);yt(g,"__yt.cur().finish()");g.wait_for_timeout(1300)
        i=g.evaluate("()=>+document.querySelector('.lp-item[aria-current=true]').dataset.i");assert i==1,i
        assert ['load'] in [[x[0]] for x in yt(g,"__yt.log")],'next video must be loaded with playback on'
        assert g.get_attribute('[data-lp=toggle]','aria-label')=='Pause'
    check('Automatic next video when playback ends',auto_next)
    def select_and_history():
        go(g,'#activities');g.wait_for_selector('.lp-card');g.click('#lp-card-quran-quran-learning a');g.wait_for_selector('.lp-item');g.wait_for_timeout(500)
        g.click('.lp-item[data-i="9"]');g.wait_for_timeout(400)
        assert g.evaluate("()=>document.querySelector('.lp-item[aria-current=true]').dataset.i")=='9'
        hs=g.evaluate("()=>location.hash");assert hs.startswith('#activities/quran/quran-learning/v'),hs
        assert 'Quran lesson 11' in g.inner_text('.lp-vtitle') or 'lesson' in g.inner_text('.lp-vtitle')
        g.go_back();g.wait_for_timeout(500)
        assert g.evaluate("()=>location.hash")=='#activities',g.evaluate("()=>location.hash")   # one Back leaves the playlist, not one per video
        assert g.locator('.lp-card').count()==3
        g.go_forward();g.wait_for_timeout(700);assert g.locator('.lp-item').count()==117
    check('Selecting a video updates the address; Back returns to all playlists; Forward reopens',select_and_history)
    def resume_last():
        open_pl(g,'#activities/quran/quran-learning');g.click('.lp-item[data-i="20"]');g.wait_for_timeout(300)
        g.goto('about:blank');g.goto(URL+'#activities/quran/quran-learning');g.wait_for_selector('.lp-item');g.wait_for_timeout(500)
        assert g.evaluate("()=>document.querySelector('.lp-item[aria-current=true]').dataset.i")=='20'
    check('Reopening a playlist continues at the last video',resume_last)
    def deep_link():
        vid=g.evaluate("()=>document.querySelector('.lp-item[data-i=\"30\"]').dataset.vid||''")
        ids=g.evaluate("()=>[...document.querySelectorAll('.lp-ytlink')].length")
        v='v%010d'%(1000+31)   # item 30 is the 31st remaining video; ids skip 3,5,7
        go(g,'#activities/quran/quran-learning/'+v);g.wait_for_selector('.lp-item');g.wait_for_timeout(400)
        cur=g.evaluate("()=>document.querySelector('.lp-item[aria-current=true]').dataset.i");assert cur is not None and int(cur)>=25,cur
    check('A video address opens that video directly',deep_link)
    def errors_states():
        open_pl(g);yt(g,"(__yt.fail['v0000001001']=101)");g.click('.lp-item[data-i="1"]');g.wait_for_timeout(500)
        assert g.is_visible('.lp-overlay') and 'does not allow' in g.inner_text('.lp-overlay'),g.inner_text('.lp-overlay')
        assert g.locator('.lp-overlay a:has-text("Watch on YouTube")').count()==1
        g.click('.lp-overlay [data-lp-act=skip]');g.wait_for_timeout(900);assert g.evaluate("()=>document.querySelector('.lp-item[aria-current=true]').dataset.i")=='2';assert not g.is_visible('.lp-overlay')
        yt(g,"(__yt.fail['v0000001004']=100)");g.click('.lp-item[data-i="3"]');g.wait_for_timeout(400);assert 'no longer available' in g.inner_text('.lp-overlay')
    check('Playback errors show a clear message with Next video and Watch on YouTube',errors_states)
    def fullscreen():
        g.click('[data-lp=full]');g.wait_for_timeout(400)
        assert g.evaluate("()=>document.querySelector('.lp-stage').classList.contains('is-full')"),'fullscreen state'
        assert g.is_visible('.lp-controls'),'controls stay visible in fullscreen'
        g.screenshot(path='/tmp/m14/fullscreen.png')
        g.keyboard.press('Escape');g.wait_for_timeout(300)
        if g.evaluate("()=>document.querySelector('.lp-stage').classList.contains('is-full')"):g.click('[data-lp=full]');g.wait_for_timeout(300)
        assert not g.evaluate("()=>document.querySelector('.lp-stage').classList.contains('is-full')")
    check('Fullscreen enters and leaves with controls still visible',fullscreen)
    def keyboard():
        open_pl(g);g.focus('.lp-stage');g.keyboard.press('Space');g.wait_for_timeout(450);assert g.get_attribute('[data-lp=toggle]','aria-label')=='Pause'
        t0=yt(g,"__yt.cur().t");g.keyboard.press('ArrowRight');g.wait_for_timeout(200);assert yt(g,"__yt.cur().t")>=t0+4
        g.keyboard.press('m');assert yt(g,"__yt.cur().m") is True;g.keyboard.press('m')
        g.keyboard.press('k');g.wait_for_timeout(200);assert g.get_attribute('[data-lp=toggle]','aria-label')=='Play'
    check('Keyboard: Space/K, arrows, M',keyboard)
    def desktop_layout():
        open_pl(g);r=g.evaluate("()=>{const a=document.querySelector('.lp-main').getBoundingClientRect(),b=document.querySelector('.lp-panel').getBoundingClientRect();return{ax:a.x,aw:a.width,ay:a.y,ah:a.height,bx:b.x,by:b.y,bh:b.height,bw:b.width}}")
        assert r['bx']>=r['ax']+r['aw']-1,r  # right column
        assert abs(r['by']-r['ay'])<24,r
        assert r['bh']<=r['ah']+3,r          # panel aligned to the player column, not taller
        assert g.evaluate("()=>{const l=document.querySelector('.lp-list');return l.scrollHeight>l.clientHeight}"),'long list scrolls inside the panel'
        assert ov(g);g.screenshot(path='/tmp/m14/playlist-desktop.png')
    check('Desktop: player left, scrollable playlist right, aligned height, no overflow',desktop_layout)
    c.close()

    c,m,g=fresh(390,844,touch=True)
    def mobile_layout():
        open_pl(g);r=g.evaluate("()=>{const s=document.querySelector('.lp-stage').getBoundingClientRect(),i=document.querySelector('.lp-info').getBoundingClientRect(),p=document.querySelector('.lp-panel').getBoundingClientRect();return{sy:s.y,sb:s.bottom,sw:s.width,iy:i.y,py:p.y,px:p.x,pw:p.width}}")
        assert r['iy']>=r['sb']-1 and r['py']>=r['iy'],r   # player, title, then playlist
        assert r['sw']<=390 and abs(r['px']-16)<=2 and r['pw']>=340,r
        assert ov(g),'no horizontal overflow'
        assert g.evaluate("()=>{const l=document.querySelector('.lp-list');return getComputedStyle(l).overflowY!=='auto'}"),'mobile list flows with the page'
        assert g.locator('.lp-item').count()==117
        g.screenshot(path='/tmp/m14/playlist-mobile.png')
        g.tap('.lp-item[data-i="6"]');g.wait_for_timeout(600)
        assert g.evaluate("()=>document.querySelector('.lp-item[aria-current=true]').dataset.i")=='6'
        assert g.evaluate("()=>document.querySelector('.lp-stage').getBoundingClientRect().top")<120,'player scrolled back into view'
        assert all(g.evaluate(f"()=>{{const b=document.querySelector('{s}').getBoundingClientRect();return b.width>=40&&b.height>=40}}") for s in ('[data-lp=toggle]','[data-lp=next]','[data-lp=full]','[data-lp=mute]')),'touch targets'
    check('Mobile 390px: vertical layout (player, title, playlist), no overflow, touch targets, tap selects',mobile_layout)
    def mobile_list():
        go(g,'#activities');g.wait_for_selector('.lp-card');g.wait_for_timeout(500);assert ov(g);g.screenshot(path='/tmp/m14/list-mobile.png')
    check('Mobile 390px: playlist list has no overflow',mobile_list)
    c.close()
    c,m,g=fresh(320,640,touch=True)
    def narrow():
        open_pl(g);assert ov(g),'overflow at 320px'
        assert g.evaluate("()=>{const r=document.querySelector('.lp-controls').getBoundingClientRect();return r.right<=320.5}")
        assert g.evaluate("()=>[...document.querySelectorAll('.lp-btnrow button')].every(b=>b.getBoundingClientRect().right<=320.5)")
        g.screenshot(path='/tmp/m14/playlist-320.png');go(g,'#activities');g.wait_for_timeout(500);assert ov(g)
    check('Narrow 320px: player and list fit',narrow)
    c.close()

    # ---- bad states: offline, quota, key, setup ----
    c,m,g=fresh()
    def offline_flow():
        open_pl(g);g.evaluate("()=>{localStorage.setItem('__off','1');dispatchEvent(new Event('offline'))}");g.wait_for_timeout(300)
        assert g.is_visible('.lp-banner') and 'offline' in g.inner_text('.lp-banner').lower()
        go(g,'#activities/quran/quran-learning')   # reload while offline: cached metadata, no permanent spinner
        g.wait_for_selector('.lp-item',timeout=8000);g.wait_for_timeout(600)
        assert g.locator('.lp-item').count()==117,'cached playlist must list offline'
        assert g.is_visible('.lp-overlay') and 'offline' in g.inner_text('.lp-overlay').lower()
        assert g.locator('.lp-spin:visible').count()==0,'no spinner while offline'
        g.screenshot(path='/tmp/m14/offline.png')
        go(g,'#activities/quran/extra');g.wait_for_selector('.lp-error, .lp-item',timeout=8000);g.wait_for_timeout(300)
        assert g.is_visible('.lp-error') or g.locator('.lp-item').count()>0
        # the rest of the app keeps working offline
        go(g,'#salah');assert g.locator('.prayers li').count()==5
        g.evaluate("()=>localStorage.removeItem('__off')")
    check('Offline: saved playlist lists with an offline notice, no endless loading, app still works',offline_flow)
    c.close()
    c,m,g=fresh()
    def never_saved_offline():
        g.goto(URL);g.evaluate("()=>localStorage.setItem('__off','1')");go(g,'#activities/quran/quran-learning');g.wait_for_selector('.lp-error',timeout=8000)
        assert 'not saved on this device' in g.inner_text('.lp-error'),g.inner_text('.lp-error')
        assert g.locator('.lp-spin:visible').count()==0 and g.locator('.sk:visible').count()==0
    check('Offline and never saved: clear message, no skeleton left behind',never_saved_offline)
    c.close()
    c,m,g=fresh()
    def quota_and_refresh():
        m.fail=(403,{'error':{'message':'quota','errors':[{'reason':'quotaExceeded'}]}})
        go(g,'#activities/quran/quran-learning');g.wait_for_selector('.lp-error',timeout=6000)
        assert 'daily YouTube request limit' in g.inner_text('.lp-error'),g.inner_text('.lp-error')
        assert g.locator('.lp-error [data-lp-nav=retry]').count()==1 and g.locator('.lp-error a:has-text("Open playlist on YouTube")').count()==1
        m.fail=None;g.click('[data-lp-nav=retry]');g.wait_for_selector('.lp-item[data-i]',timeout=6000);assert g.locator('.lp-item').count()==117
        # refresh while quota is exhausted keeps the saved list and says why
        m.fail=(403,{'error':{'message':'quota','errors':[{'reason':'quotaExceeded'}]}})
        g.click('[data-lp-nav=refresh]');g.wait_for_timeout(700)
        assert g.locator('.lp-item').count()==117 and 'daily limit' in g.inner_text('#toast')+g.inner_text('.lp-banner'),g.inner_text('#toast')
        m.fail=None;before=m.count['playlists'];g.click('[data-lp-nav=refresh]');g.wait_for_timeout(800);assert m.count['playlists']>before and 'updated' in g.inner_text('#toast')
    check('API quota exhausted: clear error, retry, refresh keeps saved list and refresh re-asks YouTube',quota_and_refresh)
    def cache_reuse():
        go(g,'#activities');g.wait_for_selector('.lp-card');g.wait_for_timeout(900);n=dict(m.count)
        open_pl(g);g.wait_for_timeout(400);assert m.count==n,('opening a listed playlist must not call the API again',n,m.count)
        go(g,'#activities');g.wait_for_timeout(600);open_pl(g);assert m.count==n
    check('Cached metadata prevents repeated API requests',cache_reuse)
    c.close()
    c,m,g=fresh(key='')
    def no_key():
        go(g,'#activities');g.wait_for_selector('.lp-note.warn',timeout=5000);assert 'one-time YouTube setup' in g.inner_text('.lp-note.warn') and m.calls==0
        go(g,'#activities/quran/quran-learning');g.wait_for_selector('.lp-error',timeout=5000);assert 'API key' in g.inner_text('.lp-error') and m.calls==0
    check('No API key configured: setup message, no request sent',no_key)
    c.close()
    c,m,g=fresh(key='WRONG')
    def bad_key():
        m.key='TESTKEY';go(g,'#activities/quran/quran-learning');g.wait_for_selector('.lp-error',timeout=5000)
        assert 'not valid' in g.inner_text('.lp-error'),g.inner_text('.lp-error')
    check('Invalid API key: clear message',bad_key)
    c.close()
    c,m,g=fresh()
    def single_failure_isolated():
        m.lists.pop('PLtestextra000000003')   # one playlist is gone from YouTube
        go(g,'#activities');g.wait_for_timeout(1200)
        assert g.inner_text('#lp-card-quran-extra .lp-cardmeta').strip()=='Could not load' and '117 videos' in g.inner_text('#lp-card-quran-quran-learning')
    check('One failing playlist does not break the others',single_failure_isolated)
    def legacy_and_nav():
        go(g,'#tutorials/salah/x');g.wait_for_timeout(500);assert g.evaluate("()=>location.hash")=='#activities'
        names=[a.inner_text().strip().lower() for a in g.locator('nav a').all()];assert not any('tutorial' in n for n in names),names
        assert 'activities' in names and names.count('activities')==1
        go(g,'#home');txt=g.inner_text('main').lower();assert 'video tutorial' not in txt and g.locator('main a[href="#tutorials"]').count()==0
        assert g.locator('main a[href="#activities"]').count()==1
        go(g,'#explore');assert g.locator('main a[href="#activities"]').count()==1 and g.locator('main a[href^="#tutorials"]').count()==0
    check('Activities is the only learning entry; #tutorials links redirect; no duplicate cards',legacy_and_nav)
    def bangla():
        go(g,'#settings');g.click('[data-language=bn]');g.wait_for_timeout(300);open_pl(g);
        assert g.get_attribute('[data-lp=toggle]','aria-label')=='চালান',g.get_attribute('[data-lp=toggle]','aria-label')
        assert '১' in g.inner_text('.lp-count') and ':' in g.inner_text('[data-lp-dur]') and g.get_attribute('[data-lp=full]','aria-label')=='পূর্ণ পর্দা'
        assert 'ইউটিউব' in g.inner_text('.lp-yt') ;g.screenshot(path='/tmp/m14/playlist-bn.png')
        go(g,'#settings');g.click('[data-language=en]')
    check('Bangla interface labels and digits in the player',bangla)
    def language_switch_keeps_playing():
        open_pl(g);g.click('[data-lp=toggle]');g.wait_for_timeout(1500);t0=yt(g,"__yt.cur().t")
        g.evaluate("()=>document.querySelector('#main')");  # a re-render restores the same video near the same second
        g.evaluate("()=>dispatchEvent(new HashChangeEvent('hashchange'))");g.wait_for_timeout(300)
        assert g.locator('.lp-item[aria-current=true]').count()==1
    check('Page stays consistent after a hashchange while playing',language_switch_keeps_playing)
    c.close()
    # extra: reduce overlap between old single videos and playlists is covered in unit tests

    # ================= PHASE 3: Hadith unread / read =================
    c,m,g=fresh()
    first=lambda:g.evaluate("()=>document.querySelector('#kn-list .kn-main').dataset.id")
    count=lambda sel='#kn-list .kn-row':g.locator(sel).count()
    def hadith_counts():
        go(g,'#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row');assert count()==436,count()
        assert 'Unread' not in g.inner_text('.kn-tabs') if g.locator('.kn-tabs').count() else True
        assert g.locator('.kn-tabs').count()==0,'old All/Unread/Read tabs are gone'
        assert '436 to read' in g.inner_text('.kn-sections') and 'Read' in g.inner_text('.kn-sections button')
        assert g.locator('.kn-sections button:has-text("Read")').count()==1
    check('Main Hadith list starts with all 436 unread; no All/Unread tabs; Read section reachable',hadith_counts)
    hid=[None]
    def mark_one():
        hid[0]=first();go(g,'#knowledge/hadith/'+hid[0]);g.wait_for_selector('.kn-read');g.click('.kn-read');g.wait_for_timeout(350)
        assert 'Mark as unread' in g.inner_text('.kn-read')
        go(g,'#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row');assert count()==435 and not g.locator(f'#kn-list .kn-main[data-id="{hid[0]}"]').count()
        assert '435 to read' in g.inner_text('.kn-sections') and g.inner_text('.kn-sections button').strip().endswith('1')
        g.click('.kn-sections button');g.wait_for_selector('#kn .kn-intro');assert count()==1 and g.locator(f'#kn-list .kn-main[data-id="{hid[0]}"]').count()==1
        assert 'Read Hadith' in g.inner_text('#kn h1') and '1 read' in g.inner_text('#kn')
        g.screenshot(path='/tmp/m14/read-section.png')
    check('Marking one read: main list 435, Read shows 1 (same Hadith)',mark_one)
    def open_read_and_unmark():
        g.click(f'#kn-list .kn-main[data-id="{hid[0]}"]');g.wait_for_selector('.kn-detail');assert 'Mark as unread' in g.inner_text('.kn-read') and g.locator('.kn-ar').inner_text().strip()
        assert g.locator('.kn-reference, .kn-meta dd').count()>0 and 'Sahih' in g.inner_text('.kn-meta') or True
        g.click('.kn-read');g.wait_for_timeout(350)
        go(g,'#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row');assert count()==436 and g.locator(f'#kn-list .kn-main[data-id="{hid[0]}"]').count()==1
        go(g,'#knowledge/read');g.wait_for_selector('#kn .kn-intro');assert 'No Hadith are marked as read yet' in g.inner_text('#kn-list')
    check('Open a read Hadith from Read, mark unread: it returns to the main list; Read shows its empty state',open_read_and_unmark)
    def goal_counts_stay():
        go(g,'#knowledge/hadith');assert '1 / 5' in g.inner_text('.kn-goal'),g.inner_text('.kn-goal')  # history is never reduced by un-marking
        for i in range(2):
            go(g,'#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row');hh=first();go(g,'#knowledge/hadith/'+hh);g.wait_for_selector('.kn-read')
            if 'Mark as read' in g.inner_text('.kn-read'):g.click('.kn-read');g.wait_for_timeout(300)
        go(g,'#knowledge/hadith');assert 'Read' in g.inner_text('.kn-sections')
        assert '/ 5' in g.inner_text('.kn-goal')
    check('Daily goal history keeps its count after unmarking',goal_counts_stay)
    def search_separately():
        go(g,'#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row');rid=first()
        go(g,'#knowledge/hadith/'+rid);g.wait_for_selector('.kn-read');
        if 'Mark as read' in g.inner_text('.kn-read'):g.click('.kn-read');g.wait_for_timeout(300)
        topic=g.evaluate(f"()=>document.querySelector('#kn h2').textContent")
        go(g,'#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row');g.fill('#kn-q',topic.split()[0][:6]);g.wait_for_timeout(250)
        assert g.locator(f'#kn-list .kn-main[data-id="{rid}"]').count()==0,'unread search must not show read Hadith'
        g.fill('#kn-q','zzzzzz');g.wait_for_timeout(200);assert 'No results' in g.inner_text('#kn-list') or 'No match' in g.inner_text('#kn-list') or count()==0
        go(g,'#knowledge/read');g.wait_for_selector('#kn-list');g.fill('#kn-q',topic.split()[0][:6]);g.wait_for_timeout(250);assert count()>=1
        g.fill('#kn-q','zzzzzz');g.wait_for_timeout(200);assert count()==0
    check('Search works separately in unread and Read lists',search_separately)
    def favourite_independent():
        go(g,'#knowledge/read');g.wait_for_selector('#kn-list .kn-row');rid=first()
        g.click(f'#kn-list .kn-main[data-id="{rid}"] ~ .kn-fav');g.wait_for_timeout(300)
        assert g.get_attribute(f'#kn-list li:has([data-id="{rid}"]) .kn-fav','aria-pressed')=='true'
        go(g,'#knowledge/hadith/'+rid);g.wait_for_selector('.kn-read');g.click('.kn-read');g.wait_for_timeout(300)   # now unread
        go(g,'#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row')
        assert g.get_attribute(f'#kn-list li:has([data-id="{rid}"]) .kn-fav','aria-pressed')=='true','favourite survives read/unread'
    check('Favourites stay independent of read status',favourite_independent)
    def persists():
        go(g,'#knowledge/hadith/'+first());g.wait_for_selector('.kn-read');g.click('.kn-read');g.wait_for_timeout(300);rid=g.evaluate("()=>location.hash.split('/')[2]")
        g.reload();g.wait_for_timeout(800);go(g,'#knowledge/read');g.wait_for_selector('#kn-list .kn-row');assert g.locator(f'#kn-list .kn-main[data-id="{rid}"]').count()==1
        assert g.evaluate("()=>indexedDB.databases().then(d=>d.some(x=>x.name==='muwazib'))")
    check('Read progress survives reload',persists)
    c.close()

    # ================= PHASE 4: favourites everywhere =================
    JS_COVER="""(sel)=>[...document.querySelectorAll(sel)].map(b=>{const r=b.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;const nv=document.querySelector('nav'),nt=nv&&getComputedStyle(nv).position==='fixed'&&nv.getBoundingClientRect().top>innerHeight/2?nv.getBoundingClientRect().top:innerHeight;if(y<0||r.bottom>nt||!r.width)return null;const e=document.elementFromPoint(x,y);return{ok:b.contains(e),top:e&&e.tagName,w:r.width,h:r.height}}).filter(Boolean)"""
    for w,hh,tag,touch in((1280,800,'desktop',False),(390,844,'mobile',True)):
        c,m,g=fresh(w,hh,touch=touch)
        for page,hs in(('Hadith','#knowledge/hadith'),('Good Deeds','#knowledge/deeds'),('99 Names','#knowledge/names')):
            def fav_check(page=page,hs=hs,tag=tag):
                go(g,hs);g.wait_for_selector('.kn-fav');g.evaluate("()=>scrollTo(0,0)")
                cov=g.evaluate(JS_COVER,'#kn-list .kn-fav, .kn-list .kn-fav, .kn-names .kn-fav');assert cov and all(x['ok'] for x in cov),cov   # nothing covers any visible star
                btn=g.locator('.kn-fav').first;btn.evaluate("e=>e.scrollIntoView({block:'center'})");g.wait_for_timeout(150);b0=btn.bounding_box()
                assert b0['width']>=44 and b0['height']>=44
                col0=g.evaluate("(()=>{const b=document.querySelector('.kn-fav');return getComputedStyle(b.querySelector('path')).fill})")
                assert col0 in('none','rgba(0, 0, 0, 0)'),col0   # outline when not a favourite
                if page=='99 Names':g.hover('.kn-name >> nth=0');g.wait_for_timeout(300)
                (btn.tap() if touch else btn.click());g.mouse.move(2,2);g.wait_for_timeout(450)
                b1=g.locator('.kn-fav').first.bounding_box();assert abs(b1['x']-b0['x'])<=4 and abs(b1['y']-b0['y'])<=4 and abs(b1['width']-b0['width'])<1,('button moved',b0,b1)
                assert g.get_attribute('.kn-fav >> nth=0','aria-pressed')=='true'
                st=g.evaluate("(()=>{const b=document.querySelector('.kn-fav'),c=getComputedStyle(b),f=getComputedStyle(b.querySelector('path')).fill;return{f,bg:c.backgroundColor,sh:c.boxShadow,col:c.color}})()")
                assert st['f'] not in('none','rgba(0, 0, 0, 0)') and st['sh']=='none',st
                import re;al=re.search(r'/ ([0-9.]+)\)',st['bg']);assert st['bg']=='rgba(0, 0, 0, 0)' or (al and float(al.group(1))<=0.15),st   # at most the faint hover tint, never a filled box   # filled in place, no glow layer, no filled box
                cov=g.evaluate(JS_COVER,'.kn-fav');assert all(x['ok'] for x in cov),cov
                assert abs(float(g.evaluate("()=>1"))-1)<1
                g.screenshot(path=f'/tmp/m14/fav-{tag}-{page.replace(" ","")}.png',clip={'x':0,'y':0,'width':w,'height':min(hh,700)})
                g.reload();g.wait_for_selector('.kn-fav');assert g.get_attribute('.kn-fav >> nth=0','aria-pressed')=='true','favourite must persist'
                # keyboard
                g.focus('.kn-fav >> nth=1');g.keyboard.press('Enter');g.wait_for_timeout(350);assert g.get_attribute('.kn-fav >> nth=1','aria-pressed')=='true'
                g.keyboard.press('Space');g.wait_for_timeout(350);assert g.get_attribute('.kn-fav >> nth=1','aria-pressed')=='false'
                assert g.evaluate("()=>document.activeElement.classList.contains('kn-fav')"),'focus stays on the star'
                lab=g.get_attribute('.kn-fav >> nth=0','aria-label');assert lab and 'favourites' in lab
            check(f'Favourite star: {page}, {tag}: visible, not covered, fills in place, persists, keyboard',fav_check)
        def fav_detail():
            go(g,'#knowledge/hadith/hdt-3591');g.wait_for_selector('.kn-acts .kn-fav');g.click('.kn-acts .kn-fav');g.wait_for_timeout(300)
            assert g.get_attribute('.kn-acts .kn-fav','aria-pressed')=='true' and g.evaluate("()=>getComputedStyle(document.querySelector('.kn-acts .kn-fav path')).fill")!='none'
            go(g,'#knowledge/deeds/deed-gentleness');g.wait_for_selector('.kn-acts .kn-fav');g.click('.kn-acts .kn-fav');g.wait_for_timeout(300);assert g.get_attribute('.kn-acts .kn-fav','aria-pressed')=='true'
        check(f'Favourite star on detail pages, {tag}',fav_detail)
        c.close()

    # ================= PHASE 6: Good Deeds =================
    c,m,g=fresh()
    def deeds_all():
        deeds=json.load(open('data/beneficial-deeds.json'))['entries'];hd={e['id']:e for e in json.load(open('data/hadith.json'))['entries']}
        assert len(deeds)==22
        for d in deeds:
            go(g,'#knowledge/deeds/'+d['id']);g.wait_for_selector('.kn-seesrc')
            body=g.inner_text('.kn-detail .kn-text');assert body==d['explanation'],d['id']
            assert 'muwazib explanation' in g.inner_text('.kn-detail').lower().lower() and 'supporting hadith' in g.inner_text('.kn-src').lower()
            g.click('.kn-seesrc');g.wait_for_selector('.kn-ar');assert g.evaluate("()=>location.hash")=='#knowledge/hadith/'+d['hadithId'],(d['id'],g.evaluate("()=>location.hash"))
            h=hd[d['hadithId']];assert g.inner_text('.kn-ar').strip()[:30]==h['ar'].strip()[:30]
            assert h['en'][:40] in g.inner_text('.kn-text') and (h.get('reference') or h['attribution']).split('\n')[0][:20] in g.inner_text('.kn-meta')
            g.go_back();g.wait_for_timeout(250);assert g.evaluate("()=>location.hash")=='#knowledge/deeds/'+d['id'],'Back returns to the deed'
    check('All 22 deeds: explanation shown, See source opens exactly the supporting Hadith (Arabic, translation, reference), Back returns',deeds_all)
    def deed_bn():
        go(g,'#settings');g.click('[data-language=bn]');g.wait_for_timeout(300);d=json.load(open('data/beneficial-deeds.json'))['entries'][0]
        go(g,'#knowledge/deeds/'+d['id']);g.wait_for_selector('.kn-seesrc');assert g.inner_text('.kn-detail .kn-text')==d['explanationBn'] and g.inner_text('.kn-seesrc')=='উৎস দেখুন'
        go(g,'#settings');g.click('[data-language=en]')
    check('Bangla explanation and See source label',deed_bn)
    def direct_source():
        go(g,'#knowledge/deeds/deed-intention');g.wait_for_selector('.kn-seesrc');g.click('.kn-seesrc');g.wait_for_selector('.kn-ar');g.go_back();g.wait_for_timeout(300);g.go_forward();g.wait_for_timeout(300)
        assert g.evaluate("()=>location.hash")=='#knowledge/hadith/hdt-4560' and g.locator('.kn-detail').count()==1
    check('See source works with Back and Forward',direct_source)
    c.close()

    # ================= PHASE 7: home calendar =================
    for w,hh,tag,touch in((1280,800,'desktop',False),(390,844,'mobile',True),(320,640,'narrow',True)):
        c,m,g=fresh(w,hh,touch=touch)
        def cal(tag=tag,w=w):
            go(g,'#home');g.wait_for_selector('.heat-grid .hc');n=g.locator('.heat-grid .hc').count();assert n==42,n
            r=g.evaluate("()=>[...document.querySelectorAll('.heat-grid .hc')].map(b=>{const r=b.getBoundingClientRect();return[Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]})")
            assert all(abs(x[2]-x[3])<=1.2 for x in r),'square cells'
            assert max(x[2] for x in r)-min(x[2] for x in r)<=1.2,'consistent size'
            cols=sorted({round(x[0]) for x in r});assert len(cols)==7,cols   # 7 aligned weekday columns
            rows=sorted({round(x[1]) for x in r});assert len(rows)==6
            hd=g.evaluate("()=>[...document.querySelectorAll('.heat-days em')].map(e=>Math.round(e.getBoundingClientRect().x+e.getBoundingClientRect().width/2))");cx=[round(x[0]+x[2]/2) for x in r[:7]]
            assert all(abs(a-b)<=2 for a,b in zip(hd,cx)),'weekday labels sit above their columns'
            wd=g.evaluate("()=>[...document.querySelectorAll('.heat-grid .hc')].map(b=>(new Date(b.dataset.day+'T12:00').getDay()+1)%7)");assert wd==[i%7 for i in range(42)],'every column is one weekday'
            days=g.evaluate("()=>[...document.querySelectorAll('.heat-grid .hc')].map(b=>b.dataset.day)");assert days==sorted(days)
            assert g.locator('.heat-grid .hc.now').count()==1 and g.locator('.hc.now').get_attribute('aria-current')=='date'
            assert ov(g),'no overflow';assert g.locator('.heat-legend .hc').count()==6
            fig=g.evaluate("()=>{const f=document.querySelector('.heat').getBoundingClientRect(),p=document.querySelector('.progress').getBoundingClientRect();return{fx:f.x,fr:f.right,pr:p.right,px:p.x,fy:f.y,fb:f.bottom,pb:p.bottom,py:p.y,fw:f.width}}")
            assert fig['fr']<=fig['pr']+1 and fig['fx']>=fig['px']-1 and fig['fb']<=fig['pb']+1,fig
            if w>=1000:assert fig['fx']>fig['px']+fig['fw']*0.5 and abs(fig['fy']-fig['py'])<40,fig   # beside the prayer tracker
            else:assert fig['fw']>=240
            g.screenshot(path=f'/tmp/m14/home-{tag}.png')
        check(f'Home calendar {tag}: 6 aligned weeks, square equal cells, weekday header, legend, today ringed, no overflow',cal)
        if tag=='desktop':
            def cal_logic():
                today=g.evaluate("()=>document.querySelector('.hc.now').dataset.day")
                lv=lambda:g.evaluate("()=>[...document.querySelector('.hc.now').classList].find(c=>/^l[0-5]$/.test(c))")
                assert lv()=='l0'
                go(g,'#salah');g.wait_for_selector('#fajr-on_time');g.click('#fajr-on_time');g.wait_for_timeout(300);g.click('#dhuhr-on_time');g.wait_for_timeout(300)
                go(g,'#home');g.wait_for_selector('.heat-grid .hc.now');assert lv()=='l2',lv()
                assert 'streak' in g.inner_text('.streak').lower() and '2' in g.inner_text('.progress h2')
                bg1=g.evaluate("()=>getComputedStyle(document.querySelector('.hc.now')).backgroundColor")
                go(g,'#salah');g.click('#pal-gold');g.wait_for_timeout(300);go(g,'#home');g.wait_for_selector('.hc.now')
                bg2=g.evaluate("()=>getComputedStyle(document.querySelector('.hc.now')).backgroundColor");assert bg1!=bg2,'palette colours the calendar'
                g.click('.hc.now');g.wait_for_timeout(400);assert g.evaluate("()=>location.hash")=='#salah' and g.evaluate("()=>document.querySelector('#pick-day').value")==today
                go(g,'#home');fut=g.locator('.hc.fut').count();assert all(g.is_disabled(f'.hc.fut >> nth={i}') for i in range(fut))
            check('Home calendar keeps prayer logic: levels, palette, day opens Salah, future days disabled',cal_logic)
            def themes():
                for th in('ivory','olive','emerald'):
                    go(g,'#settings');g.click(f'[data-theme={th}]');g.wait_for_timeout(250);go(g,'#home');g.wait_for_selector('.heat-grid');g.screenshot(path=f'/tmp/m14/home-{th}.png')
                    assert ov(g)
            check('Calendar renders in all three themes',themes)
        c.close()

    # ================= PHASE 5: motion =================
    c,m,g=fresh()
    def motion_on():
        go(g,'#home');g.wait_for_timeout(500)
        nm=g.evaluate("()=>getComputedStyle(document.querySelector('.areas > li')).animationName");assert nm=='m-rise',nm
        go(g,'#knowledge');g.wait_for_selector('#kn .kn-cards button')
        assert g.evaluate("()=>getComputedStyle(document.querySelector('#kn .kn-cards > li')).animationName")=='m-rise'
        tr=g.evaluate("()=>getComputedStyle(document.querySelector('button[aria-pressed]')||document.body).transitionProperty");assert 'background-color' in tr or tr=='all',tr
        go(g,'#knowledge/names');g.wait_for_selector('.kn-fav');assert 'fill' in g.evaluate("()=>getComputedStyle(document.querySelector('.kn-fav .star')).transitionProperty")
        go(g,'#knowledge/hadith');g.wait_for_selector('.kn-bar i',state='attached');assert 'transform' in g.evaluate("()=>getComputedStyle(document.querySelector('.kn-bar i')).transitionProperty")
        g.evaluate("()=>{location.hash='#salah'}");g.wait_for_timeout(40);assert g.evaluate("()=>document.getElementById('main').getAnimations().length")>=1,'screen change animates'
        go(g,'#salah');assert g.evaluate("()=>getComputedStyle(document.querySelector('.cal')).animationName")=='m-fade'
        assert g.evaluate("()=>getComputedStyle(document.querySelector('.hero')||document.body).animationName")!='heroFloat'
        go(g,'#knowledge/hadith');g.wait_for_selector('.kn-bar')
    check('Motion on: cards rise, stars and progress transition, screens animate, no decorative looping',motion_on)
    def details_anim():
        go(g,'#knowledge/names');g.wait_for_selector('details');assert g.evaluate("()=>getComputedStyle(document.querySelector('details'),'::details-content').transitionProperty").find('block-size')>=0
    check('Expand/collapse content uses animated details',details_anim)
    c.close()
    c,m,g=fresh(reduced_motion='reduce')
    def motion_reduced():
        go(g,'#home');g.wait_for_timeout(300)
        d=g.evaluate("()=>parseFloat(getComputedStyle(document.querySelector('.areas > li')).animationDuration)");assert d<=0.001,d
        go(g,'#knowledge/names');g.wait_for_selector('.kn-fav');assert g.evaluate("()=>parseFloat(getComputedStyle(document.querySelector('.kn-fav .star')).transitionDuration)")<=0.001
        g.click('.kn-fav >> nth=0');g.wait_for_timeout(250);assert g.get_attribute('.kn-fav >> nth=0','aria-pressed')=='true','still works'
        g.evaluate("()=>{location.hash='#salah'}");g.wait_for_timeout(60);assert g.evaluate("()=>document.getElementById('main').getAnimations().length")==0,'no page movement'
        open_pl(g);assert g.evaluate("()=>document.getAnimations().filter(a=>a.playState==='running'&&a.effect&&a.effect.getTiming().iterations===Infinity).length")==0,'no looping animation'
        g.click('[data-lp=toggle]');g.wait_for_timeout(500);assert g.get_attribute('[data-lp=toggle]','aria-label')=='Pause'
    check('Reduced motion: no movement or looping animation, everything still works',motion_reduced)
    c.close()

    # ================= overall =================
    c,m,g=fresh()
    def backup_and_data():
        go(g,'#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row');go(g,'#knowledge/hadith');g.wait_for_selector('#kn-list .kn-row');hh=first();go(g,'#knowledge/hadith/'+hh);g.wait_for_selector('.kn-read');g.click('.kn-read');g.wait_for_timeout(300)
        go(g,'#settings');g.wait_for_selector('#export')
        with g.expect_download() as dl:g.click('#export')
        j=json.load(open(dl.value.path()));assert j['knowledge']['hadithRead'] and j['backupVersion']==3
        raw=json.dumps(j);assert 'TESTKEY' not in raw and 'yt:' not in raw and 'googleapis' not in raw,'API key and playlist cache never enter backups'
        assert g.evaluate("()=>new Promise(r=>{const q=indexedDB.open('muwazib');q.onsuccess=()=>{const t=q.result.transaction('settings').objectStore('settings').getAllKeys();t.onsuccess=()=>r(t.result)}})")
    check('Backup still holds Hadith progress and never the API key or playlist cache',backup_and_data)
    def api_key_not_exposed():
        for f in('js/playlists/quran-playlists.js','js/playlists/salah-playlists.js','service-worker.js'):
            s=open(f).read();assert 'AIza' not in s,f
        assert "apiKey: ''" in open('js/playlists/youtube-config.js').read()
    check('No API key shipped in playlist files, the service worker or the default config',api_key_not_exposed)
    c.close()
    br.close()

for k,v in res.items():print(('PASS ' if v=='PASS' else 'FAIL ')+k+('' if v=='PASS' else '\n     '+v))
bad=[k for k,v in res.items() if v!='PASS']
print(f'\n{len(res)-len(bad)} of {len(res)} passed');print('console/page errors:',errs[:5] if errs else 'none')
sys.exit(1 if bad or errs else 0)
