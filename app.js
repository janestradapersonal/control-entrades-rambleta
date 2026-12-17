(()=>{
const API=window.RMB_API||'';
const HORA={1:'9.30 h',2:'10.15 h',3:'11.00 h'};
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let ls=null;try{ls=window.localStorage;ls.getItem('x')}catch(e){ls=null}
const lget=(k,d)=>{try{const v=ls&&ls.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}};
const lset=(k,v)=>{try{ls&&ls.setItem(k,JSON.stringify(v))}catch(e){}};

let FAMS=[],byN=new Map(),entries=new Map(),pending=new Set();
let concert=lget('rmb_concert',1),filter='all',pin=lget('rmb_pin','');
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
function setSync(t,c){const s=$('sync');s.textContent=t;s.style.color=c==='bad'?'var(--bad)':c==='ok'?'var(--ok)':''}
function applyList(list){const m=new Map();for(const e of list)m.set(e.id,e);
  for(const id of pending)if(entries.has(id))m.set(id,entries.get(id));entries=m;render()}

async function poll(){
  if(polling||document.hidden)return;polling=true;const w=writes;
  try{const j=await api('llista');if(w===writes&&!inflight)applyList(j.ent);setSync('Sincronitzat ✓ '+fmtT(Date.now()),'ok')}
  catch(e){if(e.code==='pin')return logout('El PIN ha canviat. Torna\'l a escriure.');setSync('Sense connexió…','bad')}
  finally{polling=false}
}
function startPoll(){clearInterval(pollT);pollT=setInterval(poll,4000)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});

// ---------- accés amb PIN ----------
function showGate(msg){$('app').hidden=true;$('gate').hidden=false;$('pinErr').textContent=msg||'';$('pin').value='';$('pin').focus()}
function logout(msg){clearInterval(pollT);pin='';lset('rmb_pin','');showGate(msg)}
$('logout').onclick=()=>logout('');
$('pinForm').onsubmit=async e=>{e.preventDefault();pin=$('pin').value.trim();if(!pin)return;$('pinErr').textContent='Comprovant…';await boot()};

async function boot(){
  if(!API){$('gate').hidden=false;$('pinErr').textContent='Falta configurar l\'adreça del full (config.js).';return}
  try{const j=await api('dades');
    FAMS=j.fams;byN=new Map(FAMS.map(f=>[f[0],f]));lset('rmb_pin',pin);
    $('gate').hidden=true;$('app').hidden=false;drawSeg();showIdle();applyList(j.ent);setSync('Sincronitzat ✓','ok');startPoll()}
  catch(e){if(e.code==='pin'){logout('PIN incorrecte.')}else{showGate('No es pot connectar amb el full. Revisa la connexió i torna-ho a provar.');}}
}

// ---------- interfície ----------
function drawSeg(){$('seg').innerHTML=[1,2,3].map(c=>`<button data-c="${c}" aria-pressed="${c===concert}">Concert ${c}<small>${HORA[c]}</small></button>`).join('')}
$('seg').onclick=e=>{const b=e.target.closest('button');if(!b)return;concert=+b.dataset.c;lset('rmb_concert',concert);drawSeg();render();showIdle()};
$('who').value=lget('rmb_who','');$('who').oninput=e=>lset('rmb_who',e.target.value);

const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
function famsHere(){return FAMS.filter(f=>f[2].includes(concert))}
function render(){
  if($('app').hidden)return;
  const fs=famsHere();let inn=0,fam=0;
  for(const f of fs){const a=entries.has(key(f[0],1,concert)),b=entries.has(key(f[0],2,concert));inn+=a+b;if(a||b)fam++}
  $('sIn').textContent=inn;$('sTot').textContent=fs.length*2;$('sFam').textContent=fam+' / '+fs.length;
  $('bar').style.width=(fs.length?inn/(fs.length*2)*100:0)+'%';
  const q=norm($('q').value.trim());
  const rows=fs.filter(f=>{const done=entries.has(key(f[0],1,concert))&&entries.has(key(f[0],2,concert));
    if(filter==='pend'&&done)return false;return !q||norm(f[1]).includes(q)});
  $('ul').innerHTML=rows.map(f=>{const t=k=>{const id=key(f[0],k,concert),e=entries.get(id);const w=pending.has(id)?' wait':'';
      return `<button class="tk${e?' on':''}${w}" data-n="${f[0]}" data-k="${k}">${e?'✓ '+fmtT(e.at):'Entrada '+k}</button>`};
    const other=f[2].length>1?` · també Concert ${f[2].filter(c=>c!==concert).join(', ')}`:'';
    return `<li><span class="n">${esc(f[1])}<small>RAMB-${String(f[0]).padStart(3,'0')}${other}</small></span>${t(1)}${t(2)}</li>`}).join('')||'<li><span class="n">Cap família coincideix.</span></li>';
}
$('q').oninput=render;
$('fAll').onclick=()=>{filter='all';$('fAll').setAttribute('aria-pressed','true');$('fPend').setAttribute('aria-pressed','false');render()};
$('fPend').onclick=()=>{filter='pend';$('fPend').setAttribute('aria-pressed','true');$('fAll').setAttribute('aria-pressed','false');render()};
$('ul').onclick=e=>{const b=e.target.closest('.tk');if(!b)return;const n=+b.dataset.n,k=+b.dataset.k,id=key(n,k,concert);
  if(pending.has(id))return;
  if(entries.has(id)){unmark(id,byN.get(n)[1],`Entrada ${k}/2 · Concert ${concert}`,'Entrada desmarcada')}else{check(n,k,true)}};

function showIdle(){const r=$('res');r.className='res';r.innerHTML=`<h2 style="color:var(--mute);font-size:22px">Esperant entrada… (Concert ${concert}, ${HORA[concert]})</h2>`}
function showMsg(cls,title,fam,det,undo){const r=$('res');r.className='res '+cls;void r.offsetWidth;r.classList.add('pop');
  r.innerHTML=`<h2>${esc(title)}</h2>${fam?`<div class="fam">${esc(fam)}</div>`:''}${det?`<div class="det">${esc(det)}</div>`:''}${undo?`<div class="acts"><button id="undo">Desfer</button></div>`:''}`;
  if(undo)$('undo').onclick=()=>unmark(undo,fam,det,'Validació desfeta');
  try{navigator.vibrate&&navigator.vibrate(cls==='ok'?80:[120,60,120])}catch(e){}}

function parse(txt){const m=String(txt).toUpperCase().match(/RAMB-?(\d{1,3})-(?:C\d-)?([12])/);return m?{n:+m[1],k:+m[2]}:null}
function handle(txt){const p=parse(txt);if(!p){showMsg('bad','Codi no reconegut','',String(txt).slice(0,60));return}check(p.n,p.k,false)}

async function check(n,k,manual){
  const f=byN.get(n);if(!f){showMsg('bad','Entrada desconeguda','',`RAMB-${String(n).padStart(3,'0')}-${k}`);return}
  const det=`Entrada ${k}/2`;
  if(!f[2].includes(concert)){showMsg('bad','No és d’aquest concert',f[1],`${det} · és per al Concert ${f[2].join(' i ')} (${f[2].map(c=>HORA[c]).join(' i ')})`);return}
  const id=key(n,k,concert),e=entries.get(id),c=concert;
  if(e){showMsg('bad','Ja s’ha fet servir',f[1],`${det} · validada a les ${fmtT(e.at)}${e.by?' ('+e.by+')':''}`);return}
  if(pending.has(id))return;
  const by=$('who').value.trim().slice(0,40);
  // resposta immediata; el full ho confirma en 1-3 segons
  entries.set(id,{id,n,k,concert:c,fam:f[1],at:Date.now(),by});pending.add(id);writes++;inflight++;render();
  const mate=entries.has(key(n,k===1?2:1,c));
  const okDet=`${det} · Concert ${c}${mate?' · ja han entrat les dues':''}${f[2].length>1?' · també ve a un altre concert':''}`;
  showMsg('ok',manual?'Marcada a mà ✓':'Entrada vàlida ✓',f[1],okDet,id);
  setSync('Desant…');
  try{const j=await api('marcar',{n,k,concert:c,fam:f[1],by});pending.delete(id);entries.set(id,j.rec);
    if(j.dup){showMsg('bad','Ja s’ha fet servir',f[1],`${det} · validada a les ${fmtT(j.rec.at)}${j.rec.by?' ('+j.rec.by+')':''} des d’un altre mòbil`)}
    setSync('Desat ✓','ok')}
  catch(err){pending.delete(id);entries.delete(id);
    if(err.code==='pin')return logout('El PIN ha canviat.');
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
$('cam').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  const r=$('res');r.className='res';r.innerHTML='<h2 style="font-size:22px">Llegint el QR…</h2>';
  try{const t=await decode(f);if(t)handle(t);else showMsg('bad','No s’ha pogut llegir el QR','','Torna-ho a provar més a prop, amb llum i el QR centrat.')}catch(err){showMsg('bad','No s’ha pogut llegir la foto','','Torna-ho a provar.')}};
$('camBtn').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('cam').click()}};

$('copy').onclick=async()=>{const fs=famsHere();const lines=fs.map(f=>{const a=entries.get(key(f[0],1,concert)),b=entries.get(key(f[0],2,concert));return [f[1],a?fmtT(a.at):'',b?fmtT(b.at):''].join('\t')});
  try{await navigator.clipboard.writeText(`Família\tEntrada 1\tEntrada 2\n`+lines.join('\n'));$('copied').textContent='Copiat. Enganxa-ho en un full de càlcul.'}catch(e){$('copied').textContent='No s’ha pogut copiar.'}};

let rArm=null;
$('reset').onclick=async()=>{const b=$('reset');
  if(!rArm){b.textContent=`Segur? Esborra totes les validacions del Concert ${concert}`;b.style.background='var(--bad)';b.style.color='#fff';rArm=setTimeout(()=>{rArm=null;b.textContent='Reiniciar aquest concert';b.style.background='';b.style.color=''},5000);return}
  clearTimeout(rArm);rArm=null;b.disabled=true;b.textContent='Esborrant…';const c=concert;writes++;inflight++;
  try{const j=await api('reset',{concert:c});for(const id of [...entries.keys()])if(id.endsWith('-c'+c))entries.delete(id);
    showMsg('warn',`Concert ${c} reiniciat`,'',`${j.deleted} validacions esborrades`)}
  catch(e){showMsg('bad','No s’ha pogut reiniciar','','No hi ha connexió amb el full.')}
  finally{inflight--;writes++;render();b.disabled=false;b.textContent='Reiniciar aquest concert';b.style.background='';b.style.color=''}};

// PIN per enllaç: ...#pin=123456 (no s'envia mai a cap servidor)
const hp=location.hash.match(/pin=([^&]+)/);if(hp){pin=decodeURIComponent(hp[1]);history.replaceState(null,'',location.pathname+location.search)}
if(pin){$('gate').hidden=false;$('pinErr').textContent='Connectant…';boot()}else showGate('');
})();
