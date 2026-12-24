// Offline lezen: registreert de service worker en voegt een knop toe waarmee je boeken kunt downloaden.
(()=>{
const SUP="serviceWorker" in navigator&&"caches" in window;
const DATA="bst-data",FONTS="bst-fonts";
const NAMES={zacharia:"Zacharia",haggai:"Haggaï",kronieken2:"2 Kronieken",kronieken1:"1 Kronieken",samuel2:"2 Samuël",samuel1:"1 Samuël",zefanja:"Zefanja",habakuk:"Habakuk",numeri:"Numeri",hooglied:"Hooglied",prediker:"Prediker",spreuken:"Spreuken",nahum:"Nahum",micha:"Micha",amos:"Amos",joel:"Joël",koningen2:"2 Koningen",koningen1:"1 Koningen",nehemia:"Nehemia",ezra:"Ezra",openbaring:"Openbaring",judas:"Judas",johannes3:"3 Johannes",johannes2:"2 Johannes",johannes1:"1 Johannes",leviticus:"Leviticus",obadja:"Obadja",jozua:"Jozua",richteren:"Richteren",genesis:"Genesis",exodus:"Exodus",deuteronomium:"Deuteronomium",ruth:"Ruth",psalmen:"Psalmen",daniel:"Daniël",hosea:"Hosea",jona:"Jona",maleachi:"Maleachi",mattheus:"Mattheüs",marcus:"Marcus",lukas:"Lukas",johannes:"Johannes",handelingen:"Handelingen",romeinen:"Romeinen",korinthe1:"1 Korinthe",korinthe2:"2 Korinthe",galaten:"Galaten",efeze:"Efeze",filippenzen:"Filippenzen",kolossenzen:"Kolossenzen",thessalonicenzen1:"1 Thessalonicenzen",thessalonicenzen2:"2 Thessalonicenzen",timotheus1:"1 Timotheüs",timotheus2:"2 Timotheüs",titus:"Titus",filemon:"Filemon",hebreeen:"Hebreeën",jakobus:"Jakobus",petrus1:"1 Petrus",petrus2:"2 Petrus",klaagliederen:"Klaagliederen",ezechiel:"Ezechiël",esther:"Esther",jesaja:"Jesaja",job:"Job",jeremia:"Jeremia"};
const ORDER=["genesis","exodus","leviticus","numeri","deuteronomium","jozua","richteren","ruth","samuel1","samuel2","koningen1","koningen2","kronieken1","kronieken2","ezra","nehemia","esther","job","psalmen","spreuken","prediker","hooglied","jesaja","jeremia","klaagliederen","ezechiel","daniel","hosea","joel","amos","obadja","jona","micha","nahum","habakuk","zefanja","haggai","zacharia","maleachi","mattheus","marcus","lukas","johannes","handelingen","romeinen","korinthe1","korinthe2","galaten","efeze","filippenzen","kolossenzen","thessalonicenzen1","thessalonicenzen2","timotheus1","timotheus2","titus","filemon","hebreeen","jakobus","petrus1","petrus2","johannes1","johannes2","johannes3","judas","openbaring"];
const nm=k=>NAMES[k]||k.charAt(0).toUpperCase()+k.slice(1);
const pad=n=>String(n).padStart(2,"0");
const mb=b=>(b/1048576).toFixed(b<1048576*10?1:0).replace(".",",")+" MB";
const abs=p=>new URL(p,document.baseURI).href;
const IOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const STANDALONE=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;

if(SUP)addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));

let BOOKS=null,busy=null,stop=false;
const ANDROID=/Android/i.test(navigator.userAgent);
const PLATS=[["ios","iPhone / iPad"],["android","Android"],["pc","Computer"]];
let plat=IOS?"ios":ANDROID?"android":"pc";
const HOW={
ios:`<ol>
<li><b>Open de site in Safari.</b> Zet hem op je beginscherm: tik op de deelknop (het vierkantje met de pijl omhoog, onderaan of naast de adresbalk) en kies <i>Zet op beginscherm</i>. Zie je die optie niet, scrol dan in het menu naar beneden. Tik daarna op <i>Voeg toe</i>.</li>
<li><b>Open Bijbelstudie vanaf je beginscherm</b> (het blauwe icoon met het boek) en tik rechtsboven op de downloadknop.</li>
<li><b>Kies een boek of Alles downloaden.</b> Laat de app open tot er <i>Offline beschikbaar</i> bij staat.</li>
</ol>
<p><b>Let op:</b> Safari en de app op je beginscherm bewaren hun gegevens apart. Download dus in de app op je beginscherm, niet in Safari. Safari kan opgeslagen gegevens na een paar weken zonder gebruik wissen; de app op je beginscherm niet.</p>`,
android:`<ol>
<li><b>Open de site in Chrome.</b> Tik rechtsboven op ⋮ en kies <i>App installeren</i> of <i>Toevoegen aan startscherm</i>, en bevestig. In Samsung Internet: tik op ≡ (onderaan), dan <i>Pagina toevoegen aan</i> en <i>Startscherm</i>.</li>
<li><b>Open Bijbelstudie vanaf je startscherm</b> (het blauwe icoon met het boek) en tik rechtsboven op de downloadknop.</li>
<li><b>Kies een boek of Alles downloaden.</b> Laat de app open tot er <i>Offline beschikbaar</i> bij staat.</li>
</ol>
<p><b>Goed om te weten:</b> op Android delen Chrome en de app op je startscherm dezelfde opslag. Wat je in de een downloadt, is ook in de ander beschikbaar. Wis je in Chrome de sitegegevens of browsegegevens, dan zijn de downloads weg.</p>`,
pc:`<ol>
<li><b>Tik of klik rechtsboven op de downloadknop</b> en kies een boek of Alles downloaden. Op een computer hoef je niets te installeren.</li>
<li><b>Wacht tot er <i>Offline beschikbaar</i> bij staat.</b> Daarna opent de site ook zonder internet, in dezelfde browser.</li>
<li><b>Wil je hem als losse app?</b> In Chrome of Edge kun je op het installeer-icoon in de adresbalk klikken (of in het menu <i>App installeren</i> kiezen). Dat is niet nodig voor offline lezen.</li>
</ol>
<p><b>Let op:</b> downloads horen bij de browser waarin je ze maakt. Wis je de browsegegevens, dan zijn ze weg.</p>`};
const files=(k,b)=>{const a=[];for(let c=1;c<=b.ch;c++)a.push(`data/${k}-${pad(c)}.json`,`data/xref-${k}-${pad(c)}.json`);for(const c of b.cit||[])a.push(`data/cit-${k}-${pad(c)}.json`);return a};

// ---- stijl en knop ----
const css=document.createElement("style");
css.textContent=`.top .in #trans{margin-left:auto}
#offBtn{flex:none;width:40px;min-height:40px;padding:0;display:grid;place-items:center;color:var(--soft);background:none}
#offBtn svg{width:22px;height:22px}#offBtn.on{color:var(--acc)}
#offl .row{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)}
#offl .row .t{flex:1}#offl .row b{display:block;font-weight:600}#offl .row small{color:var(--soft);font-size:13px}
#offl .row small.ok{color:var(--acc)}
#offl .row button,#offl .all button{background:var(--chip);padding:0 14px;font-size:14px;min-height:40px}
#offl .all{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 6px}
#offl .all button.main{background:var(--acc);color:var(--bg);font-weight:600}
#offl p{font-size:15px;line-height:1.5;margin:8px 0}
#offl .tip{background:var(--hl);border-radius:10px;padding:10px 14px}
#offl .how{background:var(--chip);border-radius:10px;padding:10px 14px;margin:10px 0}
#offl .how summary{font-weight:600;cursor:pointer;min-height:28px}
#offl .how ol{padding-left:20px;margin:8px 0;font-size:15px;line-height:1.5}#offl .how li{margin:0 0 8px}
#offl .how p{font-size:14px}
#offl .seg{display:flex;gap:4px;background:var(--bg);border-radius:10px;padding:4px;margin:4px 0 6px}
#offl .seg button{flex:1;min-height:38px;padding:0 6px;font-size:14px;font-weight:500;background:none;color:var(--soft)}
#offl .seg button.cur{background:var(--acc);color:var(--bg);font-weight:600}
#offl .prog{font-size:14px;color:var(--soft);min-height:1.5em}
#offl .bar{height:6px;border-radius:3px;background:var(--chip);overflow:hidden;margin:4px 0 0}#offl .bar i{display:block;height:100%;background:var(--acc);width:0}
.offmsg{font:15px/1.5 "IBM Plex Sans",system-ui,sans-serif;background:var(--hl);border-radius:10px;padding:12px 14px;margin:20px 0}
.offmsg button{margin-top:8px;background:var(--chip);padding:0 14px}`;
document.head.appendChild(css);

const ICON=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 19h14"/></svg>`;

const RENAMED={lucas:"lukas"};
// Boeken die een nieuwe sleutel kregen (lucas -> lukas): gedownloade hoofdstukken omzetten naar de nieuwe bestandsnamen.
async function migrate(){
  if(!SUP)return;
  try{
    const c=await caches.open(DATA);
    for(const r of await c.keys()){
      const u=new URL(r.url);const m=/^(.*\/)(xref-)?([a-z]+)(-\d+\.json)$/.exec(u.pathname);
      if(!m||!RENAMED[m[3]])continue;
      const nu=new URL(m[1]+(m[2]||"")+RENAMED[m[3]]+m[4],u).href;
      try{
        if(!(await c.match(nu))){const res=await fetch(nu,{cache:"no-cache"});if(!res.ok)continue;await c.put(nu,res)}
        await c.delete(r);
      }catch(e){}
    }
  }catch(e){}
}
function init(){
  migrate();
  watchText();
  const head=document.querySelector(".top .in");if(!head)return;
  const btn=document.createElement("button");btn.id="offBtn";btn.className="sans";btn.type="button";
  btn.setAttribute("aria-label","Offline lezen");btn.title="Offline lezen";btn.innerHTML=ICON;
  head.appendChild(btn);
  const dlg=document.createElement("div");dlg.className="pick";dlg.id="offl";dlg.setAttribute("role","dialog");dlg.setAttribute("aria-modal","true");dlg.setAttribute("aria-labelledby","offT");
  dlg.innerHTML=`<div class="ph sans"><span style="width:44px"></span><h2 id="offT">Offline lezen</h2><button class="ib" id="offClose" aria-label="Sluiten">×</button></div><div class="pb sans" id="offBody"></div>`;
  document.body.appendChild(dlg);
  btn.addEventListener("click",open);
  dlg.querySelector("#offClose").addEventListener("click",close);
  addEventListener("keydown",e=>{if(e.key==="Escape"&&dlg.classList.contains("on"))close()});
  dlg.addEventListener("click",onClick);
  if(SUP)status().then(s=>{if(s&&s.some(b=>b.have))btn.classList.add("on")});
}
function open(){document.getElementById("offl").classList.add("on");document.body.style.overflow="hidden";render()}
function close(){document.getElementById("offl").classList.remove("on");document.body.style.overflow=""}

async function loadBooks(){
  if(BOOKS)return BOOKS;
  const r=await fetch("data/books.json",{cache:"no-cache"}).catch(()=>null)||await caches.match(abs("data/books.json"),{ignoreSearch:true});
  if(!r||!r.ok)throw new Error("books");
  const j=await r.json();
  BOOKS=Object.keys(j).sort((a,b)=>{const i=ORDER.indexOf(a),k=ORDER.indexOf(b);return(i<0?99:i)-(k<0?99:k)}).map(k=>({k,...j[k]}));
  return BOOKS;
}
async function status(){
  try{
    const B=await loadBooks();const c=await caches.open(DATA);
    const have=new Set((await c.keys()).map(r=>new URL(r.url).pathname.split("/").pop()));
    return B.map(b=>{let n=0;for(let i=1;i<=b.ch;i++)if(have.has(`${b.k}-${pad(i)}.json`))n++;return{...b,have:n}});
  }catch(e){return null}
}

async function render(msg){
  const el=document.getElementById("offBody");
  if(!SUP){el.innerHTML=`<p>Deze browser ondersteunt geen offline opslag. Probeer Safari (iPhone/iPad) of Chrome.</p>`;return}
  const S=await status();
  if(!S){el.innerHTML=`<p>De lijst met boeken kon niet worden geladen. Controleer je internetverbinding en probeer het opnieuw.</p>`;return}
  const total=S.reduce((a,b)=>a+b.bytes,0),rest=S.reduce((a,b)=>a+b.bytes*(1-b.have/b.ch),0),all=S.every(b=>b.have===b.ch),any=S.some(b=>b.have);
  let est="";try{if(navigator.storage&&navigator.storage.estimate){const e=await navigator.storage.estimate();if(e.usage)est=` Nu in gebruik: ${mb(e.usage)}.`}}catch(e){}
  const tip=IOS&&!STANDALONE?`<p class="tip"><b>Je gebruikt nu Safari.</b> Zet de site eerst op je beginscherm (zie hieronder) en download daarna in die app.</p>`:STANDALONE?`<p class="tip">✓ Je gebruikt de app vanaf je beginscherm. Hier kun je downloaden.</p>`:"";
  const how=`<details class="how" ${any?"":"open"}><summary>Zo werkt het</summary>
  <p style="margin-top:10px">Kies je apparaat:</p>
  <div class="seg" role="tablist">${PLATS.map(([k,t])=>`<button type="button" role="tab" data-plat="${k}" aria-selected="${k===plat}" class="${k===plat?"cur":""}">${t}</button>`).join("")}</div>
  <div id="howBody">${HOW[plat]}</div>
  <p><b>Wat wordt bewaard?</b> Per hoofdstuk de bijbeltekst, de grondtekst met letterlijke vertaling, alle toelichtingen (woordstudie, historische context, Joodse achtergrond, uitleg uit bronnen, interessante informatie, chassidische visie), het vergelijken van vertalingen en de verwijsteksten. Hoofdstukken die je gewoon leest worden ook vanzelf bewaard. Links naar andere websites (zoals Sefaria of de HSV bij YouVersion) werken alleen met internet.</p>
  <p><b>En als de site wordt bijgewerkt?</b> Je downloads blijven bewaard. Open je een gedownload hoofdstuk terwijl je online bent, dan wordt het op de achtergrond bijgewerkt. Komen er nieuwe hoofdstukken of boeken bij, dan zie je hieronder bijvoorbeeld <i>40 van 50 hoofdstukken offline</i>; tik dan op <i>Aanvullen</i>.</p>
  </details>`;
  el.innerHTML=`<p>Download boeken om ze zonder internet te lezen, met grondtekst, toelichtingen en verwijsteksten. </p>${tip}${how}
  <div class="all">${busy?`<button data-off="stop">Stoppen</button>`:`<button class="main" data-off="all" ${all?"disabled":""}>${all?"Alles is offline beschikbaar":"Alles downloaden ("+(any?"nog ":"")+mb(rest)+")"}</button>${any?`<button data-off="delall">Alles verwijderen</button>`:""}`}</div>
  <div class="prog" id="offProg">${msg||""}</div><div class="bar" id="offBar" style="${busy?"":"display:none"}"><i></i></div>
  <h3>Boeken</h3>
  ${S.map(b=>{const done=b.have===b.ch;const st=done?`<small class="ok">✓ Offline beschikbaar</small>`:b.have?`<small>${b.have} van ${b.ch} hoofdstukken offline</small>`:`<small>${b.ch} hoofdstuk${b.ch===1?"":"ken"}, ${mb(b.bytes)}</small>`;
    return `<div class="row"><div class="t"><b>${nm(b.k)}</b>${st}</div>${busy?"":done?`<button data-off="del" data-bk="${b.k}">Verwijderen</button>`:`<button data-off="get" data-bk="${b.k}">${b.have?"Aanvullen":"Downloaden"}</button>`}${done&&!busy?"":b.have&&!busy?`<button data-off="del" data-bk="${b.k}" aria-label="${nm(b.k)} verwijderen">×</button>`:""}</div>`}).join("")}
  <p class="vs" style="margin-top:16px">Alles samen is ongeveer ${mb(total)}.${est}</p>`;
}

async function onClick(e){
  const pb=e.target.closest("[data-plat]");
  if(pb){plat=pb.dataset.plat;document.querySelectorAll("#offl [data-plat]").forEach(x=>{const on=x.dataset.plat===plat;x.classList.toggle("cur",on);x.setAttribute("aria-selected",on)});document.getElementById("howBody").innerHTML=HOW[plat];return}
  const b=e.target.closest("[data-off]");if(!b)return;
  const a=b.dataset.off;
  if(a==="stop"){stop=true;return}
  if(busy)return;
  if(a==="get")return download([BOOKS.find(x=>x.k===b.dataset.bk)]);
  if(a==="all")return download(BOOKS);
  if(a==="del")return remove([BOOKS.find(x=>x.k===b.dataset.bk)]);
  if(a==="delall")return remove(BOOKS);
}

async function cacheFonts(){
  try{
    const link=[...document.querySelectorAll('link[rel=stylesheet]')].find(l=>l.href.includes("fonts.googleapis.com"));if(!link)return;
    const c=await caches.open(FONTS);const r=await fetch(link.href);if(!r.ok)return;
    const txt=await r.clone().text();await c.put(link.href,r);
    const urls=[...new Set([...txt.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m=>m[1]))];
    for(const u of urls){if(await c.match(u))continue;try{const f=await fetch(u);if(f.ok)await c.put(u,f)}catch(e){}}
  }catch(e){}
}

async function download(list){
  busy=true;stop=false;await render("Voorbereiden…");
  try{if(navigator.storage&&navigator.storage.persist)await navigator.storage.persist()}catch(e){}
  try{const reg=await navigator.serviceWorker.ready;if(!reg)throw 0}catch(e){}
  const c=await caches.open(DATA);
  const have=new Set((await c.keys()).map(r=>new URL(r.url).pathname.split("/").pop()));
  const todo=list.flatMap(b=>files(b.k,b)).filter(f=>!have.has(f.split("/").pop()));
  let n=0,fail=0;const N=todo.length;
  const prog=document.getElementById("offProg"),bar=document.querySelector("#offBar i");
  const tick=()=>{if(prog)prog.textContent=`Downloaden… ${n} van ${N} bestanden`;if(bar)bar.style.width=(N?n/N*100:100)+"%"};
  tick();
  const queue=todo.slice();
  async function worker(){
    while(queue.length&&!stop){
      const f=queue.shift();
      try{const r=await fetch(f,{cache:"no-cache"});if(r.ok)await c.put(abs(f),r);else if(!f.includes("/xref-")&&!f.includes("/cit-"))fail++}
      catch(e){fail++;if(e&&e.name==="QuotaExceededError"){stop=true}}
      n++;tick();
    }
  }
  await Promise.all(Array.from({length:6},worker));
  await cacheFonts();
  busy=false;
  const msg=stop?"Gestopt. Wat al binnen was, blijft bewaard.":fail?`Klaar, maar ${fail} bestand${fail===1?"":"en"} lukte${fail===1?"":"n"} niet. Probeer het later opnieuw.`:"Klaar. Deze boeken zijn nu offline beschikbaar.";
  stop=false;await render(msg);
  document.getElementById("offBtn").classList.add("on");
}

async function remove(list){
  const c=await caches.open(DATA);
  const names=new Set(list.flatMap(b=>files(b.k,b)).map(f=>f.split("/").pop()));
  for(const r of await c.keys())if(names.has(new URL(r.url).pathname.split("/").pop()))await c.delete(r);
  const s=await status();document.getElementById("offBtn").classList.toggle("on",!!(s&&s.some(b=>b.have)));
  render(list.length>1?"Alle offline boeken zijn verwijderd.":`${nm(list[0].k)} is verwijderd.`);
}

// Als een hoofdstuk offline niet geladen kan worden: wijs op de downloadknop.
function watchText(){
  const t=document.getElementById("text");if(!t)return;
  new MutationObserver(()=>{
    if(navigator.onLine||t.querySelector(".offmsg")||!/niet geladen/.test(t.textContent))return;
    const d=document.createElement("div");d.className="offmsg";
    d.innerHTML=`Je bent offline en dit hoofdstuk is nog niet gedownload.<br><button type="button">Offline lezen</button>`;
    d.querySelector("button").addEventListener("click",open);t.appendChild(d);
  }).observe(t,{childList:true});
}

if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
