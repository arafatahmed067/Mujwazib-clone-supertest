import test from'node:test';import assert from'node:assert';
import{videoId,sectionVideos,groupByCategory,neighbours,embedUrl,SECTIONS}from'../js/services/tutorials.js';
import config from'../js/playlists/tutorial-videos.js';
test('accepts an 11-character ID and common YouTube link forms, rejects everything else',()=>{
 assert.strictEqual(videoId('dQw4w9WgXcQ'),'dQw4w9WgXcQ');assert.strictEqual(videoId('https://youtu.be/dQw4w9WgXcQ?si=abc'),'dQw4w9WgXcQ');
 assert.strictEqual(videoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10'),'dQw4w9WgXcQ');assert.strictEqual(videoId('https://m.youtube.com/embed/dQw4w9WgXcQ'),'dQw4w9WgXcQ');
 assert.strictEqual(videoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'),'dQw4w9WgXcQ');
 assert.strictEqual(videoId('https://example.com/watch?v=dQw4w9WgXcQ'),null);assert.strictEqual(videoId('short'),null);assert.strictEqual(videoId(''),null);assert.strictEqual(videoId(undefined),null);
 assert.strictEqual(videoId('javascript:alert(1)'),null)});
test('the shipped configuration is empty and the page handles that (empty state, not an error)',()=>{
 assert.deepStrictEqual(SECTIONS,['salah','quran']);assert.deepStrictEqual(sectionVideos(config,'salah'),[]);assert.deepStrictEqual(sectionVideos(config,'quran'),[])});
test('broken, duplicate and unknown-section entries are skipped',()=>{
 const cfg={salah:[
  {id:'a',youtube:'dQw4w9WgXcQ',title:'One',category:'Wudu'},
  {id:'a',youtube:'dQw4w9WgXcQ',title:'Duplicate id'},
  {id:'b',youtube:'nope',title:'Bad link'},
  {id:'c',youtube:'aaaaaaaaaaa',title:''},
  {id:'../x',youtube:'aaaaaaaaaaa',title:'Bad id'},
  {id:'d',youtube:'https://youtu.be/bbbbbbbbbbb',title:'Two',language:'xx'}]};
 const v=sectionVideos(cfg,'salah');assert.deepStrictEqual(v.map(x=>x.id),['a','d']);assert.strictEqual(v[1].language,'en');assert.strictEqual(v[0].category,'Wudu');
 assert.deepStrictEqual(sectionVideos(cfg,'other'),[])});
test('videos group by category and neighbours give previous and next within the section',()=>{
 const list=sectionVideos({quran:[{id:'q1',youtube:'aaaaaaaaaaa',title:'A',category:'Letters'},{id:'q2',youtube:'bbbbbbbbbbb',title:'B',category:'Tajweed'},{id:'q3',youtube:'ccccccccccc',title:'C',category:'Letters'}]},'quran');
 assert.deepStrictEqual(groupByCategory(list).map(g=>[g.category,g.items.length]),[['Letters',2],['Tajweed',1]]);
 const n=neighbours(list,'q2');assert.strictEqual(n.prev.id,'q1');assert.strictEqual(n.next.id,'q3');
 assert.strictEqual(neighbours(list,'q1').prev,null);assert.strictEqual(neighbours(list,'q3').next,null)});
test('embeds use the privacy-enhanced domain and never autoplay',()=>{
 const u=embedUrl('dQw4w9WgXcQ');assert.ok(u.startsWith('https://www.youtube-nocookie.com/embed/'));assert.ok(!/autoplay/.test(u))});
