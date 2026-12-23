export const VERSION='0.28.0';
export const THEMES=['emerald','ivory','olive'];
export const STYLES=['glass','clay'];
export const PALETTES=['green','gold','blue','plum'];
export const LANGS=['en','bn'];
export const DEFAULTS={theme:'emerald',style:'glass',language:'en',palette:'green',calm:false};
/* Set enabled:false to hide an area. Stored data is never touched. */
export const AREAS=['salah','worship','quran','dhikr','knowledge','activities','akhirah','ramadan'].map(id=>({id,enabled:true}));
export const planned=()=>AREAS.filter(a=>a.enabled).map(a=>a.id);
export const FEEDBACK_URL='';
