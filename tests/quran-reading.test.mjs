import test from'node:test';import assert from'node:assert';
import{SURAHS,surah}from'../js/quran/surahs.js';
import{SOURCE,chapterUrl,validateChapter}from'../js/quran-reading/source.js';

/* SHAPE FIXTURE ONLY. These strings are not Quran text. They exercise the validator's rules
   for the verified chapter shape: {id, verses:[{id,text,translation}], total_verses}. */
const AR='ٱلرَّحۡمَٰنُ', BN='বাংলা অনুবাদ';
const chapter=(n,overrides={})=>{const c=surah(n);return{id:n,name:'x',total_verses:c.ayahs,
 verses:Array.from({length:c.ayahs},(_,i)=>({id:i+1,text:AR,translation:BN})),...overrides}};

test('A the Ayah total across all 114 Surahs is exactly 6236', ()=>{
 assert.equal(SURAHS.length,114);
 assert.equal(SURAHS.reduce((a,s)=>a+s.ayahs,0),6236);
});

test('B the reading source is pinned to an exact version, never @latest', ()=>{
 assert.equal(SOURCE.version,'3.1.2');
 assert.ok(!/latest/.test(SOURCE.base));
 assert.equal(chapterUrl(1),'https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/chapters/bn/1.json');
});

test('C a complete, consistent chapter validates into ordered Arabic and Bangla pairs', ()=>{
 const v=validateChapter(chapter(1),1);
 assert.equal(v.length,7);
 assert.deepEqual(v[0],{surah:1,ayah:1,arabic:AR,bangla:BN});
});

test('D an ayah count that differs from the surah metadata is rejected', ()=>{
 const c=chapter(1);c.verses.pop();
 assert.throws(()=>validateChapter(c,1),/invalid: ayah count/);
});

test('E wrong surah id is rejected (no index-based matching)', ()=>{
 assert.throws(()=>validateChapter(chapter(1,{id:2}),1),/invalid: surah id/);
});

test('F out-of-sequence ayah ids are rejected', ()=>{
 const c=chapter(1);c.verses[3].id=9;
 assert.throws(()=>validateChapter(c,1),/invalid: ayah sequence/);
});

test('G missing Arabic is rejected', ()=>{
 const c=chapter(1);c.verses[0].text='';
 assert.throws(()=>validateChapter(c,1),/invalid: arabic/);
});

test('H a non-Bangla translation is rejected, so an English edition can never be shown as Bangla', ()=>{
 const c=chapter(1);c.verses[2].translation='In the name of God';
 assert.throws(()=>validateChapter(c,1),/invalid: bangla/);
});

test('I a non-object or missing verses array is rejected', ()=>{
 assert.throws(()=>validateChapter(null,1),/invalid/);
 assert.throws(()=>validateChapter({id:1},1),/invalid: no verses/);
});
