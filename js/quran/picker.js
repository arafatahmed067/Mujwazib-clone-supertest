import{fold}from'./logic.js';
/* Searchable reciter sheet. It lives on <body>, so screen repaints never close it. source() supplies current data. */
let dlg,source;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export function refreshPicker(){if(!dlg?.open)return;const{items,current,state,t}=source(),q=fold(dlg.querySelector('input').value);
 const list=items.filter(i=>!q||fold(i.name+i.id).includes(q)||fold(i.ar).includes(q));
 dlg.querySelector('.pk-list').innerHTML=list.length?list.map(i=>`<button class="pk-item" data-id="${esc(i.id)}" aria-pressed="${i.id===current}"><span><b>${esc(i.name)}</b><small>${esc(i.ar||i.id)}</small></span><span aria-hidden="true">${i.id===current?'✓':''}</span></button>`).join(''):`<p class="pk-note" role="status">${t(state==='loading'?'loadingAudio':state==='error'?'catNet':'noResults')}</p>${state==='error'?`<button data-retry>${t('retry')}</button>`:''}`}
export function openPicker(get,onPick,onRetry){source=get;const{t}=get();dlg?.remove();dlg=document.createElement('dialog');dlg.className='pk';dlg.setAttribute('aria-label',t('reciter'));
 dlg.innerHTML=`<div class="pk-head"><input type="search" placeholder="${t('searchReciter')}" aria-label="${t('searchReciter')}" autocomplete="off" enterkeyhint="search"><button data-close aria-label="${t('close')}">✕</button></div><div class="pk-list"></div>`;
 document.body.append(dlg);dlg.addEventListener('input',refreshPicker);
 dlg.addEventListener('click',e=>{const item=e.target.closest('[data-id]');if(item){dlg.close();onPick(item.dataset.id)}else if(e.target.closest('[data-retry]'))onRetry();else if(e.target===dlg||e.target.closest('[data-close]'))dlg.close()});
 dlg.showModal();refreshPicker()}
export const closePicker=()=>dlg?.close();
