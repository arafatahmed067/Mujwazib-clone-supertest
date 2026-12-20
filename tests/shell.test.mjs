import test from'node:test';import assert from'node:assert';import{readFileSync as read,readdirSync as ls,existsSync}from'node:fs';
import en from'../js/i18n/en.js';import bn from'../js/i18n/bn.js';
const root=new URL('../',import.meta.url);
test('English and Bangla have the same keys',()=>assert.deepStrictEqual(Object.keys(bn).sort(),Object.keys(en).sort()));
test('every app file is cached for offline use',()=>{const sw=read(new URL('service-worker.js',root),'utf8').split('\n')[0];
 for(const d of['js','js/core','js/services','js/quran','js/modules','js/i18n','js/playlists','css','assets/icons','assets/fonts'])
  for(const f of ls(new URL(d,root)))if(/\.(js|css|png|woff2)$/.test(f))assert.ok(sw.includes(`'${d}/${f}'`),d+'/'+f)});

/* Every module that any module imports must be in the offline file list, otherwise the app breaks offline after an update. */
test('every imported script is cached for offline use',()=>{const sw=read(new URL('service-worker.js',root),'utf8').split('\n')[0];
 const walk=d=>ls(new URL(d+'/',root),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(d+'/'+e.name):[d+'/'+e.name]);
 for(const f of walk('js').filter(f=>f.endsWith('.js'))){assert.ok(sw.includes(`'${f}'`),f+' missing from service-worker.js');
  for(const m of read(new URL(f,root),'utf8').matchAll(/from\s*['"](\.[^'"]+)['"]/g)){const to=new URL(m[1],new URL(f,root));const rel=to.pathname.slice(root.pathname.length);assert.ok(sw.includes(`'${rel}'`),`${f} imports ${rel}, not cached`)}}});
test('the offline list names only files that exist',()=>{const sw=read(new URL('service-worker.js',root),'utf8').split('\n')[0];
 for(const m of sw.matchAll(/'([^']+\.[a-z0-9]+)'/g)){if(m[1].startsWith('muwazib'))continue;assert.ok(existsSync(new URL(m[1],root)),m[1]+' is listed but missing')}});
test('the offline cache is versioned for this release',()=>{const sw=read(new URL('service-worker.js',root),'utf8');assert.match(sw,/muwazib-shell-0\.21\.2/)});
/* Every interface string a script asks for must exist in English (and so, by the test above, in Bangla). */
test('every literal translation key used in the code exists',()=>{const walk=d=>ls(new URL(d+'/',root),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(d+'/'+e.name):[d+'/'+e.name]);const miss=[];
 for(const f of walk('js').filter(f=>f.endsWith('.js')&&!f.startsWith('js/i18n')))for(const m of read(new URL(f,root),'utf8').matchAll(/\bt\('([A-Za-z0-9_]+)'\)/g))if(!(m[1] in en))miss.push(f+': '+m[1]);
 assert.deepStrictEqual(miss,[])});
