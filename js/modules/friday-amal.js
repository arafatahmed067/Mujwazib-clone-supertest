/* Friday Amal card (Gregorian Friday, device local date). Progress: localStorage, reset each Friday. */
const KEY='muwazib.friday.v1';
const DURUDS=[
 {
  "id": "d500",
  "title": "সাল্লাল্লাহু আলাইহি ওয়া সাল্লাম",
  "ar": "صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ",
  "pron": "সাল্লাল্লা-হু ’আলাইহি ওয়া সাল্লাম",
  "mean": "আল্লাহ তাঁর ওপর রহমত ও শান্তি দিন",
  "src": "তিরমিজি ৩৫৪৬",
  "virtue": "নবী ﷺ-এর নাম শুনেও যে দরুদ পড়ে না, তাকে কৃপণ বলা হয়েছে।"
 },
 {
  "id": "d501",
  "title": "উম্মি নবীর দরুদ",
  "ar": "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ النَّبِيِّ الْأُمِّيِّ وَعَلَى آلِ مُحَمَّدٍ",
  "pron": "আল্লা-হুম্মা সাল্লি ’আলা মুহাম্মাদিনিন নাবিয়্যিল উম্মিয়্যি ওয়া ’আলা আ-লি মুহাম্মাদ",
  "mean": "উম্মি নবী মুহাম্মাদ ﷺ ও পরিবারে রহমত দিন",
  "src": "আবু দাউদ ৯৮১",
  "virtue": "হাদিসে বর্ণিত দরুদ।"
 },
 {
  "id": "d64",
  "title": "স্ত্রী ও বংশধরসহ দরুদ",
  "ar": "اللهم صل على محمد وعلى أزواجه وذريته،كما صليت على آل إبراهيم، وبارك على محمد وعلى أزواجه وذريته كما باركت على آل إبراهيم إنك حميد مجيد",
  "pron": "আল্লা-হুম্মা সাল্লি ’আলা মুহাম্মাদিওঁ ওয়া ’আলা আযওয়া-জিহী ওয়া যুররিয়্যাতিহ, কামা সাল্লাইতা ’আলা আ-লি ইবরা-হীম, ওয়া বা-রিক ’আলা মুহাম্মাদিওঁ ওয়া ’আলা আযওয়া-জিহী ওয়া যুররিয়্যাতিহ, কামা বা-রাকতা ’আলা আ-লি ইবরা-হীম, ইন্নাকা হামীদুম মাজীদ",
  "mean": "মুহাম্মাদ ﷺ, তাঁর স্ত্রীগণ ও বংশধরের ওপর রহমত ও বরকত দিন",
  "src": "বুখারি ৩৩৬৯, মুসলিম ৪০৭",
  "virtue": "নবী ﷺ-এর শেখানো দরুদ।"
 },
 {
  "id": "d63",
  "title": "দরুদে ইবরাহিম",
  "ar": "اللهم صل على محمد وعلى آل محمد ، كما صليت على إبراهيم ، وعلى آل إبراهيم ، إنك حميد مجيد ، اللهم بارك على محمد وعلى آل محمد كما باركت على إبراهيم ، وعلى آل إبراهيم إنك حميد مجيد",
  "pron": "আল্লা-হুম্মা সাল্লি ’আলা মুহাম্মাদিওঁ ওয়া ’আলা আ-লি মুহাম্মাদ, কামা সাল্লাইতা ’আলা ইবরা-হীমা ওয়া ’আলা আ-লি ইবরা-হীম, ইন্নাকা হামীদুম মাজীদ। আল্লা-হুম্মা বা-রিক ’আলা মুহাম্মাদিওঁ ওয়া ’আলা আ-লি মুহাম্মাদ, কামা বা-রাকতা ’আলা ইবরা-হীমা ওয়া ’আলা আ-লি ইবরা-হীম, ইন্নাকা হামীদুম মাজীদ",
  "mean": "হে আল্লাহ, মুহাম্মাদ ﷺ ও তাঁর পরিবারে রহমত ও বরকত দিন, যেমন ইবরাহিম (আ.) ও তাঁর পরিবারে দিয়েছেন",
  "src": "বুখারি ৩৩৭০",
  "virtue": "নবী ﷺ-এর শেখানো দরুদ।"
 }
];
const IDS=[...DURUDS.map(d=>d.id),'kahf'];
let open=false,onPage=false,lang='bn',mem=null;
const isFriday=()=>new Date().getDay()===5;
const iso=d=>`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
function load(){
  const date=iso(new Date());
  let s=mem;
  try{s=JSON.parse(localStorage.getItem(KEY))||mem}catch{/* storage blocked: keep in memory */}
  return s&&s.date===date?{date,done:s.done||{},glowOff:!!s.glowOff}:{date,done:{},glowOff:false};
}
function save(s){mem=s;try{localStorage.setItem(KEY,JSON.stringify(s))}catch{/* kept in memory */}}
const check=(s,id,label)=>`<button type="button" class="fa-check${s.done[id]?' on':''}" data-fa="toggle" data-id="${id}" aria-pressed="${!!s.done[id]}" aria-label="${label}">${s.done[id]?'✓':''}</button>`;
function card(tab){
  const fri=isFriday(),shown=tab||open;
  const s=fri?load():{done:{},glowOff:true},n=IDS.filter(i=>s.done[i]).length,all=n===IDS.length,bn=lang!=='en';
  const tx=(b,e)=>bn?b:e;
  return `<section class="fa-card${fri&&!all&&!s.glowOff?' fa-glow':''}${all?' fa-all':''}">
  <${tab?'div':'button type="button" data-fa="open" aria-expanded="'+open+'"'} class="fa-head"><span>🕌 ${tx('শুক্রবারের আমল','Friday Amal')}</span><strong>${fri?`${all?'✓ ':''}${n}/${IDS.length}`:''}</strong>${tab?'</div>':`<span aria-hidden="true">${open?'▴':'▾'}</span></button>`}
  ${all||!fri?'':`<button type="button" class="fa-glowbtn" data-fa="glow" aria-pressed="${!s.glowOff}">${s.glowOff?tx('আলো চালু করুন','Turn glow on'):tx('আলো বন্ধ করুন','Turn glow off')}</button>`}
  ${shown?`<p class="fa-note">${tx('যত বেশি সম্ভব দোয়া করুন, বিশেষ করে জুমার দিন আসরের পর থেকে মাগরিবের আগে পর্যন্ত।','Make as much dua as you can, especially after Asr until Maghrib on Friday.')}</p>
  <ol class="fa-list">${DURUDS.map(d=>`<li class="${s.done[d.id]?'done':''}"><div class="fa-row">${fri?check(s,d.id,d.title):''}<b>${d.title}</b></div>
    <p class="fa-ar" lang="ar" dir="rtl">${d.ar}</p><p><b>${tx('উচ্চারণ','Pronunciation (Bangla)')}:</b> ${d.pron}</p><p><b>${tx('অর্থ','Meaning (Bangla)')}:</b> ${d.mean}</p><p class="muted">${d.virtue} (${d.src})</p></li>`).join('')}
    <li class="${s.done.kahf?'done':''}"><div class="fa-row">${fri?check(s,'kahf',tx('সূরা কাহফ','Surah Al-Kahf')):''}<b>${tx('সূরা আল-কাহফ','Surah Al-Kahf')}</b></div>
    <div class="fa-actions"><button type="button" data-fa="listen">${tx('শুনুন','Listen')}</button><button type="button" data-fa="read">${tx('পড়ুন','Read')}</button></div></li></ol>`:''}
  </section>`;
}
/* On a Friday date, Dhuhr is shown as Jumu'ah / Dhuhr. Labels only: saved data stays 'dhuhr'. */
export const prayerName=(p,t,lang,date=new Date())=>p==='dhuhr'&&date.getDay()===5?(lang!=='en'?'জুমা / যোহর':'Jumu’ah / Dhuhr'):t(p);
/* Salah screen: the card sits at the bottom, Saturday to Thursday only. */
export function fridayHtml(ctx){lang=ctx?.lang||lang;return isFriday()?'':`<div id="fa-slot" data-mode="salah">${card(false)}</div>`}
/* Friday tab page. */
export function fridayView(ctx){lang=ctx?.lang||lang;return `<h1>${lang!=='en'?'শুক্রবার':'Friday'}</h1><div id="fa-slot" data-mode="tab">${card(true)}</div>`}
const tabGlows=()=>{const s=load();return !s.glowOff&&!IDS.every(i=>s.done[i])};
/* Nav tab between Home and Salah, only on Friday (device date, midnight to midnight). */
export function fridayLink(current,language){
  if(!isFriday())return'';
  return `<a class="fa-tab${tabGlows()?' fa-glow':''}" href="#friday"${current==='friday'?' aria-current="page"':''}><span aria-hidden="true">🕌</span><span>${language!=='en'?'শুক্রবার':'Friday'}</span></a>`;
}
function paint(){
  const el=document.getElementById('fa-slot');if(el)el.innerHTML=card(el.dataset.mode==='tab');
  document.querySelector('#nav .fa-tab')?.classList.toggle('fa-glow',tabGlows());
}
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('click',e=>{
    const b=e.target.closest?.('[data-fa]');if(!b)return;
    const a=b.dataset.fa,s=load();
    if(a==='listen'){location.hash='#quran/listen/18';return}
    if(a==='read'){location.hash='#quran/read/18/1';return}
    if(a==='open')open=!open;
    if(a==='toggle'){s.done[b.dataset.id]=!s.done[b.dataset.id];save(s)}
    if(a==='glow'){s.glowOff=!s.glowOff;save(s)}
    paint();
    document.querySelector(`[data-fa="${a}"]${b.dataset.id?`[data-id="${b.dataset.id}"]`:''}`)?.focus({preventScroll:true});
  });
  let day=iso(new Date());
  /* New day: repaint the whole screen so the tab appears or moves under Salah. */
  const roll=()=>{if(iso(new Date())!==day){day=iso(new Date());dispatchEvent(new HashChangeEvent('hashchange'))}};
  document.addEventListener('visibilitychange',roll);
  setInterval(roll,60000)?.unref?.();
}
