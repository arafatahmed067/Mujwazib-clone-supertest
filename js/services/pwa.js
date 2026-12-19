const AUTO_KEY='muwazib-auto-update-v1';
export const isAutoUpdateEnabled=()=>{try{return localStorage.getItem(AUTO_KEY)!=='false'}catch{return true}};
export const setAutoUpdateEnabled=v=>{try{localStorage.setItem(AUTO_KEY,v?'true':'false')}catch{}};
export const pwa={installEvent:null,waiting:null,reg:null,installed:matchMedia('(display-mode: standalone)').matches};
export function triggerUpdateCheck(){
  if(!pwa.reg)return Promise.resolve(false);
  return pwa.reg.update().then(()=>{
    if(pwa.reg.waiting){pwa.waiting=pwa.reg.waiting;return true;}
    return false;
  }).catch(()=>false);
}
export async function hardRefreshApp(){
  try{
    if('serviceWorker' in navigator){
      const regs=await navigator.serviceWorker.getRegistrations();
      for(const r of regs){await r.update().catch(()=>{});if(r.waiting){r.waiting.postMessage('skip');}}
      for(const r of regs){await r.unregister().catch(()=>{});}
    }
    if('caches' in window){
      const keys=await caches.keys();
      await Promise.all(keys.filter(k=>k.startsWith('muwazib-shell-')).map(k=>caches.delete(k)));
    }
  }catch{}
  const url=new URL(location.href);
  url.searchParams.set('_v',String(Date.now()));
  location.replace(url.toString());
}
export function startPwa(changed){
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();pwa.installEvent=e;changed()});
  addEventListener('appinstalled',()=>{pwa.installed=true;pwa.installEvent=null;changed()});
  navigator.serviceWorker?.register('service-worker.js',{updateViaCache:'none'}).then(r=>{
    pwa.reg=r;
    const ready=w=>{pwa.waiting=w;changed()};
    if(r.waiting)ready(r.waiting);
    r.addEventListener('updatefound',()=>{
      const w=r.installing;
      if(!w)return;
      w.addEventListener('statechange',()=>{
        if(w.state==='installed'&&navigator.serviceWorker.controller){
          ready(w);
        }
      });
    });
    if(isAutoUpdateEnabled()){
      r.update().catch(()=>{});
      document.addEventListener('visibilitychange',()=>{
        if(!document.hidden&&isAutoUpdateEnabled())r.update().catch(()=>{});
      });
      addEventListener('online',()=>{
        if(isAutoUpdateEnabled())r.update().catch(()=>{});
      });
    }
  }).catch(()=>{});
  navigator.serviceWorker?.addEventListener('controllerchange',()=>{
    if(pwa.waiting)location.reload();
  });
}
export async function install(){const e=pwa.installEvent;pwa.installEvent=null;e.prompt();return(await e.userChoice).outcome}
export function update(failed){
  const timer=setTimeout(failed,8000);
  navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);location.reload()},{once:true});
  pwa.waiting.postMessage('skip');
}