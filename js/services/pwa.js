export const pwa={installEvent:null,waiting:null,installed:matchMedia('(display-mode: standalone)').matches};
export function startPwa(changed){
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();pwa.installEvent=e;changed()});
 addEventListener('appinstalled',()=>{pwa.installed=true;pwa.installEvent=null;changed()});
 navigator.serviceWorker?.register('service-worker.js').then(r=>{const ready=w=>{pwa.waiting=w;changed()};
  if(r.waiting)ready(r.waiting);
  r.addEventListener('updatefound',()=>{const w=r.installing;w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)ready(w)})})}).catch(()=>{})}
export async function install(){const e=pwa.installEvent;pwa.installEvent=null;e.prompt();return(await e.userChoice).outcome}
export function update(failed){const timer=setTimeout(failed,8000);
 navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);location.reload()},{once:true});
 pwa.waiting.postMessage('skip')}
