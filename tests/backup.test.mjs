import test from'node:test';import assert from'node:assert';import{createBackup,parseBackup}from'../js/services/backup.js';import{apply}from'../js/services/tracker.js';
const s={theme:'olive',language:'bn',palette:'blue'},r=[apply(null,'2026-01-01','fajr','qada')],good=createBackup(s,r);
test('round trip',()=>assert.deepStrictEqual(parseBackup(JSON.stringify(good)),{settings:s,records:r}));
test('0.5.0 backup keeps records',()=>assert.deepStrictEqual(parseBackup(JSON.stringify({app:'muwazib',backupVersion:1,schemaVersion:1,settings:{theme:'ivory',language:'en'},records:[]})),{settings:{theme:'ivory',language:'en'},records:null}));
test('rejects bad input',()=>{const x=o=>JSON.stringify({...good,...o});for(const[t,m]of[['{',/badJson/],['{}',/notOurs/],[x({backupVersion:9}),/badVersion/],[x({records:[r[0],r[0]]}),/badData/],[x({records:[{...r[0],status:'x'}]}),/badData/]])assert.throws(()=>parseBackup(t),m)});
