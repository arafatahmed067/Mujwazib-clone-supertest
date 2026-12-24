/* Floating Quran mini player. It only drives the shared audio engine in player.js (one <audio> element).
   Hide, Pause and Stop are three different things:
   Hide   = the card disappears, audio is untouched, a small restore button appears.
   Pause  = the audio engine pauses.
   Stop   = the audio engine unloads and the session ends (downloads and settings are kept).
   0.13.0: the restore button is draggable too and keeps its own saved position (localStorage muwazib-chip-v1). */
import{player,audio,onPlayer,toggle,go,stop}from'./player.js';
import{surah}from'./surahs.js';
import{reciterName}from'./catalogue.js';
import{formatTime,percent,neighbour}from'./logic.js';
import{parsePos,bounds,place,toFraction,clampXY}from'./mini-pos.js';
import en from'../i18n/en.js';import bn from'../i18n/bn.js';
const KEY='muwazib-mini-v1',CHIP_KEY='muwazib-chip-v1',T=k=>(document.documentElement.lang==='bn'?bn:en)[k]??en[k]??k;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ICON={play:'<path d="M8 5v14l11-7z"/>',pause:'<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',prev:'<path d="M6 5h2v14H6zM20 5v14L9 12z"/>',next:'<path d="M16 5h2v14h-2zM4 5l11 7-11 7z"/>',
 stop:'<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>',hide:'<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
 grip:'<circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/>',
 wave:'<path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'};
const svg=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
let m,chip,probe,pos=parsePos(null),cpos=parsePos(null),hidden=false,drag=null,swallow=false,raf=0,wired=false;
try{pos=parsePos(localStorage.getItem(KEY));cpos=parsePos(localStorage.getItem(CHIP_KEY))}catch{}
const persist=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const base=()=>location.hash.slice(1).split('/')[0]||'home';
const q=s=>m.querySelector(s);

function build(){
 m=document.createElement('div');m.id='qr-mini';m.hidden=true;m.setAttribute('role','group');
 m.innerHTML=`<div class="mini-top"><button type="button" class="qr-grip" data-mini="grip"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON.grip}</svg></button>
<a class="mini-info" href="#quran" draggable="false"><b></b><small></small></a>
<button type="button" class="qr-btn" data-mini="stop">${svg('stop')}</button><button type="button" class="qr-btn" data-mini="hide">${svg('hide')}</button></div>
<div class="mini-row"><div class="mini-ctl"><button type="button" class="qr-btn" data-mini="prev">${svg('prev')}</button><button type="button" class="qr-btn mini-play" data-mini="toggle"></button><button type="button" class="qr-btn" data-mini="next">${svg('next')}</button></div>
<div class="mini-prog"><div class="mini-bar" aria-hidden="true"><i></i></div><span class="mini-time"></span></div></div>`;
 chip=document.createElement('button');chip.id='qr-chip';chip.type='button';chip.hidden=true;chip.dataset.mini='show';chip.innerHTML=`${svg('wave')}`;
 probe=document.createElement('div');probe.setAttribute('aria-hidden','true');probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;inset:0 auto auto 0;width:0;height:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
 document.body.append(m,chip,probe)}

function box(el){const vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight,r=el.getBoundingClientRect(),cs=getComputedStyle(probe),nav=document.getElementById('nav');
 return bounds({vw,vh,w:r.width,h:r.height,inset:{top:parseFloat(cs.paddingTop)||0,right:parseFloat(cs.paddingRight)||0,bottom:parseFloat(cs.paddingBottom)||0,left:parseFloat(cs.paddingLeft)||0},nav:nav?nav.getBoundingClientRect():null})}
const move=(el,x,y)=>{el.style.setProperty('--x',x+'px');el.style.setProperty('--y',y+'px')};
/* Puts the card and the restore button where their own saved fractions say, inside the current bounds. */
function layout(){if(!m)return;
 if(!m.hidden){const b=box(m),p=place(pos,b);move(m,p.x,p.y)}
 if(!m.hidden)requestAnimationFrame(()=>m?.classList.add('ready'));
 if(!chip.hidden){const b=box(chip),p=place(cpos,b);move(chip,p.x,p.y);requestAnimationFrame(()=>chip?.classList.add('ready'))}}
const later=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(layout)};

/* Shows the right thing for the current state without rebuilding any DOM. */
export function updateMini(kind){if(!m)return;
 const away=base()!=='quran',live=player.active&&away,wasHidden=m.hidden;
 m.hidden=!(live&&!hidden);chip.hidden=!(live&&hidden);m.inert=m.hidden;
 if(m.hidden&&chip.hidden)return;
 const on=!!audio&&!audio.paused;
 if(!m.hidden){
  const s=surah(player.selected),fail=player.status==='error';
  m.setAttribute('aria-label',T('miniLabel'));m.classList.toggle('busy',player.status==='loading');
  q('.mini-info b').textContent=`${s.n}. ${s.tr}`;
  const sub=q('.mini-info small');sub.textContent=fail?T(player.error):player.status==='loading'?T('loadingAudio'):player.edition?reciterName(player.edition):'';sub.classList.toggle('err',fail);
  q('.mini-info').setAttribute('aria-label',`${T('openPlayer')}: ${s.tr}`);
  const set=(a,label,dis)=>{const b=q(`[data-mini=${a}]`);b.setAttribute('aria-label',label);b.title=label;if(dis!==undefined)b.disabled=dis};
  set('grip',T('movePlayer'));set('stop',T('stopPlayback'));set('hide',T('hidePlayer'));
  set('prev',T('previous'),!neighbour(player.selected,-1));set('next',T('next'),!neighbour(player.selected,1));
  const tg=q('[data-mini=toggle]');tg.innerHTML=svg(on?'pause':'play');set('toggle',T(on?'pause':'play'),false);
  q('.mini-bar i').style.setProperty('--p',percent(player.position,player.duration)/100);
  q('.mini-time').textContent=`${formatTime(player.position)} / ${formatTime(player.duration)}`}
 else{chip.setAttribute('aria-label',T('showPlayer'));chip.title=T('showPlayer');chip.classList.toggle('on',on)}
 if(kind!=='time'||wasHidden)layout()}

function show(){hidden=false;updateMini();q('[data-mini=toggle]').focus({preventScroll:true})}
function hide(){hidden=true;updateMini();chip.focus({preventScroll:true})}
function ended(){hidden=false;updateMini();document.getElementById('main')?.focus({preventScroll:true})}

/* One drag engine for both the card and the restore button. A drag only starts after 6px of movement,
   so a tap is never mistaken for a drag. Each element saves to its own key. */
const SAVED={card:[KEY,()=>pos,v=>{pos=v}],chip:[CHIP_KEY,()=>cpos,v=>{cpos=v}]};
function startDrag(e,el,kind){swallow=false;const r=el.getBoundingClientRect();
 drag={el,kind,id:e.pointerId,sx:e.clientX,sy:e.clientY,x0:r.left,y0:r.top,x:r.left,y:r.top,moved:false};
 addEventListener('pointermove',onMove,{passive:false});addEventListener('pointerup',onUp);addEventListener('pointercancel',onCancel)}
function endDrag(keep){if(!drag)return;const d=drag;drag=null;
 removeEventListener('pointermove',onMove);removeEventListener('pointerup',onUp);removeEventListener('pointercancel',onCancel);
 d.el.classList.remove('dragging');try{d.el.releasePointerCapture(d.id)}catch{}
 if(d.moved){swallow=true;if(keep){const[k,,set]=SAVED[d.kind];const f=toFraction(d.x,d.y,box(d.el));set(f);persist(k,f)}}}
function onMove(e){if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;
 if(!drag.moved){if(Math.hypot(dx,dy)<6)return;drag.moved=true;drag.el.classList.add('dragging');try{drag.el.setPointerCapture(e.pointerId)}catch{}}
 e.preventDefault();const c=clampXY(drag.x0+dx,drag.y0+dy,box(drag.el));drag.x=c.x;drag.y=c.y;move(drag.el,c.x,c.y)}
const onUp=e=>{if(drag&&e.pointerId===drag.id)endDrag(true)};
const onCancel=e=>{if(drag&&e.pointerId===drag.id)endDrag(true)};

/* Arrow keys move the grip or the restore button by 12px (48px with Shift). The position is saved at once. */
function nudge(el,kind,e){const step=e.shiftKey?48:12,r=el.getBoundingClientRect(),dx={ArrowLeft:-step,ArrowRight:step}[e.key]||0,dy={ArrowUp:-step,ArrowDown:step}[e.key]||0;
 const c=clampXY(r.left+dx,r.top+dy,box(el));move(el,c.x,c.y);const f=toFraction(c.x,c.y,box(el));const[k,,set]=SAVED[kind];set(f);persist(k,f)}
function key(e){if(!e.key.startsWith('Arrow'))return;if(e.target.closest('.qr-grip')){e.preventDefault();nudge(m,'card',e)}}
function chipKey(e){if(!e.key.startsWith('Arrow'))return;e.preventDefault();nudge(chip,'chip',e)}

function press(e){const b=e.target.closest('[data-mini]');if(!b||b.disabled)return;
 switch(b.dataset.mini){case'toggle':toggle();break;case'prev':go(-1);break;case'next':go(1);break;
  case'hide':hide();break;case'show':show();break;case'stop':stop();break}}
/* The click that follows a real drag is swallowed once. A new press always clears the flag, so a real tap is never lost. */
const eatDragClick=e=>{if(!swallow)return false;swallow=false;e.preventDefault();e.stopPropagation();return true};

export function initMini(){if(wired)return;wired=true;build();
 m.addEventListener('click',e=>{if(eatDragClick(e))return;press(e)},true);
 chip.addEventListener('click',e=>{if(eatDragClick(e))return;press(e)},true);
 m.addEventListener('pointerdown',e=>{swallow=false;if(e.pointerType==='mouse'&&e.button!==0)return;if(e.target.closest('button:not(.qr-grip)'))return;startDrag(e,m,'card')});
 chip.addEventListener('pointerdown',e=>{swallow=false;if(e.pointerType==='mouse'&&e.button!==0)return;startDrag(e,chip,'chip')});
 m.addEventListener('lostpointercapture',e=>{if(e.target===m)endDrag(true)});
 chip.addEventListener('lostpointercapture',e=>{if(e.target===chip)endDrag(true)});
 m.addEventListener('dragstart',e=>e.preventDefault());chip.addEventListener('dragstart',e=>e.preventDefault());
 m.addEventListener('keydown',key);chip.addEventListener('keydown',chipKey);
 addEventListener('resize',later);addEventListener('orientationchange',later);visualViewport?.addEventListener('resize',later);
 addEventListener('hashchange',()=>updateMini());
 onPlayer(k=>{if(k==='stop'){hidden=false;ended()}else updateMini(k)});
 updateMini()}
export const disposeMini=()=>{m?.remove();chip?.remove();probe?.remove();m=chip=probe=null;wired=false};
