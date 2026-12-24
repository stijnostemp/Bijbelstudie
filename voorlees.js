// Voorlezen: leest het geopende hoofdstuk voor in de gekozen vertaling, met de Nederlandse stem van het apparaat zelf
// (Web Speech API). Er gaat geen tekst naar een server vanuit deze site en er is geen download nodig.
// Staat los van index.html: leest de verzen van het scherm (#text .v) en voegt zelf de knop en de bedieningsbalk toe.
// index.html levert alleen de knop [data-vl] in de verskaart ("Voorlezen vanaf dit vers").
(()=>{
const synth=window.speechSynthesis;
if(!synth||!window.SpeechSynthesisUtterance){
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
.vlbar [hidden]{display:none}
`;document.head.appendChild(css);
const I={play:'<path d="M7 4.5v15l12.5-7.5z"/>',pause:'<path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/>',prev:'<path d="M6 5h2.5v14H6zM19 5v14L9.5 12z"/>',next:'<path d="M15.5 5H18v14h-2.5zM5 5v14l9.5-7z"/>',stop:'<path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"/>'};
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const start=document.createElement("div");start.className="vlstart sans";start.hidden=true;
start.innerHTML=`<button id="vlgo">${svg("play")}<span>Lees voor</span></button>`;
$("#sub").after(start);
const bar=document.createElement("div");bar.className="vlbar sans";bar.setAttribute("role","region");bar.setAttribute("aria-label","Voorlezen");
bar.innerHTML=`<div class="vi"><div class="vr"><span class="vt" id="vlt"></span><button id="vlprev" aria-label="Vorig vers">${svg("prev")}</button><button class="vp" id="vlpp"></button><button id="vlnext" aria-label="Volgend vers">${svg("next")}</button><button class="vs2" id="vlrate"></button><button id="vlstop" aria-label="Stop met voorlezen">${svg("stop")}</button></div>
<select id="vlvoice" aria-label="Stem" hidden></select><p class="vm" id="vlmsg" role="status" hidden></p></div>`;
document.body.appendChild(bar);

/* ---------- stemmen ---------- */
const isNL=v=>/^nl([-_]|$)/i.test(v.lang);
// Fantasiestemmen van Apple (Eloquence) achteraan, Nederland vóór Vlaanderen.
const rank=v=>(/^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i.test(v.name)?4:0)+(/nl[-_]nl/i.test(v.lang)?0:1);
function voices(){const seen=new Set();return synth.getVoices().filter(v=>isNL(v)&&!seen.has(v.voiceURI)&&seen.add(v.voiceURI)).sort((a,b)=>rank(a)-rank(b))}
function voice(){const L=voices(),w=store.get("bst-vlv","");return L.find(v=>v.voiceURI===w)||L[0]||null}
function drawVoices(){const L=voices(),s=$("#vlvoice"),c=voice();s.hidden=L.length<2;
  s.replaceChildren(...L.map(v=>new Option("Stem: "+v.name+(/be$/i.test(v.lang)?" (Vlaams)":""),v.voiceURI,false,v===c)))}
if(synth.addEventListener)synth.addEventListener("voiceschanged",drawVoices);else synth.onvoiceschanged=drawVoices;

/* ---------- tekst ---------- */
function spoken(t){return t
  .replace(/\p{Lu}{2,}/gu,w=>w[0]+w.slice(1).toLowerCase())   // HEERE, HEER, KONING: als woord, niet als losse letters
  .replace(/\s+[-–—]\s+/g,", ").replace(/["“”„‘()[\]]/g," ").replace(/\s+([,.;:!?])/g,"$1").replace(/\s+/g," ").trim()}
// Korte stukken: sommige browsers breken lange uitspraken af, en na een pauze gaat het voorlezen verder bij het begin van het stuk.
function pieces(t){const out=[];let b="";
  for(const s of t.split(/(?<=[.;:!?])(?=\s)/)){if(b&&(b+s).length>180){out.push(b.trim());b=""}b+=s}
  if(b.trim())out.push(b.trim());return out}
const ORD={1:"Eerste",2:"Tweede",3:"Derde"};
function heading(){const m=/^(?:([123]) )?(.+) (\d+)$/.exec($("#h1").textContent);if(!m)return $("#h1").textContent;
  return m[2]==="Psalmen"?`Psalm ${m[3]}.`:`${m[1]?ORD[m[1]]+" ":""}${m[2]}, hoofdstuk ${m[3]}.`}
function read(){return[...document.querySelectorAll("#text .v")].map(el=>{const c=el.cloneNode(true);c.querySelectorAll("sup,.dots").forEach(x=>x.remove());
  return{v:+el.dataset.v,p:pieces(spoken(c.textContent))}}).filter(x=>x.p.length)}

/* ---------- afspelen ---------- */
// state: uit | speelt | pauze | klaar. Pauzeren = afbreken en het stuk onthouden, want pause()/resume() werkt niet op elk apparaat.
let state="uit",Q=[],qi=0,pi=0,intro=false,key="",run=0,utt=null,dog=0,tries=0,lock=null,touched=0;
const chapter=()=>$("#h1").textContent;
function say(){
  clearTimeout(dog);const id=++run,x=Q[qi],text=intro?heading():x.p[pi];
  const u=utt=new SpeechSynthesisUtterance(text),v=voice();   // utt houdt de uitspraak vast, anders kan onend uitblijven
  u.lang=v?v.lang.replace("_","-"):"nl-NL";if(v)u.voice=v;u.rate=rate;
  let begun=false;
  u.onstart=()=>{if(id!==run)return;begun=true;tries=0;watch(id,text)};
  u.onend=()=>{if(id===run&&state==="speelt")advance()};
  u.onerror=()=>{if(id!==run)return;begun?retry(id):fail()};
  dog=setTimeout(()=>{if(id===run&&!begun)retry(id)},5000);
  synth.speak(u);mark();
}
// Blijft het einde van een stuk uit (bijvoorbeeld na een telefoontje), dan leest hij dat stuk opnieuw.
function watch(id,text){clearTimeout(dog);dog=setTimeout(()=>{if(id===run&&!document.hidden)retry(id)},(text.length/7/rate+6)*1000)}
function retry(id){if(id!==run||state!=="speelt")return;if(++tries>2)return fail();again()}
function again(){run++;clearTimeout(dog);synth.cancel();const id=run;setTimeout(()=>{if(id===run&&state==="speelt")say()},80)}
function advance(){
  if(intro)intro=false;else if(++pi>=Q[qi].p.length){pi=0;if(++qi>=Q.length){qi=0;halt("klaar");return}}
  say()}
function halt(s){state=s;run++;clearTimeout(dog);synth.cancel();unlock();draw()}
function fail(){halt("pauze");
  message(voices().length||!synth.getVoices().length?"Voorlezen lukte niet. Tik op afspelen om het opnieuw te proberen.":"Op dit apparaat is geen Nederlandse stem gevonden. Voeg die toe in de instellingen van je apparaat, bij Toegankelijkheid of Tekst-naar-spraak, en open de site daarna opnieuw.")}
function message(t){$("#vlmsg").textContent=t||"";$("#vlmsg").hidden=!t}
function begin(v){const L=read();if(!L.length)return;
  const busy=synth.speaking||synth.pending;
  Q=L;key=chapter();qi=v?Math.max(0,L.findIndex(x=>x.v>=v)):0;pi=0;intro=!v;tries=0;touched=0;state="speelt";
  message("");drawVoices();draw();wake();
  // De eerste keer direct binnen de tik spreken: iPhone en iPad staan geluid anders niet toe.
  if(busy)again();else say()}
function toggle(){if(state==="speelt")halt("pauze");else if(state==="klaar")begin();else{state="speelt";tries=0;touched=0;message("");draw();wake();say()}}
function jump(d){qi=Math.min(Q.length-1,Math.max(0,qi+(intro?0:d)));pi=0;intro=false;touched=0;tries=0;if(state==="klaar")state="pauze";if(state==="speelt")again();draw();mark()}
function stop(){if(state==="uit")return;halt("uit");Q=[]}

/* ---------- scherm ---------- */
function draw(){
  const on=state!=="uit",p=state==="speelt";bar.classList.toggle("on",on);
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
document.addEventListener("visibilitychange",()=>{if(document.hidden||state!=="speelt")return;wake();
  if(!synth.speaking||synth.paused){tries=0;again()}else watch(run,utt.text)});
addEventListener("pagehide",()=>{if(state==="speelt")halt("pauze");else synth.cancel()});

$("#vlgo").addEventListener("click",()=>state==="uit"||state==="klaar"?begin():toggle());
$("#vlpp").addEventListener("click",toggle);
$("#vlprev").addEventListener("click",()=>jump(-1));$("#vlnext").addEventListener("click",()=>jump(1));
$("#vlstop").addEventListener("click",()=>{stop();$("#vlgo").focus({preventScroll:true})});
$("#vlrate").addEventListener("click",()=>{rate=RATES[(RATES.indexOf(rate)+1)%RATES.length];store.set("bst-vlr",rate);draw();if(state==="speelt")again()});
$("#vlvoice").addEventListener("change",e=>{store.set("bst-vlv",e.target.value);if(state==="speelt")again()});
$("#sbody").addEventListener("click",e=>{const b=e.target.closest("[data-vl]");if(b){begin(+b.dataset.vl);$("#close").click()}});

// Ander hoofdstuk: stoppen. Andere vertaling: verder bij hetzelfde vers in die vertaling.
function changed(){
  const ready=!!$("#text .v");start.hidden=!ready;
  if(state==="uit")return;
  if(chapter()!==key)return stop();
  if(!ready)return;
  const v=Q[qi].v,L=read();if(!L.length)return stop();
  Q=L;qi=Math.max(0,L.findIndex(x=>x.v>=v));pi=0;
  if(state==="speelt")again();else if(state==="pauze")mark()}
new MutationObserver(changed).observe($("#text"),{childList:true});
changed();draw();drawVoices();
})();
