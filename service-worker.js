const CACHE='muwazib-shell-0.20.0',FILES=['./','index.html','offline.html','manifest.json','assets/brand/app-icon.svg','assets/brand/logo-mono.svg','assets/brand/logo-on-dark.svg','assets/brand/logo-on-light.svg','assets/brand/symbol.png','assets/brand/symbol.svg','assets/fonts/bengali-400.woff2','assets/fonts/bengali-600.woff2','assets/fonts/latin-400.woff2','assets/fonts/latin-600.woff2','assets/fonts/serif-bengali.woff2','assets/fonts/serif-latin.woff2','assets/icons/192.png','assets/icons/512.png','assets/icons/favicon.png','assets/icons/maskable.png','css/app.css','css/clay.css','css/nav-motion.css','js/app.js','js/config.js','js/core/registry.js','js/i18n/bn.js','js/i18n/en.js','js/modules/home.js','js/modules/icons.js','js/modules/index.js','js/modules/salah.js','js/modules/quran.js','js/modules/settings.js','js/services/backup.js','js/quran/downloads.js','js/quran/catalogue.js','js/quran/picker.js','js/quran/logic.js','js/quran/player.js','js/quran/mini.js','js/quran/mini-pos.js','js/quran/surahs.js','js/quran-reading/source.js','js/quran-reading/store.js','js/quran-reading/view.js','js/services/database.js','js/services/pwa.js','js/services/quran-store.js','js/services/theme.js','js/services/tracker.js','js/theme-boot.js','js/modules/tasbih.js','js/services/tasbih.js','js/modules/knowledge.js','js/services/knowledge.js','data/hadith.json','data/beneficial-deeds.json','data/dhikr.json','data/99-names-of-allah.json','js/modules/learn.js','js/playlists/quran-playlists.js','js/playlists/salah-playlists.js','js/playlists/tutorial-videos.js','js/modules/worship.js','js/services/hadith-progress.js','js/services/tutorials.js','js/modules/learn-player.js','js/services/youtube-url.js','js/services/youtube-player.js','js/services/playlists.js','js/services/media-format.js','js/services/motion.js','js/services/lens.js','js/quran-reading/progress.js','js/services/hero-hadith.js','js/services/activity.js','js/services/hijri.js','js/playlists/youtube-config.js','js/modules/dhikr-library.js','js/services/dhikr.js','data/deenone-duas.json','assets/fonts/arabic-400.woff2','css/upgrade-20.css','js/services/ummah-api.js','js/services/location.js','js/quran-reading/juz.js','js/modules/hadith-library.js','js/modules/dua-library.js','js/modules/prayer-times.js','js/modules/ramadan.js','js/quran-reading/bn-translit.js','js/quran-reading/tafsir.js'];
const NETWORK_FIRST=new Set(['/','/index.html','/manifest.json','/js/config.js','/js/app.js']);
addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('muwazib-shell-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
addEventListener('message',e=>{if(e.data==='skip')skipWaiting()});
addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.origin!==location.origin||u.pathname.includes('/cdn/'))return;
  const rel=u.pathname.replace(/^\/muwazib/,'')||'/';
  const isFresh=r.mode==='navigate'||NETWORK_FIRST.has(rel)||rel.endsWith('/index.html')||rel.endsWith('/js/config.js')||rel.endsWith('/js/app.js')||rel.endsWith('/manifest.json');
  if(isFresh){
    e.respondWith(caches.open(CACHE).then(async c=>{
      try{
        const net=await fetch(r,{cache:'no-store'});
        if(net&&net.ok)c.put(r,net.clone());
        return net;
      }catch{
        return (await c.match(r,{ignoreSearch:true}))||(r.mode==='navigate'?await c.match('index.html'):null)||(r.mode==='navigate'?await c.match('offline.html'):null)||Response.error();
      }
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c=>await c.match(r,{ignoreSearch:true})||fetch(r).catch(()=>r.mode==='navigate'?c.match('offline.html'):Response.error())));
});
/* 0.20.0 Turn 2: network-first shell for instant mobile updates + bn-translit.js + tafsir.js */
