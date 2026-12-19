import{neighbour,resumePoint}from'./logic.js';
import{surah}from'./surahs.js';
import{saveLast,readAudioBlob,readKey,putKey}from'../services/quran-store.js';
import{isDone,keyOf}from'./downloads.js';
import{urlFor,reciterName,defaultEdition,coverage}from'./catalogue.js';
/* One hidden audio element for the whole app, so playback survives route changes. */
export const audio=typeof Audio==='function'&&typeof document!=='undefined'?new Audio():null;
if(audio){audio.hidden=true;audio.preload='none';document.body.append(audio)}
export const player={selected:1,edition:null,position:0,duration:0,loaded:null,status:'idle',error:'',auto:true,repeat:false,volume:1,speed:1,started:false,active:false};
const subs=new Set();export const onPlayer=f=>{subs.add(f);return()=>subs.delete(f)};
const emit=(k='state')=>subs.forEach(f=>f(k));
let objectUrl=null,token=0,saved=0,pending=0;
export const available=(n=player.selected)=>isDone(n,player.edition)||!!urlFor(n,player.edition);
const prefs=()=>putKey('prefs',{edition:player.edition,auto:player.auto,repeat:player.repeat,volume:player.volume,speed:player.speed}).catch(()=>{});
const save=()=>{if(!player.started)return;saved=Date.now();saveLast({surah:player.selected,edition:player.edition,position:player.position,duration:player.duration}).catch(()=>{})};
export async function restore(last){const p=await readKey('prefs').catch(()=>null);if(p)Object.assign(player,p);
 if(last&&surah(last.surah)){player.selected=last.surah;player.edition??=last.edition;player.position=pending=last.position||0;player.duration=last.duration||0;player.started=true}
 if(audio){audio.volume=player.volume;audio.playbackRate=player.speed||1}emit()}
export function catalogueReady(){if(coverage(player.edition)<114&&defaultEdition()){reset(true);player.edition=defaultEdition()}emit()}
function unload(){token++;if(audio){audio.pause();audio.removeAttribute('src');audio.load()}if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;player.loaded=null}
function reset(keep){unload();player.status='idle';player.error='';if(!keep){player.position=pending=player.duration=0}else pending=player.position}
export function select(n,autoplay){if(!surah(n))return;if(n!==player.selected){player.selected=n;reset()}player.started=true;emit();if(autoplay)play()}
export function setEdition(ed){if(ed===player.edition)return;const was=audio&&!audio.paused;player.edition=ed;reset();prefs();emit();if(was&&available())play()}
export function setOption(k,v){player[k]=v;if(k==='volume'&&audio)audio.volume=v;if(k==='speed'&&audio)audio.playbackRate=Number(v)||1;prefs();if(k!=='volume')emit()}
export function go(dir){const n=neighbour(player.selected,dir);if(n)select(n,audio&&!audio.paused)}
const fail=code=>{player.status='error';player.error=code;emit()};
export async function play(){if(!audio||!player.edition)return;const key=keyOf(player.selected,player.edition);player.started=true;player.active=true;
 if(player.loaded!==key){const mine=++token;let src=null;
  if(isDone(player.selected,player.edition)){const blob=await readAudioBlob(key).catch(()=>null);if(mine!==token)return;
   if(blob){if(objectUrl)URL.revokeObjectURL(objectUrl);src=objectUrl=URL.createObjectURL(blob)}}
  if(!src){if(!navigator.onLine)return fail('offlineNeedsNet');src=urlFor(player.selected,player.edition);if(!src)return fail('noAudio')}
  player.loaded=key;player.status='loading';player.error='';audio.src=src;audio.playbackRate=player.speed||1;emit()}
 const mine=token;try{await audio.play()}catch(e){if(mine===token&&e.name!=='AbortError')fail(e.name==='NotAllowedError'?'playBlocked':'audioError')}}
export const pause=()=>audio?.pause();
/* Stop is separate from Pause and from hiding the mini player: it saves the position, unloads the audio and ends the session.
   Downloads, saved reciter and other Quran settings are untouched, so Continue and resume still work. */
export function stop(){if(!audio)return;const at=player.position;save();unload();player.status='idle';player.error='';pending=at;player.active=false;
 try{if(navigator.mediaSession){navigator.mediaSession.playbackState='none';navigator.mediaSession.metadata=null}}catch{}emit('stop')}
export const toggle=()=>audio?.paused?play():pause();
export function seek(sec){player.position=Math.max(0,Math.min(+sec||0,player.duration||0));if(audio?.readyState>0)audio.currentTime=player.position;else pending=player.position;emit('time')}
function session(){const m=navigator.mediaSession,s=surah(player.selected);if(!m||!self.MediaMetadata)return;
 m.metadata=new MediaMetadata({title:`${s.n}. ${s.tr}`,artist:reciterName(player.edition),album:'MUWAZIB',artwork:[{src:'assets/icons/512.png',sizes:'512x512',type:'image/png'}]});
 for(const[a,f]of Object.entries({play,pause,previoustrack:()=>go(-1),nexttrack:()=>go(1),seekbackward:()=>seek(player.position-10),seekforward:()=>seek(player.position+10),seekto:d=>seek(d.seekTime)}))try{m.setActionHandler(a,f)}catch{}}
export function wire(){if(!audio)return;const on=(e,f)=>audio.addEventListener(e,f),state=s=>()=>{player.status=s;emit()};
 on('loadedmetadata',()=>{player.duration=Number.isFinite(audio.duration)?audio.duration:0;audio.playbackRate=player.speed||1;if(pending){audio.currentTime=resumePoint(pending,player.duration);pending=0}emit()});
 on('playing',()=>{player.status='playing';player.active=true;session();try{navigator.mediaSession.playbackState='playing'}catch{}emit()});on('waiting',state('loading'));
 on('pause',()=>{if(player.loaded&&!audio.ended){player.status='paused';try{navigator.mediaSession.playbackState='paused'}catch{}emit();save()}});
 on('timeupdate',()=>{player.position=audio.currentTime;emit('time');
  if(player.duration)try{navigator.mediaSession?.setPositionState({duration:player.duration,position:Math.min(player.position,player.duration),playbackRate:player.speed||1})}catch{}
  if(Date.now()-saved>5000)save()});
 on('ended',()=>{if(player.repeat){audio.currentTime=0;play();return}
  const n=neighbour(player.selected,1);if(player.auto&&n&&available(n)){select(n,true);return}player.status='ended';player.position=0;emit();save()});
 on('error',()=>{if(player.loaded)fail(navigator.onLine?'audioError':'offlineNeedsNet');player.loaded=null});
 addEventListener('pagehide',save);document.addEventListener('visibilitychange',()=>{if(document.hidden)save()})}
