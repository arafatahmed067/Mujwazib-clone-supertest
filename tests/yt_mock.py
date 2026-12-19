"""Simulated YouTube for browser tests. The sandbox cannot reach YouTube, so this stands in for two things:
   1. the Data API v3 (playlists, playlistItems, videos) with real paging, a private video, a deleted video and a non-embeddable video
   2. the IFrame Player API (YT.Player) with play/pause/seek/volume/rate/ended/error behaviour
It tests MUWAZIB's own logic. It does NOT prove playback on real YouTube; that needs a real browser, network and API key."""
import json,re,urllib.parse

def vid(n):return 'v%010d'%n   # 11 characters

def make_playlist(pid,count,title,private=(),deleted=(),noembed=()):
    items=[]
    for i in range(count):
        v=vid(int(re.sub(r'\D','',pid)[-3:] or 0)*1000+i)
        t='Private video' if i in private else 'Deleted video' if i in deleted else f'{title} lesson {i+1}'
        items.append({'id':v,'title':t,'priv':i in private,'gone':i in deleted,'noembed':i in noembed,'dur':60+i})
    return {'id':pid,'title':title,'items':items}

def iso(sec):
    h,m,s=sec//3600,sec%3600//60,sec%60
    return 'PT'+(f'{h}H' if h else '')+(f'{m}M' if m else '')+(f'{s}S' if s or not (h or m) else '')

FAKE_YT='''(function(){
const S={UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5};
const reg=window.__yt={players:[],log:[],fail:{},cur:()=>reg.players[reg.players.length-1]};
class Player{
 constructor(el,o){this.o=o;this.id=o.videoId;this.t=o.playerVars.start||0;this.d=90;this.st=-1;this.v=100;this.m=false;this.r=1;this.iv=null;
  const f=document.createElement('iframe');f.title='simulated YouTube player';f.dataset.host=o.host;f.dataset.controls=o.playerVars.controls;el.replaceWith(f);this.f=f;reg.players.push(this);
  setTimeout(()=>{this.set(5);o.events.onReady({target:this});if(o.playerVars.autoplay)this.playVideo()},20)}
 set(s){this.st=s;this.o.events.onStateChange({data:s})}
 tick(){clearInterval(this.iv);this.iv=setInterval(()=>{this.t=Math.min(this.d,this.t+.25*this.r);if(this.t>=this.d){clearInterval(this.iv);this.set(0)}},250)}
 playVideo(){reg.log.push(['play',this.id]);const c=reg.fail[this.id];if(c){this.o.events.onError({data:c});return}this.set(3);setTimeout(()=>{if(this.st===3){this.set(1);this.tick()}},60)}
 pauseVideo(){reg.log.push(['pause']);clearInterval(this.iv);this.set(2)}
 loadVideoById(a){this.id=a.videoId;this.t=a.startSeconds||0;this.st=-1;reg.log.push(['load',this.id]);this.playVideo()}
 cueVideoById(a){this.id=a.videoId;this.t=a.startSeconds||0;clearInterval(this.iv);reg.log.push(['cue',this.id]);const c=reg.fail[this.id];if(c){this.o.events.onError({data:c});return}this.set(5)}
 seekTo(s){reg.log.push(['seek',s]);this.t=s}
 getCurrentTime(){return this.t}getDuration(){return this.d}getVideoLoadedFraction(){return Math.min(1,this.t/this.d+.2)}
 getPlayerState(){return this.st}
 setVolume(v){reg.log.push(['vol',v]);this.v=v}getVolume(){return this.v}
 mute(){this.m=true;reg.log.push(['mute'])}unMute(){this.m=false;reg.log.push(['unmute'])}isMuted(){return this.m}
 setPlaybackRate(r){reg.log.push(['rate',r]);this.r=r;this.o.events.onPlaybackRateChange({data:r})}getPlaybackRate(){return this.r}
 getAvailablePlaybackRates(){return[.5,.75,1,1.25,1.5,1.75,2]}
 destroy(){clearInterval(this.iv);reg.log.push(['destroy']);this.f.remove()}
 finish(){this.t=this.d-.1}
}
window.YT={Player,PlayerState:S};
setTimeout(()=>window.onYouTubeIframeAPIReady&&window.onYouTubeIframeAPIReady(),10);
})();'''

class Mock:
    def __init__(self,lists,key='TESTKEY',quota_after=None,page_size=50):
        self.lists={l['id']:l for l in lists};self.key=key;self.count={'playlists':0,'playlistItems':0,'videos':0};self.quota_after=quota_after;self.calls=0;self.fail=None;self.page_size=page_size
    def api(self,route):
        u=urllib.parse.urlparse(route.request.url);q=dict(urllib.parse.parse_qsl(u.query));ep=u.path.rsplit('/',1)[-1]
        self.count[ep]=self.count.get(ep,0)+1;self.calls+=1
        def send(status,body):route.fulfill(status=status,headers={'content-type':'application/json','access-control-allow-origin':'*'},body=json.dumps(body))
        if self.fail:return send(*self.fail)
        if self.quota_after is not None and self.calls>self.quota_after:
            return send(403,{'error':{'code':403,'message':'quota','errors':[{'reason':'quotaExceeded'}]}})
        if q.get('key')!=self.key:return send(400,{'error':{'code':400,'message':'API key not valid. Please pass a valid API key.','errors':[{'reason':'keyInvalid'}]}})
        if ep=='playlists':
            p=self.lists.get(q['id']);return send(200,{'items':[{'id':p['id'],'snippet':{'title':p['title'],'description':'','channelTitle':'Test Channel'},'contentDetails':{'itemCount':len(p['items'])}}] if p else []})
        if ep=='playlistItems':
            p=self.lists.get(q['playlistId']);
            if not p:return send(404,{'error':{'code':404,'errors':[{'reason':'playlistNotFound'}]}})
            start=int(q.get('pageToken') or 0);chunk=p['items'][start:start+self.page_size]
            body={'items':[{'snippet':{'title':i['title'],'resourceId':{'videoId':i['id']},'channelTitle':'Test Channel','videoOwnerChannelTitle':'Test Channel'},'status':{'privacyStatus':'private' if i['priv'] else 'public'}} for i in chunk]}
            if start+self.page_size<len(p['items']):body['nextPageToken']=str(start+self.page_size)
            return send(200,body)
        if ep=='videos':
            ids=q['id'].split(',');allv={i['id']:i for l in self.lists.values() for i in l['items']};out=[]
            for i in ids:
                v=allv.get(i)
                if not v or v['gone']:continue
                out.append({'id':i,'contentDetails':{'duration':iso(v['dur'])},'status':{'embeddable':not v['noembed'],'privacyStatus':'public'}})
            return send(200,{'items':out})
        send(404,{})

def install(ctx,lists,quran=(),salah=(),key='TESTKEY',**kw):
    """Routes YouTube and swaps the playlist configuration files for this browser context only."""
    m=Mock(lists,key=key,**kw)
    cfg=lambda name,data:ctx.route('**/js/playlists/'+name,lambda r:r.fulfill(status=200,content_type='text/javascript',body=data))
    cfg('quran-playlists.js','export default '+json.dumps(list(quran)))
    cfg('salah-playlists.js','export default '+json.dumps(list(salah)))
    cfg('youtube-config.js','export default '+json.dumps({'apiKey':key,'cacheHours':12}))
    ctx.route('https://www.googleapis.com/youtube/v3/**',m.api)
    ctx.route('https://www.youtube.com/iframe_api',lambda r:r.fulfill(status=200,content_type='text/javascript',body=FAKE_YT))
    ctx.route('https://i.ytimg.com/**',lambda r:r.fulfill(status=200,content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#2a6"/></svg>'))
    return m
