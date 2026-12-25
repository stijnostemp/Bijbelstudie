// Service worker voor offline gebruik.
// - De app zelf (index.html, offline.js, iconen) wordt altijd bewaard; online komt eerst de nieuwste versie.
// - Hoofdstukken die je via "Offline lezen" downloadt staan in de cache "bst-data" en worden
//   direct uit de cache getoond; online wordt op de achtergrond de nieuwste versie opgehaald.
// - Hoofdstukken die je gewoon leest worden ook bewaard (cache "bst-recent"), zodat je die offline terugvindt.
const SHELL="bst-shell-v70",DATA="bst-data",MODEL="bst-zoekmodel",RECENT="bst-recent",FONTS="bst-fonts";
const SHELL_FILES=["./","offline.js","zoek.js","manifest.webmanifest","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","data/books.json"];

self.addEventListener("install",e=>{
  e.waitUntil(caches.open(SHELL).then(c=>c.addAll(SHELL_FILES.map(u=>new Request(u,{cache:"reload"})))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("bst-shell-")&&k!==SHELL).map(k=>caches.delete(k)))).then(opruimen).then(()=>self.clients.claim()));
});

// Het voorlezen is van de site gehaald: verwijder de gedownloade stem en de bijbehorende rekenbibliotheek.
async function opruimen(){try{
  await caches.delete("bst-stem");
  if(await caches.has(MODEL)){const c=await caches.open(MODEL);for(const r of await c.keys())if(r.url.includes("/onnxruntime-web@1.31.1/"))await c.delete(r)}
}catch(e){}}

const timeout=(p,ms)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error("timeout")),ms);p.then(v=>{clearTimeout(t);res(v)},e=>{clearTimeout(t);rej(e)})});

async function shellFirstNetwork(req,key){
  const c=await caches.open(SHELL);
  try{
    const r=await timeout(fetch(req),6000);
    if(r.ok)c.put(key||req,r.clone());
    return r;
  }catch(e){
    const hit=await c.match(key||req,{ignoreSearch:true});
    if(hit)return hit;
    throw e;
  }
}

async function dataRequest(e){
  const req=e.request;
  const dl=await caches.open(DATA);
  const hit=await dl.match(req,{ignoreSearch:true});
  if(hit){
    // gedownload: meteen tonen, op de achtergrond bijwerken
    e.waitUntil(fetch(req,{cache:"no-cache"}).then(r=>{if(r.ok)return dl.put(req,r)}).catch(()=>{}));
    return hit;
  }
  const rc=await caches.open(RECENT);
  try{
    const r=await fetch(req);
    if(r.ok)rc.put(req,r.clone());
    return r;
  }catch(err){
    const old=await rc.match(req,{ignoreSearch:true});
    if(old)return old;
    throw err;
  }
}

// Zoeken op omschrijving: de bibliotheek (vaste versie op jsDelivr) verandert niet; eerst uit de cache.
async function vendorRequest(req){
  const c=await caches.open(MODEL);
  const hit=await c.match(req,{ignoreSearch:true});
  if(hit)return hit;
  const r=await fetch(req);
  if(r.ok)c.put(req,r.clone());
  return r;
}

async function fontRequest(req){
  const c=await caches.open(FONTS);
  const hit=await c.match(req);
  const net=fetch(req).then(r=>{if(r.ok||r.type==="opaque")c.put(req,r.clone());return r});
  if(hit){net.catch(()=>{});return hit}
  return net;
}

self.addEventListener("fetch",e=>{
  const req=e.request;
  if(req.method!=="GET")return;
  const url=new URL(req.url);
  if(url.origin==="https://fonts.googleapis.com"||url.origin==="https://fonts.gstatic.com"){e.respondWith(fontRequest(req));return}
  if(url.origin==="https://cdn.jsdelivr.net"&&/^\/npm\/(@huggingface\/transformers|onnxruntime-web)@/.test(url.pathname)){e.respondWith(vendorRequest(req));return}
  if(url.origin!==self.location.origin)return;
  const scope=new URL(self.registration.scope);
  if(!url.pathname.toLowerCase().startsWith(scope.pathname.toLowerCase()))return;
  const rel=url.pathname.slice(scope.pathname.length);
  if(req.mode==="navigate"){e.respondWith(shellFirstNetwork(req,new URL("./",scope).href));return}
  if(rel.startsWith("data/")&&rel!=="data/books.json"){e.respondWith(dataRequest(e));return}
  if(SHELL_FILES.includes(rel)||rel==="sw.js"){if(rel!=="sw.js")e.respondWith(shellFirstNetwork(req));return}
});
