const base=(process.argv[2]||'https://muwazib.vercel.app').replace(/\/$/,'');
async function check(label,url,test,options){try{const r=await fetch(url,options),ok=r.ok&&await test(r);console.log(ok?'OK  ':'FAIL',label,r.status,url);if(!ok)process.exitCode=1}
 catch(e){console.log('FAIL',label,e.message,url);process.exitCode=1}}
const json=async r=>Array.isArray(await r.json());
const audio=r=>/audio|octet/.test(r.headers.get('content-type'));
await check('direct manifest','https://cdn.islamic.network/quran/info/by-surah/info.json',json);
await check('proxy manifest',base+'/cdn/manifest.json',json);
await check('proxy audio',base+'/cdn/audio/128/ar.alafasy/1.mp3',audio,{headers:{Range:'bytes=0-99'}});
