import{prayerPanelView,bindPrayerPanel}from'./prayer-times.js';/* My Worship: one overview of today's worship. It owns no data. Every number comes from the existing module or service:
   Salah from tracker.js, Quran listening from quran/player.js & reading progress from quran-reading/progress.js,
   Dhikr from services/tasbih.js, Hadith from services/knowledge.js and hadith-progress.js, deeds from the knowledge record. */
import{iso,summarize}from'../services/tracker.js';
import{five,num}from'./salah.js';
import{tasbihLoad}from'./tasbih.js';
import{stats as tasbihStats}from'../services/tasbih.js';
import{setTasbihSnapshot}from'../services/activity.js';
import{datasets,knowledgeLoad,knowledgeState}from'../services/knowledge.js';
import{progress,streaks,nextUnread,DAILY_GOAL}from'../services/hadith-progress.js';
import{player}from'../quran/player.js';
import{surah}from'../quran/surahs.js';
import{getLastRead}from'../quran-reading/progress.js';
let ctx=null,data=null,loading=false,tasbihToday=0,ready=false;
const t=k=>ctx.t(k),N=x=>num(ctx.lang,x),isBn=()=>ctx?.lang==='bn';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
function card(head,body,link){return`<section class="wr-card"><h2>${head}</h2>${body}<p class="wr-foot"><a class="wr-go" href="${link.href}">${link.label}</a></p></section>`}
function body(){
 const records=ctx.records??[],today=iso(new Date()),sum=summarize(records,today),n=sum.level(today);
 const k=knowledgeState(),ids=data?.hadith.entries.map(h=>h.id)??[],deedList=data?.deeds.entries??[];
 const hp=progress(k,today,ids),hs=streaks(k,today),nxt=nextUnread(k,ids);
 const deedIds=new Set(deedList.map(d=>d.id)),doneIds=Object.keys(k.deedsDone).filter(x=>deedIds.has(x)),doneToday=Object.entries(k.deedsDone).filter(([x,d])=>deedIds.has(x)&&d===today).length;
 const surahName=player.started?surah(player.selected):null;
 const lr=getLastRead(),lrSurah=lr?.surah?surah(lr.surah):null;
 const salahRows=`${five(ctx,sum,today)}<p class="wr-kv"><span>${t('streak')}</span><b>${N(sum.current)}</b></p><p class="wr-kv"><span>${isBn()?'সময়মতো ধারা':'On-time streak'}</span><b>${N(sum.onTimeStreak??0)}</b></p><p class="wr-kv"><span>${t('on_time')} / ${t('qada')}</span><b>${N(sum.onTimeTotal??0)} / ${N(sum.qadaTotal??0)}</b></p>`;
 const salah=card(`${t('wr_salah')} <small>${N(n)} / ${N(5)}</small>`,salahRows,{href:'#salah',label:t('wr_openSalah')});
 const qBody=surahName||lrSurah?`${surahName?`<p class="wr-kv"><span>${t('wr_lastSurah')}</span><b>${esc(`${surahName.n}. ${surahName.tr}`)}</b></p>`:''}${lrSurah?`<p class="wr-kv"><span>${isBn()?'সর্বশেষ পড়া':'Last read'}</span><b>${esc(`${lrSurah.n}. ${lrSurah.tr}`)} · ${isBn()?'আয়াত':'Ayah'} ${N(lr.ayah)}</b></p>`:''}`:`<p class="wr-muted">${t('wr_notStarted')}</p>`;
 const quran=card(t('wr_quran'),qBody,{href:'#quran',label:surahName||lrSurah?t('wr_resume'):t('wr_openQuran')});
 const dhikr=card(t('wr_dhikr'),`<p class="wr-kv"><span>${t('wr_todayCount')}</span><b>${N(tasbihToday)}</b></p>`,{href:'#dhikr',label:t('wr_openDhikr')});
 const hadith=card(t('wr_hadith'),`<p class="wr-kv"><span>${t('kn_hadithToday')}</span><b>${N(hp.todayCount)} / ${N(DAILY_GOAL)}</b></p><p class="wr-kv"><span>${t('kn_current')}</span><b>${N(hs.current)}</b></p><p class="wr-kv"><span>${t('wr_unreadLeft')}</span><b>${N(hp.unread)}</b></p>`,{href:nxt?`#knowledge/hadith/${nxt}`:'#knowledge/hadith',label:nxt?t('wr_unreadNext'):t('wr_openHadith')});
 const deeds=card(t('wr_deeds'),`<p class="wr-kv"><span>${t('wr_deedsToday')}</span><b>${N(doneToday)}</b></p><p class="wr-kv"><span>${t('wr_deedsPending')}</span><b>${N(Math.max(0,deedList.length-doneIds.length))}</b></p>`,{href:'#knowledge/deeds',label:t('wr_openDeeds')});
 return`${prayerPanelView(ctx.lang,paint)}<div class="wr-grid">${salah}${quran}${hadith}${deeds}${dhikr}</div><p class="wr-note">${t('wr_note')}</p>`
}
function paint(){const el=document.querySelector('#wr-root');if(el&&ctx)el.innerHTML=shell()}
function shell(){return`<h1>${t('wr_title')}</h1>`+(data?body():`<p class="wr-muted">${t('kn_loading')}</p>`)}
export const worshipView=c=>{ctx={...c};ensure();return`<div id="wr-root">${shell()}</div>`};
async function ensure(){if(ready||loading)return;loading=true;try{const[d,td]=await Promise.all([datasets(),tasbihLoad(),knowledgeLoad()]);data=d;setTasbihSnapshot(td);tasbihToday=tasbihStats(td,iso(new Date())).today}catch(e){console.warn(e)}loading=false;ready=!!data;paint()}
export async function worshipInit(){bindPrayerPanel()}
