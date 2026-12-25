import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/services/dhikr.js';

const old = D.prepare({
 dataset:{id:'legacy'}, categories:[{id:1,name:'Old',nameEn:'Old'}],
 entries:[{id:'dk-1',gid:1,cat:1,cats:[1],name:'Old waking dua',ar:'الْحَمْدُ لِلَّهِ',ref:'Sahih al-Bukhari 6314',bn:'পুরোনো অনুবাদ'}]
});
const curated = D.prepare({
 dataset:{id:'muwazib-dhikr',version:'1.0.0'},
 categories:[
  {id:1,name:'জাগ্রত',nameEn:'Waking Up'},
  {id:2,name:'সকাল',nameEn:'Morning Adhkar'},
  {id:3,name:'সন্ধ্যা',nameEn:'Evening Adhkar'},
  {id:4,name:'ঘুম',nameEn:'Sleeping'},
  {id:10,name:'সালাতের পর',nameEn:'After Obligatory Prayers'}
 ],
 entries:[
  {id:'dh-001',gid:1,sid:1,cat:1,cats:[1],name:'নতুন জাগ্রত দু‘আ',grp:'ঘুম ও জাগ্রত',ar:'الْحَمْدُ لِلَّهِ',tr:'আলহামদু',bn:'নতুন অনুবাদ',en:'All praise is for Allah',ref:'Sahih al-Bukhari 6314',count:1,countNote:'Read once.',occasion:'Upon waking',srcs:['https://sunnah.com/bukhari:6314'],sources:[{type:'hadith',name:'Sahih al-Bukhari',reference:'6314',url:'https://sunnah.com/bukhari:6314',grades:[{grade:'Sahih',gradedBy:'Collection'}]}],authenticity:{grades:[{grade:'Sahih',gradedBy:'Collection'}]},trSource:'Editorial',note:'Narration note'},
  {id:'dh-002',gid:1,sid:2,cat:2,cats:[2],name:'সকালের যিকর',grp:'সকাল',ar:'سُبْحَانَ اللَّهِ',tr:'সুবহানাল্লাহ',bn:'আল্লাহ পবিত্র',en:'Glory be to Allah',ref:'Test ref',count:null,countNote:'No prescribed number in source.',occasion:'Morning'}
 ]
});

test('curated dhikr schema keeps dh IDs, duplicate gids, sources and repetition data',()=>{
 assert.equal(curated.total,2);
 assert.equal(curated.problems.length,0);
 assert.equal(curated.byId.get('dh-001').rep,1);
 assert.equal(curated.byId.get('dh-002').rep,0);
 assert.equal(curated.byId.get('dh-001').sources[0].grades[0].grade,'Sahih');
 assert.equal(curated.byId.get('dh-001').note,'Narration note');
 assert.equal(curated.catById.get(1).n,1);
 assert.equal(D.parseDhikrId('dh-001').view,'entry');
});

test('curated daily occasions are category-driven, not tied to legacy category IDs',()=>{
 assert.deepEqual(D.occasions(curated).map(o=>o.key),['waking','morning','evening','sleep','after-salah']);
 assert.deepEqual(D.occasionEntries(curated,'waking').map(e=>e.id),['dh-001']);
 assert.deepEqual(D.occasionEntries(curated,'morning').map(e=>e.id),['dh-002']);
 assert.deepEqual(D.dailyCats(curated),[1,2,3,4,10]);
});

test('legacy saved IDs migrate only on unique exact Arabic + reference matches',()=>{
 // Build the migration map from the actual legacy and curated records, not from numeric ID assumptions.
 curated.legacyIdMap=D.buildLegacyIdMap(old,curated);
 assert.deepEqual(curated.legacyIdMap,{'dk-1':'dh-001'});
 const k={dhikrFav:['dk-1','dk-999'],dhikrLog:{'2026-12-18':['dk-1','dk-999']},dhikrPrefs:{arSize:3,en:'on'},favorites:{hadith:['h1']}};
 assert.equal(D.migrateDhikrState(k,curated),2);
 assert.deepEqual(k.dhikrFav,['dh-001','dk-999']);
 assert.deepEqual(k.dhikrLog['2026-12-18'],['dh-001','dk-999']);
 assert.deepEqual(k.dhikrPrefs,{arSize:3,en:'on'});
 assert.deepEqual(k.favorites,{hadith:['h1']});
});
