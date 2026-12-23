import test from'node:test';import assert from'node:assert';
import{SURAHS,SURAH_COUNT,surah}from'../js/quran/surahs.js';
import{pad3,searchSurahs,neighbour,resumePoint,formatTime,percent}from'../js/quran/logic.js';
import{STORE_NAMES,SCHEMA_VERSION}from'../js/services/database.js';
import{parseManifest,urlFor,readJson}from'../js/quran/catalogue.js';
import{createRegistry}from'../js/core/registry.js';

test('A exactly 114 Surahs, numbered 1 to 114 in canonical order',()=>{
 assert.equal(SURAH_COUNT,114);assert.equal(SURAHS.length,114);
 SURAHS.forEach((s,i)=>assert.equal(s.n,i+1));
 assert.equal(SURAHS[0].tr,'Al-Fatihah');assert.equal(SURAHS[113].tr,'An-Nas')});
test('B no duplicate numbers or transliterations, and every field is filled',()=>{
 assert.equal(new Set(SURAHS.map(s=>s.n)).size,114);
 assert.equal(new Set(SURAHS.map(s=>s.tr)).size,114);
 for(const s of SURAHS){assert.ok(s.ar&&s.tr&&s.en,'names '+s.n);assert.ok(Number.isInteger(s.ayahs)&&s.ayahs>0,'ayahs '+s.n);assert.ok(['Makki','Madani'].includes(s.type),'type '+s.n)}});
test('C ayah counts add up to the standard 6236 and known values hold',()=>{
 assert.equal(SURAHS.reduce((a,s)=>a+s.ayahs,0),6236);
 assert.equal(surah(2).ayahs,286);assert.equal(surah(112).ayahs,4);assert.equal(surah(108).ayahs,3)});
test('D revelation types: 28 Madani, 86 Makki',()=>{
 assert.equal(SURAHS.filter(s=>s.type==='Madani').length,28);
 assert.equal(SURAHS.filter(s=>s.type==='Makki').length,86);
 assert.equal(surah(2).type,'Madani');assert.equal(surah(1).type,'Makki')});
test('E Arabic names are present for every Surah',()=>{for(const s of SURAHS)assert.match(s.ar,/[\u0600-\u06FF]/,'ar '+s.n)});

test('F catalogue: manifest tree gives verified URLs only',()=>{
 const d=parseManifest([{type:'directory',name:'root',contents:[{type:'directory',name:'128',contents:[{type:'directory',name:'ar.alafasy',contents:[{type:'file',name:'1.mp3'},{type:'file',name:'999.mp3'}]}]}]}]);
 assert.equal(urlFor(1,'ar.alafasy',d),'https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/1.mp3');
 assert.equal(urlFor(2,'ar.alafasy',d),null);assert.equal(urlFor(1,'ar.nobody',d),null);assert.deepStrictEqual(parseManifest({}),{})});

test('J search by English name, transliteration, number and Arabic',()=>{
 assert.deepStrictEqual(searchSurahs(SURAHS,'').length,114);
 assert.deepStrictEqual(searchSurahs(SURAHS,'  ').length,114);
 assert.equal(searchSurahs(SURAHS,'fatihah')[0].n,1);
 assert.equal(searchSurahs(SURAHS,'Al-Fatihah')[0].n,1);
 assert.equal(searchSurahs(SURAHS,'opening')[0].n,1);
 assert.equal(searchSurahs(SURAHS,'114')[0].tr,'An-Nas');
 assert.equal(searchSurahs(SURAHS,'2').length,1);
 assert.equal(searchSurahs(SURAHS,'الإخلاص')[0].n,112);
 assert.equal(searchSurahs(SURAHS,'zzz-no-such-name').length,0);
 assert.equal(searchSurahs(SURAHS,'9999').length,0)});

test('K previous and next follow canonical order and stop at the ends',()=>{
 assert.equal(neighbour(1,-1),null);assert.equal(neighbour(1,1),2);assert.equal(neighbour(114,1),null);assert.equal(neighbour(114,-1),113)});
test('L resume point: early and near-finished positions restart, middle positions are kept',()=>{
 assert.equal(resumePoint(3,600),0);assert.equal(resumePoint(120,600),120);assert.equal(resumePoint(597,600),0);
 assert.equal(resumePoint(NaN,600),0);assert.equal(resumePoint(50,0),50)});
test('M time display for minutes and hours, and bad values',()=>{
 assert.equal(formatTime(0),'0:00');assert.equal(formatTime(65.9),'1:05');assert.equal(formatTime(3725),'1:02:05');
 assert.equal(formatTime(NaN),'0:00');assert.equal(formatTime(-4),'0:00');assert.equal(percent(30,120),25);assert.equal(percent(5,0),0)});

test('N database: Quran stores are added as migration 3 and listed for the registry',()=>{
 assert.equal(SCHEMA_VERSION,3);assert.deepStrictEqual(STORE_NAMES,['settings','prayers','quran','audio'])});
test('O registry keeps the Quran module only when its stores are declared',()=>{
 const v=()=>'';const withStores=createRegistry([{id:'quran',stores:['quran','audio'],view:v}],STORE_NAMES);
 assert.ok(withStores.view('quran'));
 const without=createRegistry([{id:'quran',stores:['quran','audio'],view:v}]);
 assert.equal(without.view('quran'),undefined)});

test('P manifest with trailing commas and a report entry still parses',()=>{
 const d=parseManifest(readJson('[{"type":"directory","name":"r","contents":[{"type":"directory","name":"128","contents":[{"type":"directory","name":"ar.x","contents":[{"type":"file","name":"1.mp3"},]}]}]},{"type":"report","files":1},]'));
 assert.ok(urlFor(1,'ar.x',d))});

test('Q search tolerates spelling, spaces and Arabic vowel marks',()=>{
 for(const[q,n]of[['Al-Fatiha',1],['Al Baqarah',2],['  rahman ',55],['Yasin',36],['36',36],['الفاتحة',1],['الْفَاتِحَة',1],['٣٦',36]])assert.equal(searchSurahs(SURAHS,q)[0]?.n,n,q)});
