// Damit die App auch ohne Netz startet. Große Dateien kommen aus dem Speicher, der Rest wird aktualisiert.
const C='karten-ordner-18',GROSS=/tesseract|worker\.min|traineddata|woff2|icon/;
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(['./','karten.js','scan.js','app.js','stadion.jpg','leder.jpg','saira-condensed-latin-600-normal.woff2','saira-condensed-latin-700-normal.woff2','tesseract.min.js','worker.min.js','tesseract-core-simd-lstm.wasm.js','eng.traineddata.gz'])))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('karten-ordner-')&&n!==C).map(n=>caches.delete(n)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const netz=()=>fetch(GROSS.test(u.pathname)||e.request.mode==='navigate'?e.request:new Request(e.request,{cache:'no-store'})).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r});
  e.respondWith(GROSS.test(u.pathname)?caches.match(e.request).then(r=>r||netz()):netz().catch(()=>caches.match(e.request,{ignoreSearch:true})))});
