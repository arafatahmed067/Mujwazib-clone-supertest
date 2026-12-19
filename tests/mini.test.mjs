import test from'node:test';import assert from'node:assert';
import{parsePos,bounds,place,toFraction,clampXY,DEFAULT_POS}from'../js/quran/mini-pos.js';
import{neighbour}from'../js/quran/logic.js';
const b=bounds({vw:390,vh:780,w:352,h:120,nav:{left:0,top:700,right:390,bottom:780,width:390,height:80}});
test('invalid saved positions give the default corner',()=>{for(const bad of[null,undefined,'garbage','null','[1,2]','{"fx":"a","fy":1}',{fx:NaN,fy:0},{fx:Infinity,fy:0},{}])assert.deepStrictEqual(parsePos(bad),DEFAULT_POS)});
test('saved fractions are clamped to 0..1',()=>{assert.deepStrictEqual(parsePos('{"fx":9,"fy":-3}'),{fx:1,fy:0});assert.deepStrictEqual(parsePos({fx:.25,fy:.5}),{fx:.25,fy:.5})});
test('a bottom bar lowers the free area; the player never overlaps it',()=>{assert.ok(b.maxY+120<=700);assert.ok(place({fx:1,fy:1},b).y+120<=700)});
test('a side bar raises the left limit',()=>{const s=bounds({vw:1100,vh:700,w:352,h:120,nav:{left:0,top:0,right:256,bottom:700,width:256,height:700}});assert.ok(s.minX>=256)});
test('safe-area insets are respected',()=>{const s=bounds({vw:390,vh:780,w:352,h:120,inset:{top:44,bottom:34,left:10,right:10}});assert.ok(s.minY>=52&&s.maxY<=780-120-34-8&&s.minX>=18&&s.maxX<=390-352-18)});
test('positions never leave the bounds, even far outside or on tiny screens',()=>{for(const p of[{fx:0,fy:0},{fx:1,fy:1},{fx:.5,fy:.5}]){const r=place(p,b);assert.ok(r.x>=b.minX&&r.x<=b.maxX&&r.y>=b.minY&&r.y<=b.maxY)}
 const c=clampXY(-900,9000,b);assert.deepStrictEqual(c,{x:b.minX,y:b.maxY});const t=bounds({vw:200,vh:100,w:352,h:120});assert.ok(t.maxX>=t.minX&&t.maxY>=t.minY);assert.ok(Number.isFinite(place({fx:1,fy:1},t).x))});
test('pixels to fractions and back round-trip; a fixed axis maps to the default',()=>{const f=toFraction(20,300,b),r=place(f,b);assert.ok(Math.abs(r.x-20)<=1&&Math.abs(r.y-300)<=1);assert.deepStrictEqual(toFraction(5,5,{minX:8,maxX:8,minY:8,maxY:8}),{fx:1,fy:1})});
test('resizing keeps the relative spot',()=>{const f={fx:.5,fy:.5},a=place(f,b),w=bounds({vw:320,vh:520,w:304,h:120,nav:{left:0,top:440,right:320,bottom:520,width:320,height:80}});const c=place(f,w);assert.ok(c.x>=w.minX&&c.x<=w.maxX&&c.y>=w.minY&&c.y<=w.maxY);assert.notDeepStrictEqual(a,c)});
test('Surah neighbours stop at both ends (no wrap)',()=>{assert.strictEqual(neighbour(1,-1),null);assert.strictEqual(neighbour(114,1),null);assert.strictEqual(neighbour(1,1),2);assert.strictEqual(neighbour(114,-1),113)});
