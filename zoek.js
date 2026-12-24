// Zoeken: op woorden (data/zoek.json) en op omschrijving (data/zoek-vec.bin + klein taalmodel in de browser).
// Staat los van index.html: voegt zelf een zoekknop aan de kopbalk toe. Bron: build/tools/zoek (zie NOTES.md).
(()=>{
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const store={get(k,d){try{return localStorage.getItem(k)??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const LAYER={j:["joods","Joodse achtergrond"],h:["hist","Historische context"],i:["inter","Interessante informatie"],s:["struct","Structuur en observatie"],c:["chas","Chassidische visie"],u:["uitleg","Uitleg uit bronnen"]};
const MODEL="Xenova/multilingual-e5-small",DIM=384,MB=160;
// Transformers.js (Hugging Face, Apache-2.0) met ONNX Runtime Web (MIT), vaste versie via jsDelivr; de service worker bewaart hem voor offline gebruik.
const LIB="https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";

/* ---------- stijl ---------- */
const css=document.createElement("style");css.textContent=`
.zbtn{width:44px;padding:0;display:inline-flex;align-items:center;justify-content:center;background:var(--chip);margin-left:auto}
.top .in #zoekbtn+#trans{margin-left:0}
.zbtn svg{width:20px;height:20px}
.zk{position:fixed;inset:0;z-index:21;background:var(--bg);display:none;flex-direction:column}
.zk.on{display:flex}
.zk .zh{max-width:720px;width:100%;margin:0 auto;padding:8px 16px 0}
.zk .zr{display:flex;gap:8px;align-items:center}
.zk input{flex:1;font:17px "IBM Plex Sans",system-ui,sans-serif;color:var(--ink);background:var(--chip);border:2px solid transparent;border-radius:10px;padding:10px 12px;min-height:44px}
.zk input:focus{outline:none;border-color:var(--acc)}
.zk .zx{padding:0 12px;background:var(--chip)}
.zk .zt{display:flex;gap:6px;margin:10px 0 8px;flex-wrap:wrap;align-items:center}
.zk .zt button{min-height:36px;padding:0 14px;background:var(--chip);font-size:14px}
.zk .zt button[aria-pressed=true]{background:var(--acc);color:var(--bg)}
.zk .zt select{margin-left:auto;font:14px "IBM Plex Sans",sans-serif;color:var(--ink);background:var(--chip);border:0;border-radius:10px;min-height:36px;padding:0 8px}
.zk .zb{overflow-y:auto;flex:1;border-top:1px solid var(--line)}
.zk .zin{max-width:720px;margin:0 auto;padding:6px 16px 80px}
.zk h3{font:600 13px "IBM Plex Sans",sans-serif;text-transform:uppercase;letter-spacing:.04em;color:var(--soft);margin:18px 0 6px}
.zk .zi{display:block;width:100%;text-align:left;padding:10px 12px;margin:0 0 6px;border-radius:10px;background:none;font:16px/1.55 Literata,Georgia,serif;color:var(--ink);min-height:0}
.zk .zi:hover,.zk .zi:focus-visible{background:var(--chip)}
.zk .zi .zl{display:block;font:600 13px "IBM Plex Sans",sans-serif;color:var(--acc);margin-bottom:2px}
.zk .zi .zl small{font-weight:400;color:var(--soft)}
.zk .zi .zti{display:block;font-weight:600}
.zk mark{background:var(--hl);color:inherit;border-radius:3px;padding:0 1px}
.zk .zm{font:14px/1.5 "IBM Plex Sans",sans-serif;color:var(--soft);padding:12px 0}
.zk .zm b{color:var(--ink)}
.zk .zgo{background:var(--acc);color:var(--bg);padding:0 16px;margin-top:8px}
.zk .zmore{background:var(--chip);padding:0 16px;margin:4px 0 0}
.zk .zbar{height:6px;background:var(--chip);border-radius:3px;overflow:hidden;margin-top:8px}
.zk .zbar i{display:block;height:100%;background:var(--acc);width:0}
.v.zflash{background:var(--hl);transition:background 1.5s}
`;document.head.appendChild(css);

/* ---------- opbouw ---------- */
const ui=document.createElement("div");ui.className="zk sans";ui.setAttribute("role","dialog");ui.setAttribute("aria-label","Zoeken");
ui.innerHTML=`<div class="zh"><div class="zr"><input id="zq" type="search" placeholder="Zoek in tekst en toelichting" aria-label="Zoekterm" autocomplete="off" enterkeyhint="search"><button class="zx" id="zx">Sluiten</button></div>
<div class="zt" role="group" aria-label="Manier van zoeken"><button data-m="w" aria-pressed="true">Op woorden</button><button data-m="s" aria-pressed="false">Op omschrijving</button><select id="zbk" aria-label="Boek"><option value="">Alle boeken</option></select></div></div>
<div class="zb"><div class="zin" id="zres"></div></div>`;
const btn=document.createElement("button");btn.className="zbtn";btn.id="zoekbtn";btn.setAttribute("aria-label","Zoeken");btn.title="Zoeken (/)";
btn.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>`;
function mount(){const t=$("#trans"),top=$(".top .in");if(!top)return;top.insertBefore(btn,t||null);document.body.appendChild(ui)}
mount();

let mode=store.get("bst-zm","w")==="s"?"s":"w",IX=null,ixP=null,NV=null,NN=null,shown={v:100,n:100},lastQ="";
const R=$("#zres"),Q=$("#zq"),BK=$("#zbk");
function setMode(m){mode=m;store.set("bst-zm",m);ui.querySelectorAll("[data-m]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.m===m));
  Q.placeholder=m==="w"?"Zoek een woord, bijvoorbeeld genade":"Beschrijf wat je zoekt, bijvoorbeeld vader die zijn zoon terugkrijgt";run(true)}
function openZ(){ui.classList.add("on");document.documentElement.style.overflow="hidden";setMode(mode);setTimeout(()=>{Q.focus();Q.select()},30)}
function closeZ(){ui.classList.remove("on");document.documentElement.style.overflow=""}
btn.addEventListener("click",openZ);$("#zx").addEventListener("click",closeZ);
addEventListener("keydown",e=>{if(e.key==="Escape"&&ui.classList.contains("on")){closeZ();btn.focus()}
  else if(e.key==="/"&&!ui.classList.contains("on")&&!/input|textarea|select/i.test(document.activeElement.tagName)){e.preventDefault();openZ()}});
ui.querySelector(".zt").addEventListener("click",e=>{const b=e.target.closest("[data-m]");if(b)setMode(b.dataset.m)});
let tmr;Q.addEventListener("input",()=>{clearTimeout(tmr);tmr=setTimeout(()=>run(),mode==="w"?180:450)});
Q.addEventListener("keydown",e=>{if(e.key==="Enter"){clearTimeout(tmr);run(true);Q.blur()}});
BK.addEventListener("change",()=>run(true));

/* ---------- index ---------- */
function loadIx(){return ixP||(ixP=fetch("data/zoek.json").then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>{IX=j;
  BK.innerHTML=`<option value="">Alle boeken</option>`+j.b.map((b,i)=>`<option value="${i}">${esc(b[1])}</option>`).join("");return j}).catch(e=>{ixP=null;throw e}))}
const fold=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[’‘`]/g,"'");
// genormaliseerde tekst met verwijzing naar de posities in de oorspronkelijke tekst (voor markeren)
function foldMap(s){let t="",m=[];for(let i=0;i<s.length;i++){const f=fold(s[i]);for(const c of f){t+=c;m.push(i)}}m.push(s.length);return{t,m}}
const ref=(bi,ch,a,b)=>`${IX.b[bi][1]} ${ch}`+(a?`:${a}`+(b&&b>a?`-${b}`:""):"");
const TR=()=>store.get("bst-tr","SV")==="ST";

/* ---------- zoeken op woorden ---------- */
function terms(q){const out=[];q.replace(/"([^"]+)"|(\S+)/g,(_,p,w)=>{const t=fold((p||w).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,""));if(t.length>=2)out.push(t)});return out}
const isW=c=>c&&/[\p{L}\p{N}]/u.test(c);
function find(t,term,from=0){let i=t.indexOf(term,from);while(i>=0){if(!isW(t[i-1]))return i;i=t.indexOf(term,i+1)}return -1}
const hit=(t,T)=>T.every(x=>find(t,x)>=0);
function mark(s,T,clip){const {t,m}=foldMap(s);const R=[];
  for(const x of T){let i=find(t,x);while(i>=0){R.push([m[i],m[i+x.length]]);i=find(t,x,i+1)}}
  R.sort((a,b)=>a[0]-b[0]);let a=0,b=s.length;
  if(clip&&s.length>clip&&R.length){a=Math.max(0,R[0][0]-60);a=a?s.lastIndexOf(" ",a)+1:0;b=Math.min(s.length,a+clip);if(b<s.length)b=s.lastIndexOf(" ",b)}
  else if(clip&&s.length>clip)b=s.lastIndexOf(" ",clip);
  let o="",p=a;for(const [x,y] of R){if(y<=p||x>=b)continue;const xs=Math.max(x,p);o+=esc(s.slice(p,xs))+"<mark>"+esc(s.slice(xs,Math.min(y,b)))+"</mark>";p=Math.min(y,b)}
  return (a?"… ":"")+o+esc(s.slice(p,b))+(b<s.length?" …":"")}
function words(q){
  const T=terms(q);if(!T.length){R.innerHTML=`<p class="zm">Typ een woord of meerdere woorden. Alle woorden moeten voorkomen. Zet woorden tussen aanhalingstekens om een vaste woordgroep te zoeken, bijvoorbeeld <b>"het koninkrijk Gods"</b>. Hoofdletters en accenten maken niet uit, en <b>genade</b> vindt ook <b>genadig</b>.</p>`;return}
  if(!NV){NV=IX.V.map(v=>[fold(v[3]),fold(v[4])]);NN=IX.N.map(n=>fold(n[5]+" \u0001 "+n[6]+" \u0001 "+n[7]))}
  const bf=BK.value===""?-1:+BK.value,st=TR();
  const vs=[],ns=[];
  IX.V.forEach((v,i)=>{if(bf>=0&&v[0]!==bf)return;const a=hit(NV[i][0],T),b=NV[i][1]&&hit(NV[i][1],T);if(a||b)vs.push([i,st?(b?4:3):(a?3:4)])});
  IX.N.forEach((n,i)=>{if(bf>=0&&n[0]!==bf)return;if(hit(NN[i],T))ns.push(i)});
  let h=`<p class="zm"><b>${vs.length}</b> ${vs.length===1?"vers":"verzen"} en <b>${ns.length}</b> ${ns.length===1?"toelichting":"toelichtingen"} gevonden.</p>`;
  if(vs.length){h+=`<h3>Bijbeltekst</h3>`+vs.slice(0,shown.v).map(([i,k])=>{const v=IX.V[i];
    return `<button class="zi" data-g="${v[0]},${v[1]},${v[2]}"><span class="zl">${esc(ref(v[0],v[1],v[2]))} <small>${k===4?"Stijn-vertaling":"Statenvertaling"}</small></span>${mark(v[k],T)}</button>`}).join("");
    if(vs.length>shown.v)h+=`<button class="zmore" data-more="v">Toon meer verzen (${vs.length-shown.v})</button>`}
  if(ns.length){h+=`<h3>Toelichting</h3>`+ns.slice(0,shown.n).map(i=>noteHtml(i,T)).join("");
    if(ns.length>shown.n)h+=`<button class="zmore" data-more="n">Toon meer toelichtingen (${ns.length-shown.n})</button>`}
  if(!vs.length&&!ns.length)h+=`<p class="zm">Probeer een ander woord, of zoek <button class="zmore" data-m2="s">op omschrijving</button></p>`;
  R.innerHTML=h;
}
function noteHtml(i,T,score){const n=IX.N[i],L=LAYER[n[4]];
  return `<button class="zi" data-g="${n[0]},${n[1]},${n[2]},${L[0]}"><span class="zl">${esc(ref(n[0],n[1],n[2],n[3]))} <small>· ${L[1]}${n[7]?" · "+esc(n[7]):""}${n[2]?"":" · inleiding"}</small></span>`+
    (n[5]?`<span class="zti">${T?mark(n[5],T):esc(n[5])}</span>`:"")+(T?mark(n[6],T,240):mark(n[6],[],240))+`</button>`}

/* ---------- zoeken op omschrijving ---------- */
let ext=null,extP=null,VEC=null,SC=null,vecP=null;
const semOn=()=>store.get("bst-sem","0")==="1";
function loadVec(){return vecP||(vecP=fetch("data/zoek-vec.bin").then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>{const n=b.byteLength/(DIM+4);SC=new Float32Array(b,0,n);VEC=new Int8Array(b,n*4);return n}).catch(e=>{vecP=null;throw e}))}
function loadModel(onp){return extP||(extP=(async()=>{
  const {pipeline,env}=await import(window.ZOEK_LIB||LIB);
  env.allowLocalModels=false;if(window.ZOEK_HOST)env.remoteHost=window.ZOEK_HOST;
  const prog={};
  ext=await pipeline("feature-extraction",MODEL,{dtype:"q8",device:"wasm",progress_callback:p=>{if(p.status==="progress"&&p.total){prog[p.file]=[p.loaded,p.total];let a=0,b=0;for(const k in prog){a+=prog[k][0];b+=prog[k][1]}onp&&onp(a,b)}}});
  return ext})().catch(e=>{extP=null;throw e}))}
function semIntro(){R.innerHTML=`<p class="zm">Bij zoeken op omschrijving vind je ook passages waarin je woorden niet letterlijk staan. Typ bijvoorbeeld <b>vader die zijn zoon terugkrijgt</b> of <b>God roept iemand die wegvlucht</b>.</p>
<p class="zm">Hiervoor laadt de site eenmalig een klein taalmodel in je browser (ongeveer ${MB} MB, van Hugging Face en jsDelivr) en een zoekbestand van ongeveer 23 MB. Daarna werkt het ook zonder internet. Er gaat niets van wat je typt naar een server.</p>
<button class="zgo" id="zsem">Taalmodel downloaden en aanzetten</button>`;
  $("#zsem").onclick=()=>{store.set("bst-sem","1");semPrep().then(()=>run(true))}}
async function semPrep(){
  if(ext&&VEC)return true;
  R.innerHTML=`<p class="zm" id="zst">Taalmodel laden…</p><div class="zbar"><i id="zpb"></i></div>`;
  try{await Promise.all([loadIx(),loadVec(),loadModel((a,b)=>{const p=$("#zpb"),s=$("#zst");if(p)p.style.width=(100*a/b).toFixed(1)+"%";if(s)s.textContent=`Taalmodel downloaden… ${Math.round(a/1e6)} van ${Math.round(b/1e6)} MB`})]);return true}
  catch(e){console.warn(e);R.innerHTML=`<p class="zm">Het taalmodel kon niet geladen worden. Controleer je internetverbinding en probeer het opnieuw.</p><button class="zgo" id="zsem">Opnieuw proberen</button>`;$("#zsem").onclick=()=>semPrep().then(ok=>ok&&run(true));return false}}
async function sem(q){
  if(!semOn()){semIntro();return}
  if(!(ext&&VEC)){if(!await semPrep())return}
  if(q.trim().length<3){R.innerHTML=`<p class="zm">Beschrijf in een paar woorden wat je zoekt, bijvoorbeeld <b>vader die zijn zoon terugkrijgt</b>, <b>storm op het meer</b> of <b>waarom lijden rechtvaardigen</b>.</p>`;return}
  const e=(await ext("query: "+q,{pooling:"mean",normalize:true})).data;
  if(q!==Q.value.trim())return;
  const nV=IX.V.length,n=SC.length,bf=BK.value===""?-1:+BK.value,s=new Float32Array(n);
  for(let i=0;i<n;i++){let d=0;const o=i*DIM;for(let k=0;k<DIM;k++)d+=e[k]*VEC[o+k];s[i]=d*SC[i]}
  // Relevantie: alleen wat duidelijk boven het gewone niveau van deze zoekvraag uitkomt (beste 0,1%).
  // Treffers in hetzelfde stuk tekst worden samengevoegd; een passage waar verzen én toelichtingen
  // bij passen, telt zwaarder dan één los vers. Toon alleen passages die in de buurt van de beste komen.
  const all=[...s.keys()].sort((a,b)=>s[b]-s[a]),T=s[all[Math.floor(n/1000)]];
  const C=[],lastOf={};
  const lastV=(bk,ch)=>lastOf[bk+"-"+ch]??(lastOf[bk+"-"+ch]=Math.max(...IX.V.filter(x=>x[0]===bk&&x[1]===ch).map(x=>x[2])));
  for(const i of all.slice(0,400)){const x=s[i]-T;if(x<=0)break;
    let bk,ch,a,z,note=null,hv=null;
    if(i<nV){const v=IX.V[i];[bk,ch]=v;a=v[2]-1;z=v[2]+1;hv=v[2]}else{const m=IX.N[i-nV];[bk,ch,a,z]=m;note=i-nV}
    if(bf>=0&&bk!==bf)continue;
    let c=a?C.find(c=>c.bk===bk&&c.ch===ch&&c.a&&a<=c.z+3&&z>=c.a-3):null;
    if(!c){c={bk,ch,a,z,best:x,sum:0,notes:[],hv:[],top:i};C.push(c)}else{c.sum+=x;c.a=Math.min(c.a,a);c.z=Math.max(c.z,z)}
    if(note!=null){const k=[IX.N[note][4],IX.N[note][5]||note].join("|");if(!c.notes.some(j=>[IX.N[j][4],IX.N[j][5]||j].join("|")===k))c.notes.push(note)}else c.hv.push(hv);
  }
  for(const c of C)c.sc=c.best+.5*Math.min(c.sum,3*c.best);
  C.sort((a,b)=>b.sc-a.sc);
  const weak=!C.length||C[0].sc<.02,keep=weak?C.slice(0,3):C.filter(c=>c.sc>=.35*C[0].sc).slice(0,8);
  const vt=x=>TR()&&x[4]?x[4]:x[3];
  const vtext=(c)=>{const L=lastV(c.bk,c.ch);let a=Math.max(1,Math.min(...c.hv)-1),z=Math.min(L,Math.max(...c.hv)+1);
    if(z-a>5){const m=c.top<nV?IX.V[c.top][2]:c.hv[0];a=Math.max(1,m-2);z=Math.min(L,a+5)}
    return {a,z,h:IX.V.filter(x=>x[0]===c.bk&&x[1]===c.ch&&x[2]>=a&&x[2]<=z).map(x=>`<sup>${x[2]}</sup> ${esc(vt(x))}`).join(" ")}};
  const card=c=>{
    const tags=c.notes.slice(0,3).map(j=>{const m=IX.N[j];return `<small>${LAYER[m[4]][1]}${m[5]?": "+esc(m[5]):""}</small>`}).join("<br>");
    if(c.hv.length){const t=vtext(c);return `<button class="zi" data-g="${c.bk},${c.ch},${t.a}"><span class="zl">${esc(ref(c.bk,c.ch,t.a,t.z))}</span>${t.h}${tags?`<span class="zl" style="margin-top:6px">${tags}</span>`:""}</button>`}
    const m=IX.N[c.notes[0]];return noteHtml(c.notes[0],null)};
  R.innerHTML=(weak?`<p class="zm">Geen duidelijke treffer. Hieronder staan de passages die er het meest op lijken, maar ze passen misschien niet. Probeer een andere omschrijving, of zoek <button class="zmore" data-m2="w">op woorden</button></p>`
      :`<p class="zm">${keep.length===1?"Eén passage past":`${keep.length} passages passen`} duidelijk bij je omschrijving, de best passende bovenaan. Zoeken op omschrijving is een hulpmiddel: lees altijd de tekst zelf na.</p>`)+
    keep.map(card).join("");
}

/* ---------- uitvoeren ---------- */
async function run(force){
  const q=Q.value.trim();if(!force&&q===lastQ)return;if(q!==lastQ)shown={v:100,n:100};lastQ=q;
  if(mode==="s"&&!q&&!semOn()){semIntro();return}
  if(!IX){R.innerHTML=`<p class="zm">Zoekindex laden…</p>`;try{await loadIx()}catch(e){R.innerHTML=`<p class="zm">De zoekindex kon niet geladen worden. Controleer je internetverbinding.</p>`;return}}
  if(q!==Q.value.trim())return;
  if(mode==="w")words(q);else sem(q).catch(e=>{console.warn(e);R.innerHTML=`<p class="zm">Er ging iets mis bij het zoeken op omschrijving.</p>`});
}
R.addEventListener("click",e=>{
  const m=e.target.closest("[data-more]");if(m){shown[m.dataset.more]+=200;words(Q.value.trim());return}
  const m2=e.target.closest("[data-m2]");if(m2){setMode(m2.dataset.m2);return}
  const g=e.target.closest("[data-g]");if(g){const [b,c,v,l]=g.dataset.g.split(",");closeZ();go(+b,+c,+v,l)}
});

/* ---------- naar een vers gaan ---------- */
let alias={};
async function key(bi){const [k,n]=IX.b[bi];if(alias[k])return alias[k];
  // boeksleutel kan intussen hernoemd zijn (bv. lucas -> lukas): kies de sleutel waarvan hoofdstuk 1 bestaat
  const cands=[k,fold(n).replace(/[^a-z]/g,""),k.replace(/c/g,"k"),k.replace(/k/g,"c")];
  for(const c of [...new Set(cands)]){try{const r=await fetch(`data/${c}-01.json`,{method:"HEAD"});if(r.ok)return alias[k]=c}catch(e){}}
  return alias[k]=k}
const wait=(f,ms=6000)=>new Promise(res=>{const t0=Date.now();(function p(){const r=f();if(r||Date.now()-t0>ms)return res(r);setTimeout(p,60)})()});
async function go(bi,ch,v,layer){
  const k=await key(bi),h=`#${k}-${ch}`;
  if(location.hash!==h)location.hash=h;
  const want=IX.b[bi][1]+" "+ch;
  const el=await wait(()=>{const h1=$("#h1");return h1&&h1.textContent===want&&$(`#text .v[data-v="${v||1}"]`)});
  if(!el)return;
  el.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});
  if(layer){el.click();const b=await wait(()=>$(`#sbody button[data-a="${layer}"]`),2000);if(b&&!b.disabled)b.click()}
  else{el.classList.add("zflash");setTimeout(()=>el.classList.remove("zflash"),2500)}
}
})();
