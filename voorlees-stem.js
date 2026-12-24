// Werker voor de natuurlijke voorleesstem: Supertonic 3 (Supertone, OpenRAIL-M) op het apparaat zelf, met ONNX Runtime Web (MIT).
// Modelbestanden: data/stem/ (stem.json noemt de delen). Ze worden bewaard in de cache "bst-stem", zodat het ook offline werkt.
import * as ort from "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.min.mjs";
ort.env.wasm.wasmPaths="https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";
ort.env.wasm.numThreads=1;   // GitHub Pages staat geen gedeeld geheugen toe
const BASE=new URL("data/stem/",self.location.href).href;
let M=null,S={},V=null,IX=null;

// Eén deel als bytes: uit de cache, anders downloaden (tick telt mee) en bewaren.
async function part(c,name,tick){
  const u=BASE+name,hit=await c.match(u);if(hit){const b=new Uint8Array(await hit.arrayBuffer());tick(b.length);return b}
  const r=await fetch(u);if(!r.ok)throw new Error("download "+r.status);
  const rd=r.body.getReader(),L=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;L.push(value);n+=value.length;tick(value.length)}
  const b=new Uint8Array(n);let o=0;for(const x of L){b.set(x,o);o+=x.length}
  await c.put(u,new Response(b,{headers:{"content-type":"application/octet-stream"}}));return b}
async function manifest(c){const u=BASE+"stem.json";
  try{const r=await fetch(u,{cache:"no-cache"});if(r.ok){await c.put(u,r.clone());return r.json()}}catch(e){}
  const h=await c.match(u);if(!h)throw new Error("geen verbinding");return h.json()}
async function bytes(c,f,tick){const out=new Uint8Array(f.size);let o=0;
  for(const p of f.parts){const b=await part(c,p,tick);out.set(b,o);o+=b.length}
  if(o!==f.size)throw new Error("onvolledig");return out}
async function load(){
  const c=await caches.open("bst-stem");M=await manifest(c);let done=0,last=0;
  const tick=n=>{done+=n;if(done-last>1e6||done===M.size){last=done;postMessage({t:"voortgang",done,size:M.size})}};
  // Eén model tegelijk in het geheugen zetten: op een telefoon is dat krap.
  for(const k of["duration_predictor","text_encoder","vector_estimator","vocoder"])
    S[k]=await ort.InferenceSession.create(await bytes(c,M.files[k],tick),{executionProviders:["wasm"]});
  const v=await bytes(c,M.files.voice,tick);const h=new BigInt64Array(v.buffer,0,6),F=new Float32Array(v.buffer,48);
  const[n,a,b,n2,d,e]=[...h].map(Number),T=a*b,D=d*e;
  V=Array.from({length:n},(_,i)=>({ttl:new ort.Tensor("float32",F.slice(i*T,(i+1)*T),[1,a,b]),dp:new ort.Tensor("float32",F.slice(n*T+i*D,n*T+(i+1)*D),[1,d,e])}));
  IX=new Int32Array((await bytes(c,M.files.indexer,tick)).buffer);
  // Oude delen van een vorige versie opruimen.
  const keep=new Set(Object.values(M.files).flatMap(f=>f.parts).concat("stem.json").map(n=>BASE+n));
  for(const r of await c.keys())if(!keep.has(r.url))await c.delete(r);
}
const gauss=n=>{const o=new Float32Array(n);for(let i=0;i<n;i+=2){const r=Math.sqrt(-2*Math.log(1-Math.random())),t=2*Math.PI*Math.random();o[i]=r*Math.cos(t);if(i+1<n)o[i+1]=r*Math.sin(t)}return o};
async function speak(text,voice,steps){
  let t=text.normalize("NFKD");if(!/[.!?;:,'")]$/.test(t))t+=".";
  const ids=[...`<nl>${t}</nl>`].map(ch=>IX[ch.codePointAt(0)]??-1).filter(i=>i>=0),L=ids.length;
  const text_ids=new ort.Tensor("int64",BigInt64Array.from(ids,BigInt),[1,L]),text_mask=new ort.Tensor("float32",new Float32Array(L).fill(1),[1,1,L]);
  const st=V[voice]||V[0],{rate,chunk,dim}=M.cfg;
  const dur=Object.values(await S.duration_predictor.run({text_ids,style_dp:st.dp,text_mask}))[0].data[0];
  const text_emb=Object.values(await S.text_encoder.run({text_ids,style_ttl:st.ttl,text_mask}))[0];
  const n=Math.max(1,Math.ceil(dur*rate/chunk)),latent_mask=new ort.Tensor("float32",new Float32Array(n).fill(1),[1,1,n]);
  let x=new ort.Tensor("float32",gauss(dim*n),[1,dim,n]);const total_step=new ort.Tensor("float32",[steps],[1]);
  for(let i=0;i<steps;i++)x=Object.values(await S.vector_estimator.run({noisy_latent:x,text_emb,style_ttl:st.ttl,latent_mask,text_mask,current_step:new ort.Tensor("float32",[i],[1]),total_step}))[0];
  const w=Object.values(await S.vocoder.run({latent:x}))[0].data;
  return wav(w.subarray(0,Math.min(w.length,Math.floor(dur*rate))),rate)}
// 16-bits WAV met een korte stilte erachter, zodat de stukken niet aan elkaar plakken.
function wav(f,rate){let top=.01;for(const s of f)top=Math.max(top,Math.abs(s));const g=Math.min(3,.89/top);
  const n=f.length+Math.round(rate*.25),b=new ArrayBuffer(44+n*2),d=new DataView(b),t=(o,s)=>{for(let i=0;i<s.length;i++)d.setUint8(o+i,s.charCodeAt(i))};
  t(0,"RIFF");d.setUint32(4,36+n*2,true);t(8,"WAVEfmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);
  d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);t(36,"data");d.setUint32(40,n*2,true);
  const o=new Int16Array(b,44);for(let i=0;i<f.length;i++)o[i]=Math.max(-1,Math.min(1,f[i]*g))*32767;
  return{b,sec:n/rate}}
let q=Promise.resolve();
onmessage=e=>{const m=e.data;q=q.then(async()=>{
  try{
    if(m.t==="laad"){await load();postMessage({t:"klaar"})}
    else if(m.t==="spreek"){const t0=performance.now(),r=await speak(m.text,m.voice,m.steps);
      postMessage({t:"geluid",id:m.id,wav:r.b,sec:r.sec,ms:performance.now()-t0},[r.b])}
  }catch(err){postMessage({t:"fout",bij:m.t,id:m.id,msg:String(err&&err.message||err)})}})};
