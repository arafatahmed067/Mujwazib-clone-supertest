import test from'node:test';import assert from'node:assert';
/* knowledge.js touches no DOM on import, so the address helpers can be tested directly. */
const{parseKnowledgeHash:parse,knowledgeHash:make}=await import('../js/modules/knowledge.js');
test('addresses parse to the right screen',()=>{assert.deepStrictEqual(parse('#knowledge'),{page:'home'});assert.deepStrictEqual(parse('#knowledge/hadith'),{page:'hadith'});
 assert.deepStrictEqual(parse('#knowledge/hadith/hdt-4560'),{page:'hadith',id:'hdt-4560'});assert.deepStrictEqual(parse('#knowledge/deeds/deed-1'),{page:'deeds',id:'deed-1'});
 assert.deepStrictEqual(parse('#knowledge/names'),{page:'names'});assert.deepStrictEqual(parse('#knowledge/dhikr'),{page:'dhikr'})});
test('unknown pages, ids on pages without detail, and bad ids fall back safely',()=>{assert.deepStrictEqual(parse('#knowledge/zzz/1'),{page:'home'});assert.deepStrictEqual(parse('#knowledge/names/5'),{page:'names'});
 assert.deepStrictEqual(parse('#knowledge/hadith/<x>'),{page:'hadith'});assert.deepStrictEqual(parse('#home'),{page:'home'});assert.deepStrictEqual(parse(undefined),{page:'home'})});
test('make and parse round-trip',()=>{for(const r of[{page:'home'},{page:'hadith'},{page:'hadith',id:'hdt-1'},{page:'deeds',id:'a_b'},{page:'names'},{page:'dhikr'}])assert.deepStrictEqual(parse(make(r)),r)});
test('the Read section has its own address and takes no id (a read Hadith opens on the Hadith page)',()=>{assert.deepStrictEqual(parse('#knowledge/read'),{page:'read'});assert.deepStrictEqual(parse('#knowledge/read/hdt-1'),{page:'read'});assert.deepStrictEqual(parse(make({page:'read'})),{page:'read'})});
