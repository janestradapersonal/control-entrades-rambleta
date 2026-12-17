(()=>{
const API=window.RMB_API||'';
const HORA={1:'9.30 h',2:'10.15 h',3:'11.00 h'};
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let ls=null;try{ls=window.localStorage;ls.getItem('x')}catch(e){ls=null}
const lget=(k,d)=>{try{const v=ls&&ls.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}};
const lset=(k,v)=>{try{ls&&ls.setItem(k,JSON.stringify(v))}catch(e){}};

let FAMS=[],byN=new Map(),entries=new Map(),pending=new Set();
let concert=lget('rmb_concert',1),filter='all',pin=String(window.RMB_PIN||'');
let writes=0,inflight=0,polling=false,pollT=null;
const key=(n,k,c)=>`RAMB-${String(n).padStart(3,'0')}-${k}-c${c}`;
const fmtT=t=>new Date(t).toLocaleTimeString('ca-ES',{hour:'2-digit',minute:'2-digit'});

// ---------- servidor (Apps Script + Google Sheets) ----------
async function api(action,params={}){
  const u=new URL(API);u.searchParams.set('action',action);u.searchParams.set('pin',pin);
  for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
  const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),25000);
  try{const r=await fetch(u,{signal:ctl.signal,cache:'no-store'});const j=await r.json();
    if(!j.ok){const e=new Error(j.error||'error');e.code=j.error;throw e}return j}
  finally{clearTimeout(t)}
}
function setSync(t,c){for(const s of [$('sync'),$('liveSync')]){s.textContent=t;s.style.color=c==='bad'?'#ff8a80':c==='ok'?'#7ee2a8':''}$('sync').style.color=c==='bad'?'var(--bad)':c==='ok'?'var(--ok)':''}
function applyList(list){const m=new Map();for(const e of list)m.set(e.id,e);
  for(const id of pending)if(entries.has(id))m.set(id,entries.get(id));entries=m;render()}

async function poll(){
  if(polling||document.hidden)return;polling=true;const w=writes;
  try{const j=await api('llista');if(w===writes&&!inflight)applyList(j.ent);setSync('Sincronitzat ✓ '+fmtT(Date.now()),'ok')}
  catch(e){setSync('Sense connexió…','bad')}
  finally{polling=false}
}
function startPoll(){clearInterval(pollT);pollT=setInterval(poll,4000)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});

// ---------- accés amb PIN ----------
function showGate(msg){$('app').hidden=true;$('gate').hidden=false;$('pinErr').textContent=msg||''}
function logout(msg){clearInterval(pollT);showGate(msg)}
$('pinForm').onsubmit=async e=>{e.preventDefault();$('pinErr').textContent='Connectant…';await boot()};

async function boot(){
  if(!API){$('gate').hidden=false;$('pinErr').textContent='Falta configurar l\'adreça del full (config.js).';return}
  try{const j=await api('dades');
    FAMS=j.fams;byN=new Map(FAMS.map(f=>[f[0],f]));
    $('gate').hidden=true;$('app').hidden=false;drawSeg();showIdle();applyList(j.ent);setSync('Sincronitzat ✓','ok');startPoll()}
  catch(e){{showGate('No es pot connectar amb el full. Revisa la connexió i torna-ho a provar.');}}
}

// ---------- interfície ----------
function drawSeg(){$('seg').innerHTML=[1,2,3].map(c=>`<button data-c="${c}" aria-pressed="${c===concert}">Concert ${c}<small>${HORA[c]}</small></button>`).join('')}
$('seg').onclick=e=>{const b=e.target.closest('button');if(!b)return;concert=+b.dataset.c;lset('rmb_concert',concert);drawSeg();render();showIdle()};
$('who').value=lget('rmb_who','');$('who').oninput=e=>lset('rmb_who',e.target.value);

const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
const nq=f=>f[3]||2;const ks=f=>Array.from({length:nq(f)},(_,i)=>i+1);
function famsHere(){return FAMS.filter(f=>f[2].includes(concert))}
function render(){
  if($('app').hidden)return;
  const fs=famsHere();let inn=0,fam=0;
  let tot=0;for(const f of fs){const c=ks(f).filter(k=>entries.has(key(f[0],k,concert))).length;inn+=c;tot+=nq(f);if(c)fam++}
  $('sIn').textContent=inn;$('sTot').textContent=tot;$('sFam').textContent=fam+' / '+fs.length;
  if(live.on)liveCount();
  $('bar').style.width=(fs.length?inn/tot*100:0)+'%';
  const q=norm($('q').value.trim());
  const rows=fs.filter(f=>{const done=ks(f).every(k=>entries.has(key(f[0],k,concert)));
    if(filter==='pend'&&done)return false;return !q||norm(f[1]).includes(q)});
  $('ul').innerHTML=rows.map(f=>{const t=k=>{const id=key(f[0],k,concert),e=entries.get(id);const w=pending.has(id)?' wait':'';
      return `<button class="tk${e?' on':''}${w}" data-n="${f[0]}" data-k="${k}">${e?'✓ '+fmtT(e.at):'Entrada '+k}</button>`};
    const other=f[2].length>1?` · també Concert ${f[2].filter(c=>c!==concert).join(', ')}`:'';
    return `<li><span class="n">${esc(f[1])}<small>RAMB-${String(f[0]).padStart(3,'0')}${other}</small></span><span class="tks">${ks(f).map(t).join('')}</span></li>`}).join('')||'<li><span class="n">Cap família coincideix.</span></li>';
}
$('q').oninput=render;
$('fAll').onclick=()=>{filter='all';$('fAll').setAttribute('aria-pressed','true');$('fPend').setAttribute('aria-pressed','false');render()};
$('fPend').onclick=()=>{filter='pend';$('fPend').setAttribute('aria-pressed','true');$('fAll').setAttribute('aria-pressed','false');render()};
$('ul').onclick=e=>{const b=e.target.closest('.tk');if(!b)return;const n=+b.dataset.n,k=+b.dataset.k,id=key(n,k,concert);
  if(pending.has(id))return;
  if(entries.has(id)){unmark(id,byN.get(n)[1],`Entrada ${k}/${nq(byN.get(n))} · Concert ${concert}`,'Entrada desmarcada')}else{check(n,k,true)}};

function showIdle(){const r=$('res');r.className='res';r.innerHTML=`<h2 style="color:var(--mute);font-size:22px">Esperant entrada… (Concert ${concert}, ${HORA[concert]})</h2>`}
function showMsg(cls,title,fam,det,undo){
  const html=`<h2>${esc(title)}</h2>${fam?`<div class="fam">${esc(fam)}</div>`:''}${det?`<div class="det">${esc(det)}</div>`:''}${undo?`<div class="acts"><button class="undoB">Desfer</button></div>`:''}`;
  for(const r of [$('res'),$('liveRes')]){r.className='res '+cls;void r.offsetWidth;r.classList.add('pop');r.innerHTML=html;
    const u=r.querySelector('.undoB');if(u)u.onclick=()=>unmark(undo,fam,det,'Validació desfeta')}
  if(live.on){const a=$('aim');a.className='aim '+(cls==='ok'?'ok':cls==='bad'?'bad':'');clearTimeout(live.aimT);live.aimT=setTimeout(()=>a.className='aim',1200);liveCount()}
  beep(cls);
  try{navigator.vibrate&&navigator.vibrate(cls==='ok'?80:[120,60,120])}catch(e){}}

// ---------- so ----------
let actx=null;
function beep(cls){try{if(!actx)return;const t=actx.currentTime;
  const tones=cls==='ok'?[[1320,0,.12]]:cls==='bad'?[[330,0,.16],[330,.22,.16]]:[[660,0,.1]];
  for(const [f,d,len] of tones){const o=actx.createOscillator(),g=actx.createGain();o.type=cls==='ok'?'sine':'square';o.frequency.value=f;
    g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.35,t+d+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d+len);
    o.connect(g).connect(actx.destination);o.start(t+d);o.stop(t+d+len+.02)}}catch(e){}}

// ---------- càmera contínua ----------
const live={on:false,stream:null,timer:null,last:'',lastAt:0,busyUntil:0,det:null,cv:null,lock:null,aimT:null};
function liveCount(){let n=0;for(const id of entries.keys())if(id.endsWith('-c'+concert))n++;$('liveCnt').textContent=`${n} validades al Concert ${concert}`}
async function openLive(){
  try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();actx.resume&&actx.resume()}catch(e){}
  $('liveC').textContent=`Concert ${concert} · ${HORA[concert]}`;$('liveRes').className='res';$('liveRes').innerHTML='<h2 style="font-size:22px;opacity:.8">Esperant entrada…</h2>';
  $('live').hidden=false;document.body.style.overflow='hidden';live.on=true;liveCount();$('liveMsg').textContent='Obrint càmera…';
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){$('liveMsg').textContent='Aquest navegador no pot obrir la càmera. Fes servir la foto.';return}
  try{live.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}})}
  catch(e){$('liveMsg').textContent='No s’ha pogut obrir la càmera (cal donar permís).';return}
  if(!live.on){stopStream();return}
  const v=$('video');v.srcObject=live.stream;try{await v.play()}catch(e){}
  $('liveMsg').textContent='Apunta al QR de l’entrada';
  if(!live.det&&'BarcodeDetector' in window){try{const f=await BarcodeDetector.getSupportedFormats();if(f.includes('qr_code'))live.det=new BarcodeDetector({formats:['qr_code']})}catch(e){}}
  try{live.lock=await navigator.wakeLock?.request('screen')}catch(e){}
  clearInterval(live.timer);live.timer=setInterval(scanFrame,200);
}
let scanning=false;
async function scanFrame(){
  if(!live.on||scanning)return;const v=$('video');if(v.readyState<2||!v.videoWidth)return;
  if(Date.now()<live.busyUntil)return;scanning=true;
  try{let txt=null;
    // només llegim el que hi ha dins del requadre: retallem aquella zona de la imatge de la càmera
    const vr=v.getBoundingClientRect(),ar=$('aim').getBoundingClientRect(),vw=v.videoWidth,vh=v.videoHeight;
    const s=Math.max(vr.width/vw,vr.height/vh),ox=(vr.width-vw*s)/2,oy=(vr.height-vh*s)/2,bw=4;
    let sx=(ar.left+bw-vr.left-ox)/s,sy=(ar.top+bw-vr.top-oy)/s,sw=(ar.width-2*bw)/s,sh=(ar.height-2*bw)/s;
    sx=Math.max(0,sx);sy=Math.max(0,sy);sw=Math.min(vw-sx,sw);sh=Math.min(vh-sy,sh);
    if(!(sw>20&&sh>20))return;
    const sc=Math.min(1,640/Math.max(sw,sh)),w=Math.round(sw*sc),h=Math.round(sh*sc);
    const cv=live.cv||(live.cv=document.createElement('canvas'));cv.width=w;cv.height=h;const cx=cv.getContext('2d',{willReadFrequently:true});
    cx.fillStyle='#fff';cx.fillRect(0,0,w,h);cx.drawImage(v,sx,sy,sw,sh,0,0,w,h);
    if(live.det){try{const r=await live.det.detect(cv);if(r[0])txt=r[0].rawValue}catch(e){live.det=null}}
    if(txt==null&&window.jsQR){const r=jsQR(cx.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'});if(r)txt=r.data}
    if(txt){const now=Date.now();
      // la mateixa entrada davant la càmera: no la tornem a comptar fins que passin 4 s
      if(txt===live.last&&now-live.lastAt<4000){live.lastAt=now}
      else{live.last=txt;live.lastAt=now;live.busyUntil=now+1300;handle(txt)}}
  }finally{scanning=false}
}
function stopStream(){if(live.stream){for(const t of live.stream.getTracks())t.stop();live.stream=null}$('video').srcObject=null}
function closeLive(){live.on=false;clearInterval(live.timer);stopStream();try{live.lock&&live.lock.release()}catch(e){}live.lock=null;
  $('live').hidden=true;document.body.style.overflow='';$('aim').className='aim'}
$('liveBtn').onclick=openLive;$('liveClose').onclick=closeLive;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&live.on)closeLive()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&live.on)closeLive()});

function parse(txt){const m=String(txt).toUpperCase().match(/RAMB-?(\d{1,3})-(?:C\d-)?(\d{1,2})(?!\d)/);return m?{n:+m[1],k:+m[2]}:null}
function handle(txt){const p=parse(txt);if(!p){showMsg('bad','Codi no reconegut','',String(txt).slice(0,60));return}check(p.n,p.k,false)}

async function check(n,k,manual){
  const f=byN.get(n);if(!f){showMsg('bad','Entrada desconeguda','',`RAMB-${String(n).padStart(3,'0')}-${k}`);return}
  if(!(k>=1&&k<=nq(f))){showMsg('bad','Entrada desconeguda',f[1],`RAMB-${String(n).padStart(3,'0')}-${k}`);return}
  const det=`Entrada ${k}/${nq(f)}`;
  if(!f[2].includes(concert)){showMsg('bad','No és d’aquest concert',f[1],`${det} · és per al Concert ${f[2].join(' i ')} (${f[2].map(c=>HORA[c]).join(' i ')})`);return}
  const id=key(n,k,concert),e=entries.get(id),c=concert;
  if(e){showMsg('bad','Ja s’ha fet servir',f[1],`${det} · validada a les ${fmtT(e.at)}${e.by?' ('+e.by+')':''}`);return}
  if(pending.has(id))return;
  const by=$('who').value.trim().slice(0,40);
  // resposta immediata; el full ho confirma en 1-3 segons
  entries.set(id,{id,n,k,concert:c,fam:f[1],at:Date.now(),by});pending.add(id);writes++;inflight++;render();
  const mate=ks(f).every(x=>x===k||entries.has(key(n,x,c)));
  const okDet=`${det} · Concert ${c}${mate?(nq(f)===2?' · ja han entrat les dues':' · ja han entrat totes'):''}${f[2].length>1?' · també ve a un altre concert':''}`;
  showMsg('ok',manual?'Marcada a mà ✓':'Entrada vàlida ✓',f[1],okDet,id);
  setSync('Desant…');
  const t=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  try{const j=await api('marcar',{n,k,concert:c,fam:f[1],by,t});pending.delete(id);entries.set(id,j.rec);
    if(j.dup){showMsg('bad','Ja s’ha fet servir',f[1],`${det} · validada a les ${fmtT(j.rec.at)}${j.rec.by?' ('+j.rec.by+')':''} des d’un altre mòbil`)}
    setSync('Desat ✓','ok')}
  catch(err){pending.delete(id);entries.delete(id);
    
    showMsg('bad','No s’ha pogut desar',f[1],`${det} · no hi ha connexió amb el full. Torna-ho a provar.`);setSync('Error en desar','bad')}
  finally{inflight--;writes++;render()}
}
async function unmark(id,fam,det,title){
  const prev=entries.get(id);if(!prev||pending.has(id))return;
  entries.delete(id);pending.add(id);writes++;inflight++;render();showMsg('warn',title,fam,det);setSync('Desant…');
  try{await api('desmarcar',{id});setSync('Desat ✓','ok')}
  catch(err){entries.set(id,prev);showMsg('bad','No s’ha pogut desmarcar',fam,'No hi ha connexió amb el full. Torna-ho a provar.');setSync('Error en desar','bad')}
  finally{pending.delete(id);inflight--;writes++;render()}
}

$('codeForm').onsubmit=e=>{e.preventDefault();const v=$('code').value;$('code').value='';if(v.trim())handle(v)};

// foto de la càmera -> QR
async function decode(file){
  const img=await createImageBitmap(file);
  if('BarcodeDetector' in window){try{const bd=new BarcodeDetector({formats:['qr_code']});const r=await bd.detect(img);if(r[0])return r[0].rawValue}catch(e){}}
  if(!window.jsQR)return null;
  for(const max of [1000,1600,700]){const sc=Math.min(1,max/Math.max(img.width,img.height));const w=Math.round(img.width*sc),h=Math.round(img.height*sc);
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;const cx=cv.getContext('2d');cx.drawImage(img,0,0,w,h);
    const r=jsQR(cx.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'});if(r)return r.data}
  return null}
$('camBtn').addEventListener('click',()=>{try{actx=actx||new (window.AudioContext||window.webkitAudioContext)()}catch(e){}});
$('cam').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  const r=$('res');r.className='res';r.innerHTML='<h2 style="font-size:22px">Llegint el QR…</h2>';
  try{const t=await decode(f);if(t)handle(t);else showMsg('bad','No s’ha pogut llegir el QR','','Torna-ho a provar més a prop, amb llum i el QR centrat.')}catch(err){showMsg('bad','No s’ha pogut llegir la foto','','Torna-ho a provar.')}};
$('camBtn').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('cam').click()}};

$('copy').onclick=async()=>{const fs=famsHere();const lines=fs.map(f=>{return [f[1],...ks(f).map(k=>{const e=entries.get(key(f[0],k,concert));return e?fmtT(e.at):''})].join('\t')});
  try{await navigator.clipboard.writeText(`Família\t${Array.from({length:Math.max(2,...fs.map(nq))},(_,i)=>'Entrada '+(i+1)).join('\t')}\n`+lines.join('\n'));$('copied').textContent='Copiat. Enganxa-ho en un full de càlcul.'}catch(e){$('copied').textContent='No s’ha pogut copiar.'}};

let rArm=null;
$('reset').onclick=async()=>{const b=$('reset');
  if(!rArm){b.textContent=`Segur? Esborra totes les validacions del Concert ${concert}`;b.style.background='var(--bad)';b.style.color='#fff';rArm=setTimeout(()=>{rArm=null;b.textContent='Reiniciar aquest concert';b.style.background='';b.style.color=''},5000);return}
  clearTimeout(rArm);rArm=null;b.disabled=true;b.textContent='Esborrant…';const c=concert;writes++;inflight++;
  try{const j=await api('reset',{concert:c});for(const id of [...entries.keys()])if(id.endsWith('-c'+c))entries.delete(id);
    showMsg('warn',`Concert ${c} reiniciat`,'',`${j.deleted} validacions esborrades`)}
  catch(e){showMsg('bad','No s’ha pogut reiniciar','','No hi ha connexió amb el full.')}
  finally{inflight--;writes++;render();b.disabled=false;b.textContent='Reiniciar aquest concert';b.style.background='';b.style.color=''}};

// Sense PIN: s'entra directament (el PIN del servidor és a config.js)
if(location.hash.includes('pin='))history.replaceState(null,'',location.pathname+location.search);
$('gate').hidden=false;$('pinErr').textContent='Connectant…';boot();
})();
