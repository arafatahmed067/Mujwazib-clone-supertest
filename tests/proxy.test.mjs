import test from'node:test';import assert from'node:assert';import{readFileSync}from'node:fs';
import{cdnFetch}from'../js/quran/catalogue.js';
const U='https://cdn.islamic.network/quran/info/by-surah/info.json',A='https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/1.mp3';
const run=async(url,direct,options)=>{const calls=[];globalThis.fetch=async u=>{calls.push(u);if(calls.length>1)return{ok:true};return direct()};await cdnFetch(url,options);return calls};
test('direct success never uses the proxy',async()=>assert.equal((await run(U,()=>({ok:true}))).length,1));
test('non-OK and thrown errors use root-relative proxy URLs',async()=>{
 assert.equal((await run(U,()=>({ok:false,status:503})))[1],'/cdn/manifest.json');
 assert.equal((await run(A,()=>{throw new TypeError('cors')}))[1],'/cdn/audio/128/ar.alafasy/1.mp3')});
test('a cancelled request is not retried',async()=>{const c=new AbortController();let n=0;
 globalThis.fetch=async()=>{n++;c.abort();throw new DOMException('x','AbortError')};
 await assert.rejects(cdnFetch(A,{signal:c.signal}));assert.equal(n,1)});
test('vercel.json rewrites both proxy paths',()=>{const r=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url))).rewrites;
 assert.deepStrictEqual(r.map(x=>x.source),['/cdn/manifest.json','/cdn/audio/:path*'])});
