# Real-browser checks for the Islamic Knowledge area. Run: python tests/knowledge-browser.py (needs playwright + chromium)
import json,re,threading,functools,http.server,pathlib
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).parents[1]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=str(root)))
threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_port}/'
res={}
def check(name,fn):
    try:fn();res[name]='PASS'
    except Exception as e:res[name]='FAIL '+str(e).split('\n')[0][:180]
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},accept_downloads=True);g=c.new_page();errs=[]
    g.on('pageerror',lambda e:errs.append(str(e)));g.on('console',lambda m:m.type=='error' and errs.append(m.text))
    failed=[];g.on('requestfailed',lambda r:failed.append(r.url));g.on('response',lambda r:r.status>=400 and failed.append(r.url))
    def open_(hash='#knowledge'):
        g.goto('about:blank');g.goto(url+hash);g.wait_for_selector('#kn' if hash=='#knowledge' else '#export',state='visible');g.wait_for_timeout(300)
    def home():
        open_();assert g.locator('#kn .kn-cards > li').count()==5,'expected five area cards (Hadith, Read Hadith, Good Deeds, 99 Names, Dhikr)'
        assert 'Verified Islamic material' in g.inner_text('#kn')
    def hadith_list():
        open_();g.click('#kn .kn-cards button:has-text("Hadith")');g.wait_for_selector('#kn .kn-list > li')
        assert g.locator('#kn .kn-list > li').count()==436,'expected all 436 verified hadith'
    def hadith_detail_rtl_and_grade():
        open_('#knowledge');g.click('#kn .kn-cards button:has-text("Hadith")');g.click('button[data-id="hdt-4560"]')
        assert g.locator('#kn p.kn-ar[dir=rtl][lang=ar]').count()==1,'Arabic not right-to-left'
        assert 'reward of deeds depends on the intention' in g.inner_text('#kn blockquote'),'English text missing'
        txt=g.inner_text('#kn .kn-meta');assert 'Sahih Muslim 1907' in txt and 'Authentic' in txt,'reference or grade missing'
        assert 'HadeethEnc.com' in g.inner_text('#kn .kn-source'),'publisher attribution missing'
    def bangla_switch():
        g.click('#kn .kn-seg button:has-text("বাংলা")');assert 'প্রত্যেক কাজ নিয়তের উপর' in g.inner_text('#kn blockquote')
        assert g.get_attribute('#kn blockquote','lang')=='bn'
    def favourite_persists():
        g.click('#kn .kn-acts .kn-fav');g.wait_for_timeout(300);assert g.get_attribute('#kn .kn-acts .kn-fav','aria-pressed')=='true','not saved on click'
        g.reload();g.wait_for_selector('#kn',state='visible');g.wait_for_timeout(400);g.wait_for_selector('#kn .kn-detail')  # 0.12.0: a refresh keeps the open Hadith (address #knowledge/hadith/hdt-4560)
        assert g.get_attribute('#kn .kn-acts .kn-fav','aria-pressed')=='true','favourite lost after reload'
        g.click('#kn .kn-acts .kn-fav');g.wait_for_timeout(300)
    def names_99_search_detail():
        open_('#knowledge');g.click('#kn .kn-cards button:has-text("99")');g.wait_for_selector('#kn .kn-names li')
        assert g.locator('#kn .kn-names li').count()==99,'expected 99 names'
        g.fill('#kn-q','Gracious');g.wait_for_timeout(200);n=g.locator('#kn .kn-names li').count();assert 1<=n<99,'search did not filter'
        g.fill('#kn-q','');g.wait_for_timeout(100)
        first=g.inner_text('#kn .kn-names li >> nth=0');assert 'Ar-Rahman' in first and 'The Most Gracious' in first,'first card missing English'
        assert 'পরম করুণাময়' in first and 'আর-রহমান' in first,'first card missing Bangla'
        assert 'God' not in g.inner_text('#kn .kn-names'),'word God in names grid'
        assert g.locator('#kn .kn-names li .kn-ar').first.get_attribute('dir')=='rtl','Arabic not RTL'
    def deeds_done_persists():
        open_('#knowledge');g.click('#kn .kn-cards button:has-text("Beneficial")');assert g.locator('#kn .kn-list > li').count()==22
        g.click('#kn .kn-list > li >> nth=0 >> button.kn-main');g.click('#kn .kn-acts button');g.wait_for_timeout(300)
        g.reload();g.wait_for_selector('#kn',state='visible');g.wait_for_timeout(300);g.click('#kn [data-kn=back]')  # 0.12.0: a refresh keeps the open deed; Back returns to the list
        assert g.locator('#kn .kn-done').count()==1,'completion not saved'
    def dhikr_empty_honest():
        open_('#knowledge');g.click('#kn .kn-cards button:has-text("Daily Dhikr")');g.wait_for_selector('#dk .dk-today');assert '421' in g.inner_text('#dk') and 'No Dhikr is shown yet' not in g.inner_text('#kn')   # 0.15.0: the library is real, not an empty state
    def offline_reads():
        open_();g.wait_for_function("navigator.serviceWorker.controller!==null",timeout=8000);g.wait_for_timeout(500)
        c.set_offline(True);g.reload();g.wait_for_selector('#kn',state='visible');g.wait_for_timeout(400)
        g.click('#kn .kn-cards button:has-text("99")');g.wait_for_selector('#kn .kn-names li');assert g.locator('#kn .kn-names li').count()==99,'offline names missing'
        c.set_offline(False)
    def backup_carries_knowledge():
        open_('#settings')
        with g.expect_download() as d:g.click('#export')
        data=json.load(open(d.value.path()));assert 'knowledge' in data,'backup has no knowledge'
        assert data['knowledge']['favorites']['hadith']==[] or 'hdt-4560' not in data['knowledge']['favorites']['hadith'],'favourite not as expected'
        assert data['app']=='muwazib' and data['appVersion']=='0.15.0'
    def old_backup_still_imports():
        open_('#settings');old={'app':'muwazib','backupVersion':3,'appVersion':'0.10.3','createdAt':'2026-12-01T00:00:00Z','schemaVersion':2,'settings':{'theme':'ivory','language':'en','palette':'green'},'records':[]}
        g.once('dialog',lambda x:x.accept())
        g.set_input_files('#import',files=[{'name':'b.json','mimeType':'application/json','buffer':json.dumps(old).encode()}]);g.wait_for_timeout(700)
        assert g.get_attribute('html','data-theme')=='ivory','old backup did not import'
    for n,f in [('Knowledge home: four areas',home),('Hadith list: all 436 verified',hadith_list),('Hadith: Arabic RTL, grade, source',hadith_detail_rtl_and_grade),
        ('Hadith: Bangla switch keeps text',bangla_switch),('Favourite saved and kept after reload',favourite_persists),
        ('Names: 99 cards, search, EN and BN text',names_99_search_detail),('Deeds: completion kept after reload',deeds_done_persists),
        ('Dhikr: opens the real library (0.15.0)',dhikr_empty_honest),('Offline: names and content load',offline_reads),
        ('Backup export carries knowledge',backup_carries_knowledge),('Old backup still imports',old_backup_still_imports)]:check(n,f)
    # Known pre-existing: the Quran audio catalogue (cdn.islamic.network, or /cdn/ locally) fails here, as on 0.10.2.
    other=[u for u in failed if 'cdn.islamic.network' not in u and '/cdn/' not in u]
    errs=[e for e in errs if not e.startswith('Failed to load resource')]
    res['Console and page errors']='PASS' if not errs and not other else 'FAIL '+(errs[:1] or other[:1])[0][:180]
    res['Failed requests (expected: none except audio CDN)']='PASS' if not other else 'FAIL '+str(other[:2])
    b.close()
for k,v in res.items():print(f'{k:45s} {v}')
srv.shutdown()
raise SystemExit(0 if all(v=='PASS' for v in res.values()) else 1)
