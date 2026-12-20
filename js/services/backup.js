import{THEMES,STYLES,LANGS,PALETTES,VERSION}from'../config.js';
import{valid}from'./tasbih.js';
import{validKnowledge,upgradeKnowledge}from'./knowledge.js';
import{validRecord}from'./tracker.js';
import{validateUserData}from'./user-data.js';
export const createBackup=(s,records=[],tasbih,knowledge,userData)=>({
  app:'muwazib',
  backupVersion:4,
  appVersion:VERSION,
  createdAt:new Date().toISOString(),
  schemaVersion:2,
  settings:{theme:s.theme,language:s.language,palette:s.palette,...(s.style&&STYLES.includes(s.style)?{style:s.style}:{}),...(typeof s.calm==='boolean'?{calm:s.calm}:{})},
  records,
  ...(tasbih?{tasbih}:{}),
  ...(knowledge?{knowledge}:{}),
  ...(userData!==undefined?{userData}:{})
});
export function parseBackup(text){
  let b;
  try{b=JSON.parse(text)}catch{throw new Error('badJson')}
  if(b?.app!=='muwazib')throw new Error('notOurs');
  const old=b.backupVersion===1&&b.schemaVersion===1;
  const modern=(b.backupVersion===2||b.backupVersion===3||b.backupVersion===4)&&b.schemaVersion===2;
  if(!old&&!modern)throw new Error('badVersion');
  const s=b.settings,r=b.records;
  if(!s||!THEMES.includes(s.theme)||!LANGS.includes(s.language)||!Array.isArray(r)||(s.style!==undefined&&!STYLES.includes(s.style))||(s.calm!==undefined&&typeof s.calm!=='boolean'))throw new Error('badData');
  if(old?r.length:!PALETTES.includes(s.palette)||!r.every(validRecord)||new Set(r.map(x=>x.id)).size!==r.length)throw new Error('badData');
  const v3plus=b.backupVersion===3||b.backupVersion===4;
  const extra=v3plus&&b.tasbih!==undefined;
  if(extra&&!valid(b.tasbih))throw new Error('badData');
  const kExtra=v3plus&&b.knowledge!==undefined;
  if(kExtra&&!validKnowledge(b.knowledge))throw new Error('badData');
  const uExtra=b.backupVersion===4&&b.userData!==undefined;
  const userData=uExtra?validateUserData(b.userData):undefined;
  return{
    ...(extra?{tasbih:b.tasbih}:{}),
    ...(kExtra?{knowledge:upgradeKnowledge(b.knowledge)}:{}),
    ...(uExtra?{userData}:{}),
    settings:{theme:s.theme,language:s.language,...(old?{}:{palette:s.palette}),...(s.style!==undefined?{style:s.style}:{}),...(s.calm!==undefined?{calm:s.calm}:{})},
    records:old?null:r
  };
}
