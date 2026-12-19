# Real-browser checks for the Tasbih button. Run from anywhere: python tests/tasbih-browser.py (needs playwright + chromium)
import re,threading,functools,http.server,pathlib
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parents[1]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=str(root)))
threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_port}/#dhikr'
res={}
def check(name,fn):
    try:fn();res[name]='PASS'
    except Exception as e:res[name]='FAIL '+str(e).split('\n')[0][:160]
VIB="window.__v=[];navigator.vibrate=p=>{window.__v.push(p);return true}"
with sync_playwright() as p:
    b=p.chromium.launch()
    c=b.new_context(viewport={'width':390,'height':844},has_touch=False);c.add_init_script(VIB);g=c.new_page()
    errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
    def open_():
        g.goto('about:blank');g.goto(url);g.wait_for_selector('#g-tap',state='visible');g.wait_for_timeout(150)
    def count():return int(re.sub(r'\D','',g.locator('#g-tap strong').inner_text()) or 0)
    def pressed():return g.locator('#g-tap.is-pressed').count()
    def box():
        bb=g.locator('#g-tap').bounding_box();return bb['x']+bb['width']/2,bb['y']+bb['height']/2
    def meanings():
        open_();assert g.locator('#play .current p').inner_text()=='Glory be to Allah'
    def press_release():
        open_();n=count();x,y=box();g.mouse.move(x,y);g.mouse.down();assert pressed()==1,'no pressed state on down'
        g.mouse.up();g.wait_for_timeout(150);assert pressed()==0,'pressed state stuck after release';assert count()==n+1,'one tap did not count once'
    def cancel_clears():
        open_();x,y=box();g.mouse.move(x,y);g.mouse.down();assert pressed()==1
        g.evaluate("document.dispatchEvent(new Event('pointercancel',{bubbles:true}))");assert pressed()==0,'pointercancel did not clear'
        g.mouse.up()
    def blur_clears():
        open_();x,y=box();g.mouse.move(x,y);g.mouse.down();g.evaluate("window.dispatchEvent(new Event('blur'))");assert pressed()==0,'window blur did not clear'
        g.mouse.up()
    def hidden_clears():
        open_();x,y=box();g.mouse.move(x,y);g.mouse.down()
        g.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))");assert pressed()==0,'hidden page did not clear'
        g.evaluate("delete document.hidden");g.mouse.up()
    def ten_rapid():
        open_();n=count()
        for _ in range(10):g.click('#g-tap')
        g.wait_for_timeout(600);assert count()==n+10,f'expected +10, got {count()-n}'
    def keyboard():
        open_();n=count();g.focus('#g-tap');g.keyboard.press('Enter');g.keyboard.press('Space');g.wait_for_timeout(400)
        assert count()==n+2,f'keyboard expected +2, got {count()-n}';assert pressed()==0,'keyboard press stuck'
    def tap():
        n=count();g.click('#g-tap');g.wait_for_function(f"Number(document.querySelector('#g-tap strong').textContent.replace(/\\D/g,''))=={n+1}")
    def one_vibration():
        open_();g.evaluate("window.__v=[]");tap();g.wait_for_timeout(200)
        v=g.evaluate("window.__v");assert v==[50],f'expected one 50ms pulse, got {v}'
    def halo_on_cycle():
        open_()
        while count()%33!=32:tap()
        g.wait_for_timeout(300);assert g.locator('#play .halo').count()==0,'halo before cycle completion'
        tap();assert g.locator('#play .halo').count()==1,'no halo at cycle completion'
        g.wait_for_timeout(1200);assert g.locator('#play .halo').count()==0,'halo not cleaned up'
    def reload_keeps():
        open_();n=count();g.click('#g-tap');g.wait_for_timeout(300);g.reload();g.wait_for_selector('#g-tap');assert count()==n+1,'count lost on refresh'
    def narrow():
        open_();g.set_viewport_size({'width':360,'height':740});g.wait_for_timeout(200)
        assert g.evaluate("document.documentElement.scrollWidth")<=360,'horizontal overflow at 360px'
        g.set_viewport_size({'width':390,'height':844})
    for n,f in [('Built-in English meaning shows exactly',meanings),('Press and release, one count',press_release),('Pointer cancel clears press',cancel_clears),('Window blur clears press',blur_clears),('Hidden page clears press',hidden_clears),('Ten rapid taps give +10',ten_rapid),('Keyboard Enter and Space count once each',keyboard),('One normal vibration per tap',one_vibration),('Halo only at cycle completion, removed after',halo_on_cycle),('Count survives refresh',reload_keeps),('No overflow at 360px',narrow)]:check(n,f)
    res['Page errors']='PASS' if not errs else 'FAIL '+errs[0][:160]
    rm=b.new_context(viewport={'width':390,'height':844},reduced_motion='reduce');rm.add_init_script(VIB);h=rm.new_page();h.goto(url);h.wait_for_selector('#g-tap')
    def reduced():
        for _ in range(33):h.click('#g-tap');h.wait_for_timeout(40)
        h.wait_for_timeout(200);assert h.locator('#play .halo').count()==0,'halo shown with reduced motion'
    check('Reduced motion: no halo',reduced)
    b.close()
for k,v in res.items():print(f'{k:45s} {v}')
srv.shutdown()
raise SystemExit(0 if all(v=='PASS' for v in res.values()) else 1)
