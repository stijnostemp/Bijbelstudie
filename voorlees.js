// Voorlezen: leest het geopende hoofdstuk voor in de gekozen vertaling. Er gaat geen tekst naar een server. Twee soorten stemmen:
// - natuurlijk: Supertonic 3, eenmalig gedownload, spreekt op het apparaat zelf (voorlees-stem.js); klinkt via een audio-element;
// - de Nederlandse stem van het apparaat (Web Speech API), zonder download.
// Staat los van index.html: leest de verzen van het scherm (#text .v) en voegt zelf de knop en de bedieningsbalk toe.
// index.html levert alleen de knop [data-vl] in de verskaart ("Voorlezen vanaf dit vers").
(()=>{
const NAT=!!(window.Worker&&window.caches&&window.WebAssembly&&window.ReadableStream);
const DEV=!!(window.speechSynthesis&&window.SpeechSynthesisUtterance);
const synth=DEV?window.speechSynthesis:{getVoices:()=>[],cancel(){},speaking:false,pending:false,paused:false,addEventListener(){}};
if(!NAT&&!DEV){
  document.head.appendChild(Object.assign(document.createElement("style"),{textContent:"[data-vl]{display:none!important}"}));return}
const $=s=>document.querySelector(s);
const store={get(k,d){try{return localStorage.getItem(k)??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const RATES=[.8,.9,1,1.15,1.3,1.5];
let rate=+store.get("bst-vlr","1");if(!RATES.includes(rate))rate=1;

/* ---------- stijl en opbouw ---------- */
const css=document.createElement("style");css.textContent=`
.vlstart{text-align:center;margin:-16px 0 32px}
.vlstart button{display:inline-flex;align-items:center;gap:8px;padding:0 18px;background:var(--accbg);color:var(--acc);font-weight:600;border-radius:999px}
.vlstart svg,.vlbar svg{width:20px;height:20px;fill:currentColor;flex:none}
.v.vlnu{background:var(--hl)}
.vlbar{position:fixed;left:0;right:0;bottom:0;z-index:6;background:var(--sheet);border-top:1px solid var(--line);box-shadow:0 -4px 18px rgb(0 0 0/.12);display:none}
.vlbar.on{display:block}
.vlbar .vi{max-width:720px;margin:0 auto;padding:6px 12px calc(8px + env(safe-area-inset-bottom))}
.vlbar .vr{display:flex;align-items:center;gap:6px}
.vlbar .vt{flex:1;font-weight:600;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-left:4px}
.vlbar button{min-width:44px;display:inline-flex;align-items:center;justify-content:center;padding:0 8px}
.vlbar .vp{background:var(--acc);color:var(--bg);border-radius:50%;width:48px;height:48px;padding:0;flex:none}
.vlbar .vs2{background:var(--chip);font-variant-numeric:tabular-nums}
.vlbar select{display:block;width:100%;margin-top:6px;font:14px "IBM Plex Sans",system-ui,sans-serif;color:var(--ink);background:var(--chip);border:0;border-radius:10px;min-height:44px;padding:0 10px}
.vlbar .vm{font-size:14px;line-height:1.45;margin:8px 4px 4px}
.vlbar .vq{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 4px}
.vlbar .vq button{background:var(--chip);padding:0 14px;flex:1 1 auto}.vlbar .vq button:first-child{background:var(--acc);color:var(--bg);font-weight:600}
.vlbar progress{display:block;width:100%;height:6px;accent-color:var(--acc);margin:6px 0 2px}
.vlbar [hidden]{display:none}
`;document.head.appendChild(css);
const I={play:'<path d="M7 4.5v15l12.5-7.5z"/>',pause:'<path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/>',prev:'<path d="M6 5h2.5v14H6zM19 5v14L9.5 12z"/>',next:'<path d="M15.5 5H18v14h-2.5zM5 5v14l9.5-7z"/>',stop:'<path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"/>'};
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const start=document.createElement("div");start.className="vlstart sans";start.hidden=true;
start.innerHTML=`<button id="vlgo">${svg("play")}<span>Lees voor</span></button>`;
$("#sub").after(start);
const bar=document.createElement("div");bar.className="vlbar sans";bar.setAttribute("role","region");bar.setAttribute("aria-label","Voorlezen");
bar.innerHTML=`<div class="vi"><div class="vr"><span class="vt" id="vlt"></span><button id="vlprev" aria-label="Vorig vers">${svg("prev")}</button><button class="vp" id="vlpp"></button><button id="vlnext" aria-label="Volgend vers">${svg("next")}</button><button class="vs2" id="vlrate"></button><button id="vlstop" aria-label="Stop met voorlezen">${svg("stop")}</button></div>
<select id="vlvoice" aria-label="Stem" hidden></select><p class="vm" id="vlmsg" role="status" hidden></p><progress id="vlprog" max="1" value="0" aria-label="Voortgang" hidden></progress><div class="vq" id="vlq" hidden><button id="vlja">Natuurlijke stem downloaden</button><button id="vlnee">Stem van dit apparaat</button></div></div>`;
document.body.appendChild(bar);

/* ---------- stemmen ---------- */
const STEM={8:"Man 1",7:"Man 2",1:"Vrouw 1",0:"Vrouw 2"},MB=160;   // nummer in voice.bin; deze vier zijn het best verstaanbaar in het Nederlands
// bst-vlst: "m:8" = natuurlijke stem, "d:" = standaardstem van het apparaat, anders de naam van een stem van het apparaat.
const pref=()=>{const p=store.get("bst-vlst","")||(NAT?"m:8":"d:");return p.startsWith("m:")&&!(NAT&&STEM[p.slice(2)])?"d:":p==="d:"&&!DEV?"m:8":p};
const nat=()=>pref().startsWith("m:");
const isIn=()=>store.get("bst-vlm","")==="1";   // stem is eerder gedownload
const isNL=v=>/^nl([-_]|$)/i.test(v.lang);
// Fantasiestemmen van Apple (Eloquence) achteraan, Nederland vóór Vlaanderen.
const rank=v=>(/^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i.test(v.name)?4:0)+(/nl[-_]nl/i.test(v.lang)?0:1);
function voices(){const seen=new Set();return synth.getVoices().filter(v=>isNL(v)&&!seen.has(v.voiceURI)&&seen.add(v.voiceURI)).sort((a,b)=>rank(a)-rank(b))}
const chosen=()=>voices().find(v=>v.voiceURI===pref())||null;
// Volgorde van proberen: de gekozen stem, anders de stem die het apparaat zelf bij Nederlands kiest (null), daarna de losse stemmen.
// vi schuift op zodra een stem niet start of zonder geluid door de tekst vliegt.
let vi=0;
function voice(){const c=chosen(),L=[...(c?[c]:[]),null,...voices().filter(v=>v!==c)];return L[vi%L.length]}
function drawVoices(){const L=voices(),s=$("#vlvoice"),p=pref(),o=(t,v)=>new Option(t,v,false,v===p);
  const group=(l,a)=>{const g=document.createElement("optgroup");g.label=l;g.append(...a);return g};
  s.replaceChildren(...(NAT?[group("Natuurlijke stemmen",Object.keys(STEM).sort((a,b)=>STEM[a]<STEM[b]?-1:1).map(k=>o("Stem: "+STEM[k],"m:"+k)))]:[]),
    ...(DEV?[group("Stemmen van dit apparaat",[o("Stem: standaard van dit apparaat","d:"),...L.map(v=>o("Stem: "+v.name+(/be$/i.test(v.lang)?" (Vlaams)":""),v.voiceURI))])]:[]))}
if(synth.addEventListener)synth.addEventListener("voiceschanged",drawVoices);else synth.onvoiceschanged=drawVoices;

/* ---------- tekst ---------- */
// Getallen voluit: de natuurlijke stem kent geen cijfers als 12.000.
const N1=["","een","twee","drie","vier","vijf","zes","zeven","acht","negen","tien","elf","twaalf","dertien","veertien","vijftien","zestien","zeventien","achttien","negentien"],
  N10=["","","twintig","dertig","veertig","vijftig","zestig","zeventig","tachtig","negentig"];
function words(n){
  if(n<20)return n?N1[n]:"nul";
  if(n<100){const e=n%10;return(e?N1[e]+(e===2||e===3?"ën":"en"):"")+N10[n/10|0]}
  if(n<1000)return(n<200?"":N1[n/100|0])+"honderd"+(n%100?words(n%100):"");
  if(n<1e6)return(n<2000?"":words(n/1000|0))+"duizend"+(n%1000?" "+words(n%1000):"");
  return words(n/1e6|0)+" miljoen"+(n%1e6?" "+words(n%1e6):"")}
function spoken(t){return t
  .replace(/\d{1,3}(?:\.\d{3})+|\d+/g,m=>words(+m.replace(/\./g,"")))
  .replace(/\p{Lu}{2,}/gu,w=>w[0]+w.slice(1).toLowerCase())   // HEERE, HEER, KONING: als woord, niet als losse letters
  .replace(/\s+[-–—]\s+/g,", ").replace(/["“”„‘()[\]]/g," ").replace(/\s+([,.;:!?])/g,"$1").replace(/\s+/g," ").trim()}
// Korte stukken: sommige browsers breken lange uitspraken af, en na een pauze gaat het voorlezen verder bij het begin van het stuk.
function pieces(t){const max=nat()?260:180;const out=[];let b="";
  for(const s of t.split(/(?<=[.;:!?])(?=\s)/)){if(b&&(b+s).length>max){out.push(b.trim());b=""}b+=s}
  if(b.trim())out.push(b.trim());return out}
const ORD={1:"Eerste",2:"Tweede",3:"Derde"};
function heading(){const m=/^(?:([123]) )?(.+) (\d+)$/.exec($("#h1").textContent);if(!m)return $("#h1").textContent;
  return m[2]==="Psalmen"?`Psalm ${m[3]}.`:`${m[1]?ORD[m[1]]+" ":""}${m[2]}, hoofdstuk ${m[3]}.`}
function read(){return[...document.querySelectorAll("#text .v")].map(el=>{const c=el.cloneNode(true);c.querySelectorAll("sup,.dots").forEach(x=>x.remove());
  return{v:+el.dataset.v,p:pieces(spoken(c.textContent))}}).filter(x=>x.p.length)}

/* ---------- geluid op iPhone en iPad ---------- */
// De stille stand dempt daar ook de voorleesstem, tenzij de pagina als mediaspeler geldt. Daarom: geluidssoort "playback"
// en een onhoorbaar geluidje dat doorloopt zolang er wordt voorgelezen. Moet binnen de tik starten.
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1);
let hush=null;
function silentWav(){const n=8000,b=new Uint8Array(44+n).fill(128),d=new DataView(b.buffer),t=(o,x)=>[...x].forEach((c,i)=>b[o+i]=c.charCodeAt(0));
  t(0,"RIFF");d.setUint32(4,36+n,true);t(8,"WAVEfmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);
  d.setUint32(24,8000,true);d.setUint32(28,8000,true);d.setUint16(32,1,true);d.setUint16(34,8,true);t(36,"data");d.setUint32(40,n,true);
  let x="";for(const c of b)x+=String.fromCharCode(c);return"data:audio/wav;base64,"+btoa(x)}
const silence=silentWav();
function loud(on){if(!IOS)return;
  try{if(navigator.audioSession)navigator.audioSession.type=on?"playback":"auto"}catch(e){}
  try{if(on){if(!hush){hush=new Audio(silence);hush.loop=true}const p=hush.play();if(p)p.catch(()=>{})}else if(hush)hush.pause()}catch(e){}}

/* ---------- natuurlijke stem ---------- */
// De werker maakt per stuk tekst een WAV; het audio-element speelt ze achter elkaar af. We werken een stuk of wat vooruit.
let wk=null,ready=false,busyKey="",waiting=false,curKey="",miss=0,rtf=0,steps=Math.max(5,+store.get("bst-vls","6")||6),slow=false;
const buf=new Map(),player=NAT?new Audio():null,AHEAD=45;
const textAt=(q,p,h)=>h?heading():Q[q].p[p],keyOf=t=>pref()+"|"+t;
function upcoming(){const L=[];let q=qi,p=pi,h=intro;while(q<Q.length&&L.length<12){L.push(textAt(q,p,h));if(h)h=false;else if(++p>=Q[q].p.length){p=0;q++}}return L}
function boot(){if(wk)return;
  wk=new Worker("voorlees-stem.js",{type:"module"});
  wk.onmessage=e=>{const m=e.data;
    if(m.t==="voortgang"){if(state==="speelt"&&!ready){message(isIn()?"Stem laden…":`Stem downloaden… ${Math.round(m.done/1e6)} van ${Math.round(m.size/1e6)} MB. Laat de site open staan.`);bars(m.done/m.size)}}
    else if(m.t==="klaar"){ready=true;store.set("bst-vlm","1");bars();message("");if(state==="speelt"&&nat())playM()}
    else if(m.t==="geluid"){const k=busyKey;busyKey="";miss=0;
      buf.set(k,{url:URL.createObjectURL(new Blob([m.wav],{type:"audio/wav"})),sec:m.sec});
      if(m.sec>2){rtf=rtf?rtf*.6+m.ms/m.sec/1000*.4:m.ms/m.sec/1000;tune()}
      if(state==="speelt"&&waiting&&nat())playM();else feed()}
    else if(m.t==="fout"){console.warn("voorlezen",m.bij,m.msg);busyKey="";if(m.bij==="laad")return broken();
      if(++miss<3)feed();else if(state==="speelt"&&nat())broken()}};
  wk.onerror=e=>{console.warn("voorlezen",e.message);broken()};
  wk.postMessage({t:"laad"})}
// Aantal rekenstappen: meer klinkt beter, minder gaat sneller. Past zich aan het tempo van het apparaat aan.
function tune(){const r=rtf*rate,o=steps;if(r>.75&&steps>5)steps--;else if(r<.35&&steps<8)steps++;
  if(o!==steps){rtf=rtf*steps/o;store.set("bst-vls",steps)}slow=steps===5&&r>1}
function broken(){if(wk)wk.terminate();wk=null;ready=false;busyKey="";bars();
  if(state!=="speelt"||!nat())return;halt("pauze");
  message(navigator.onLine===false&&!isIn()?"Voor het downloaden van de stem is internet nodig.":"De natuurlijke stem kon niet geladen worden. Probeer het opnieuw of gebruik de stem van dit apparaat.");ask(true,"Opnieuw proberen")}
// Houd de voorraad op peil; steeds één stuk tegelijk, zodat een sprong meteen aan de beurt is.
function feed(){if(!ready||busyKey||!Q.length||!nat()||state!=="speelt")return;
  const L=upcoming(),keep=new Set(L.map(keyOf));keep.add(curKey);
  for(const[k,x]of buf)if(!keep.has(k)){URL.revokeObjectURL(x.url);buf.delete(k)}
  let sec=0;for(const t of L){const k=keyOf(t),x=buf.get(k);if(x){sec+=x.sec;if(sec>AHEAD*rate)return;continue}
    busyKey=k;wk.postMessage({t:"spreek",id:k,text:t,voice:+pref().slice(2),steps});return}}
// Genoeg klaar om te beginnen? Een traag apparaat bouwt eerst een voorraad op.
function enough(){const L=upcoming(),need=rtf*rate<.8?0:rtf*rate<1.1?12:25;let sec=0;
  for(const t of L){const x=buf.get(keyOf(t));if(!x)return sec>0&&sec>=need;sec+=x.sec;if(sec>=need)return true}return true}
function hold(){waiting=true;curKey="";player.loop=true;player.src=silence;player.play().catch(()=>{})}
function playM(){
  boot();mark();if(!ready){if(!waiting)hold();return}
  const id=++run,k=keyOf(textAt(qi,pi,intro)),x=buf.get(k);
  const next=()=>{if(id===run&&state==="speelt")advance()};
  if(curKey===k&&!player.ended&&player.currentTime>0){waiting=false;player.onended=next;player.playbackRate=rate;player.play().catch(blocked);feed();return}
  if(!x||(waiting&&!enough())){if(!waiting)hold();message(slow?"Je toestel heeft voor deze stem wat tijd nodig. Bij korte pauzes kun je ook de stem van dit apparaat kiezen.":"Stem wordt voorbereid…");feed();return}
  waiting=false;curKey=k;message("");player.loop=false;player.src=x.url;player.defaultPlaybackRate=player.playbackRate=rate;
  player.onended=next;
  player.play().catch(e=>{if(id===run)blocked(e)});feed()}
function blocked(e){if(e&&e.name==="AbortError")return;if(state==="speelt"){halt("pauze");message("Tik op afspelen om verder te gaan.")}}
function bars(v){const p=$("#vlprog");p.hidden=v===undefined;if(v!==undefined)p.value=v}
function ask(on,yes){$("#vlq").hidden=!on;$("#vlja").textContent=yes||"Natuurlijke stem downloaden";$("#vlnee").hidden=!DEV}
// Knoppen op het vergrendelscherm en op een koptelefoon.
function media(){const m=navigator.mediaSession;if(!m||!window.MediaMetadata)return;
  try{if(state==="uit"){m.metadata=null;m.playbackState="none";return}
    m.metadata=new MediaMetadata({title:key,artist:"Bijbelstudie",artwork:[{src:"icons/icon-512.png",sizes:"512x512",type:"image/png"}]});
    m.playbackState=state==="speelt"?"playing":"paused";
    for(const[a,f]of[["play",()=>state!=="speelt"&&toggle()],["pause",()=>state==="speelt"&&toggle()],["previoustrack",()=>jump(-1)],["nexttrack",()=>jump(1)]])m.setActionHandler(a,f)}catch(e){}}

/* ---------- afspelen ---------- */
// state: uit | vraag (stem downloaden?) | speelt | pauze | klaar. Stem van het apparaat: pauzeren = afbreken en het stuk onthouden, want pause()/resume() werkt niet op elk apparaat.
let state="uit",Q=[],qi=0,pi=0,intro=false,key="",run=0,utt=null,dog=0,tries=0,lock=null,touched=0,cut=0;
// Safari laat een uitspraak die vlak na cancel() komt zonder melding vallen: alleen afbreken als er iets loopt, en daarna even wachten.
const GAP=250;
function cancel(){if(player){player.pause();waiting=false}if(synth.speaking||synth.pending||synth.paused){synth.cancel();cut=Date.now()}}
const chapter=()=>$("#h1").textContent;
function say(){
  if(nat())return playM();
  if(Date.now()-cut<GAP)return again();
  clearTimeout(dog);const id=++run,x=Q[qi],text=intro?heading():x.p[pi];
  const u=utt=new SpeechSynthesisUtterance(text),v=voice();   // utt houdt de uitspraak vast, anders kan onend uitblijven
  u.lang=v?v.lang.replace("_","-"):"nl-NL";if(v)u.voice=v;u.rate=rate;
  let begun=false,t0=0;
  u.onstart=()=>{if(id!==run)return;begun=true;t0=Date.now();watch(id,text)};
  u.onend=()=>{if(id!==run||state!=="speelt")return;
    // Klaar in een fractie van de spreektijd: er is niets te horen geweest. Dan een andere stem proberen.
    if(text.length>20&&Date.now()-t0<text.length*12/rate){vi++;return retry(id)}
    tries=0;advance()};
  u.onerror=()=>{if(id!==run)return;if(!begun)vi++;retry(id)};
  dog=setTimeout(()=>{if(id===run&&!begun){vi++;retry(id)}},tries?6000:3000);
  synth.speak(u);if(synth.paused)synth.resume();mark();
}
// Blijft het einde van een stuk uit (bijvoorbeeld na een telefoontje), dan leest hij dat stuk opnieuw.
function watch(id,text){clearTimeout(dog);dog=setTimeout(()=>{if(id===run&&!document.hidden)retry(id)},(text.length/7/rate+6)*1000)}
function retry(id){if(id!==run||state!=="speelt")return;if(++tries>2)return fail();again()}
function again(){run++;clearTimeout(dog);if(nat()){if(synth.speaking||synth.pending)synth.cancel();return playM()}
  cancel();const id=run;setTimeout(()=>{if(id===run&&state==="speelt")say()},Math.max(0,cut+GAP-Date.now()))}
function advance(){
  if(intro)intro=false;else if(++pi>=Q[qi].p.length){pi=0;if(++qi>=Q.length){qi=0;halt("klaar");return}}
  say()}
function halt(s){state=s;run++;clearTimeout(dog);cancel();loud(false);unlock();draw()}
function fail(){halt("pauze");
  if(NAT)ask(true);message(voices().length||!synth.getVoices().length?"Voorlezen lukte niet. Tik op afspelen om het opnieuw te proberen.":"Op dit apparaat is geen Nederlandse stem gevonden. Voeg die toe in de instellingen van je apparaat, bij Toegankelijkheid of Tekst-naar-spraak, en open de site daarna opnieuw.")}
// De eerste keren op iPhone en iPad: wat je kunt nakijken als het stil blijft.
function hint(){const n=+store.get("bst-vlh","0");if(!IOS||n>2)return"";store.set("bst-vlh",n+1);
  return"Hoor je niets? Zet tijdens het voorlezen het volume hoger, zet de stille stand uit of kies hierboven een andere stem."}
function message(t){$("#vlmsg").textContent=t||"";$("#vlmsg").hidden=!t}
function begin(v){const L=read();if(!L.length)return;
  if(state!=="uit")halt("uit");
  Q=L;key=chapter();qi=v?Math.max(0,L.findIndex(x=>x.v>=v)):0;pi=0;intro=!v;curKey="";
  if(nat()&&!isIn()){state="vraag";drawVoices();draw();
    message(`Wil je een natuurlijke stem? Die wordt eenmalig gedownload (${MB} MB, liefst via wifi) en werkt daarna ook zonder internet.`);ask(true);return}
  go()}
// Altijd vanuit een tik aanroepen: iPhone en iPad staan geluid anders niet toe.
function go(){state="speelt";tries=0;miss=0;touched=0;ask(false);bars();message(nat()?"":hint());drawVoices();draw();loud(true);
  if(nat()){if(navigator.storage&&navigator.storage.persist&&!isIn())navigator.storage.persist().catch(()=>{});playM()}
  else if(synth.speaking||synth.pending)again();else say();
  wake()}
function toggle(){if(state==="speelt")halt("pauze");else if(state==="klaar")begin();else if(nat()&&!isIn()&&state==="vraag")$("#vlja").focus();else go()}
function jump(d){qi=Math.min(Q.length-1,Math.max(0,qi+(intro?0:d)));pi=0;intro=false;touched=0;tries=0;curKey="";if(state==="klaar")state="pauze";if(state==="speelt")again();draw();mark()}
function stop(){if(state==="uit")return;halt("uit");Q=[];ask(false);bars();message("");media()}
function rebuild(){const v=Q[qi]?Q[qi].v:0,h=intro,L=read();if(!L.length)return stop();Q=L;qi=Math.max(0,L.findIndex(x=>x.v>=v));pi=0;intro=h;curKey=""}

/* ---------- scherm ---------- */
function draw(){
  const on=state!=="uit",p=state==="speelt";media();
  for(const b of["#vlpp","#vlprev","#vlnext","#vlrate"])$(b).hidden=state==="vraag";$("#vlvoice").hidden=state==="vraag";bar.classList.toggle("on",on);
  $("#vlgo span").textContent=p?"Pauzeer":state==="pauze"?"Lees verder":"Lees voor";$("#vlgo svg").outerHTML=svg(p?"pause":"play");
  $("#vlpp").innerHTML=svg(p?"pause":"play");$("#vlpp").setAttribute("aria-label",p?"Pauzeer":state==="klaar"?"Lees opnieuw voor":"Lees verder");
  $("#vlrate").textContent=String(rate).replace(".",",")+"×";$("#vlrate").setAttribute("aria-label","Snelheid "+String(rate).replace(".",",")+", tik om te wijzigen");
  if(state==="uit"||state==="klaar")document.querySelectorAll(".vlnu").forEach(e=>e.classList.remove("vlnu"));
  title()}
function title(){const x=Q[qi];$("#vlt").textContent=state==="klaar"?`${key} is uit`:x?`${key}:${x.v}`:key}
function mark(){title();
  const el=document.querySelector(`#text .v[data-v="${Q[qi].v}"]`);if(!el||(el.classList.contains("vlnu")&&pi))return;
  document.querySelectorAll(".vlnu").forEach(e=>e!==el&&e.classList.remove("vlnu"));el.classList.add("vlnu");
  // Meescrollen, tenzij je zelf net gescrold hebt of een kaart open hebt.
  if(intro||Date.now()-touched<6000||$("#sheet").classList.contains("on"))return;
  const r=el.getBoundingClientRect();if(r.top>=70&&r.bottom<=innerHeight-150)return;
  scrollTo({top:scrollY+r.top-Math.max(90,innerHeight*.28),behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"})}
for(const t of["touchmove","wheel"])addEventListener(t,()=>{touched=Date.now()},{passive:true});

// Scherm aanhouden: als de telefoon vergrendelt, stopt de stem.
async function wake(){try{if(navigator.wakeLock&&!lock){const l=await navigator.wakeLock.request("screen");
  if(state!=="speelt"||lock){l.release();return}lock=l;l.addEventListener("release",()=>{if(lock===l)lock=null})}}catch(e){}}
function unlock(){if(lock){const l=lock;lock=null;l.release().catch(()=>{})}}
document.addEventListener("visibilitychange",()=>{if(document.hidden||state!=="speelt")return;wake();loud(true);
  if(nat()){if(player.paused)playM();return}
  if(!synth.speaking||synth.paused){tries=0;again()}else watch(run,utt.text)});
addEventListener("pagehide",()=>{if(state==="speelt")halt("pauze");else cancel()});

$("#vlgo").addEventListener("click",()=>["uit","klaar","vraag"].includes(state)?begin():toggle());
$("#vlpp").addEventListener("click",toggle);
$("#vlprev").addEventListener("click",()=>jump(-1));$("#vlnext").addEventListener("click",()=>jump(1));
$("#vlstop").addEventListener("click",()=>{stop();$("#vlgo").focus({preventScroll:true})});
$("#vlrate").addEventListener("click",()=>{rate=RATES[(RATES.indexOf(rate)+1)%RATES.length];store.set("bst-vlr",rate);draw();if(nat())player.playbackRate=rate;else if(state==="speelt")again()});
function pick(v){if(state==="speelt")halt("pauze");store.set("bst-vlst",v);vi=0;tries=0;ask(false);bars();drawVoices();rebuild();if(state==="uit")return;
  if(nat()&&!isIn()){state="vraag";draw();message(`Deze stem wordt eenmalig gedownload (${MB} MB, liefst via wifi) en werkt daarna ook zonder internet.`);ask(true)}else go()}
$("#vlvoice").addEventListener("change",e=>pick(e.target.value));
$("#vlja").addEventListener("click",()=>{if(!nat())store.set("bst-vlst","m:8");rebuild();if(state!=="uit")go()});
$("#vlnee").addEventListener("click",()=>pick("d:"));
$("#sbody").addEventListener("click",e=>{const b=e.target.closest("[data-vl]");if(b){begin(+b.dataset.vl);$("#close").click()}});

// Ander hoofdstuk: stoppen. Andere vertaling: verder bij hetzelfde vers in die vertaling.
function changed(){
  const ready=!!$("#text .v");start.hidden=!ready;
  if(state==="uit")return;
  if(chapter()!==key)return stop();
  if(!ready)return;
  rebuild();if(state==="speelt")again();else if(state==="pauze")mark()}
new MutationObserver(changed).observe($("#text"),{childList:true});
if(NAT&&$(".foot"))$(".foot").insertAdjacentHTML("beforeend",' Voorlezen gebeurt met een computerstem; de natuurlijke stem is <a href="https://huggingface.co/Supertone/supertonic-3">Supertonic 3</a> van Supertone (<a href="data/stem/LICENTIE.txt">licentie en voorwaarden</a>).');
changed();draw();drawVoices();
})();
