import test from'node:test';import assert from'node:assert';import{createRegistry}from'../js/core/registry.js';
test('disabled, failing and dependent modules stay isolated',async()=>{console.warn=()=>{};
 const v=()=>'';const r=createRegistry([{id:'core',view:v},{id:'off',enabled:false,view:v},{id:'needsOff',requires:['off'],view:v},
 {id:'bad',view:v,init(){throw 1}},{id:'needsBad',requires:['bad'],view:v},{id:'noStore',stores:['audio'],view:v}]);
 await r.start();assert.ok(r.view('core'));for(const id of['off','needsOff','bad','needsBad','noStore'])assert.equal(r.view(id),undefined)});
