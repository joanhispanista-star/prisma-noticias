
/* ============================================================
   PRISMA · Noticias del mundo — motor de una sola página
   Todo en el dispositivo. Sin backend propio.
   ============================================================ */
"use strict";

/* ---------- utilidades cortas ---------- */
const $  = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>[...r.querySelectorAll(s)];
const el = (t,c,h)=>{const e=document.createElement(t); if(c)e.className=c; if(h!=null)e.innerHTML=h; return e;};
const enc = encodeURIComponent;
function esc(s){return (s==null?'':String(s)).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));}
function stripHtml(s){const d=document.createElement('div'); d.innerHTML=s||''; return (d.textContent||'').replace(/\s+/g,' ').trim();}
function toast(m){const t=$('#toast'); t.textContent=m; t.classList.add('on'); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove('on'),2600);}
function shareArticle(title,url){
  if(!url) return;
  if(navigator.share){ navigator.share({title:title||'Prisma · Noticias',text:title,url}).catch(()=>{}); }
  else if(navigator.clipboard){ navigator.clipboard.writeText(url).then(()=>toast('Enlace copiado')).catch(()=>toast('No se pudo copiar')); }
  else toast(url);
}
/* un titular viene de fuera: solo se enlaza lo que es una página web */
const enlace=u=>/^https?:\/\//i.test(u||'')?esc(u):'#';
const ico=n=>`<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const plural=(n,uno,varios)=>n+' '+(n===1?uno:varios);
const sinTildes=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const vacio=html=>`<div class="empty"><p>${html}</p></div>`;
const pausa=()=>new Promise(r=>setTimeout(r,30));     // deja que el navegador pinte antes de ponerse a contar
function hace(ts){
  if(!ts) return '';
  const m=Math.max(0,Math.round((Date.now()-ts)/60000));
  if(m<1) return 'ahora mismo';
  if(m<60) return 'hace '+m+'\u00a0min';                  // el número y su unidad no se separan al final del renglón
  const h=Math.round(m/60); if(h<24) return 'hace '+h+'\u00a0h';
  const d=Math.round(h/24); if(d<7) return 'hace '+plural(d,'día','días').replace(' ','\u00a0');
  return 'el '+new Date(ts).toLocaleDateString('es-CO',{day:'numeric',month:'short',year:'numeric'});
}
const hora=ts=>ts?`<time data-ts="${ts}">${hace(ts)}</time>`:'';
/* renglones grises mientras algo llega */
function esperar(caja,n,clase){ caja.innerHTML=''; for(let i=0;i<n;i++) caja.appendChild(el('div','sk'+(clase?' '+clase:''),'<div class="l"></div><div class="l s"></div>')); }

/* ---------- almacenamiento ---------- */
const SK='noticias_v1', KK='noticias_api_key';
const defaults={ lang:'es', auto:false, proxy:'auto', worker:'', cat:'todas', reg:'todas', bias:'all', off:[], saved:[], follows:[], lastVisit:0, reports:[], lugares:[], videos:'mio' };
let ST = load();
function load(){ try{ return Object.assign({}, defaults, JSON.parse(localStorage.getItem(SK)||'{}')); }catch(e){ return {...defaults}; } }
function save(){ try{ localStorage.setItem(SK, JSON.stringify(ST)); }catch(e){} }
function getKey(){ try{ return localStorage.getItem(KK)||''; }catch(e){ return ''; } }
function setKey(k){ try{ k? localStorage.setItem(KK,k): localStorage.removeItem(KK); }catch(e){} }

/* ============================================================
   CATÁLOGO DE MEDIOS  (semilla; el workflow lo amplía/corrige)
   sesgo_num: -3 izquierda … 0 centro … +3 derecha
   sesgo: izq | ci | centro | cd | der | estatal
   ============================================================ */
let CATALOGO = []; /* se carga desde catalogo.json en boot() */

let byId = {}, DOMAIN_IDX = {};
/* dominio → id de medio (para reconocer el sesgo en resultados externos de GDELT) */
function buildIndexes(){
  byId = {}; CATALOGO.forEach(o=>byId[o.id]=o);
  DOMAIN_IDX = {};
  CATALOGO.forEach(o=>{ try{ DOMAIN_IDX[new URL(o.sitio).hostname.replace(/^www\./,'')]=o.id; }catch(e){} });
}

/* clase css de sesgo a partir del número/etiqueta */
function biasClass(o){
  if(o.sesgo==='estatal') return 'estatal';
  const n=o.sesgo_num;
  if(n<=-1.5) return 'izq'; if(n<=-0.5) return 'ci'; if(n<0.5) return 'centro'; if(n<1.5) return 'cd'; return 'der';
}
function biasWord(o){
  if(o.sesgo==='estatal') return 'Estatal';
  // enteras: el reportero del Canal lee esta palabra en voz alta, y «centro izq» no es español
  return {izq:'Izquierda',ci:'Centro-izquierda',centro:'Centro',cd:'Centro-derecha',der:'Derecha'}[biasClass(o)];
}

/* ============================================================
   PROXY / lectura de feeds
   ============================================================ */
/* Puentes públicos, verificados uno por uno el 6-ago-2026 DESDE GitHub Pages
   (que es lo único que cuenta: cada puente decide según el origen que le llama):
     corsproxy  → responde ~78% de los 221 medios, y rápido. El mejor hoy.
     allorigins → saturado: casi siempre tarda o corta, pero es el ÚNICO que
                  sirve Google News (a corsproxy, Google le devuelve 503).
     codetabs   → muerto.
     corseu     → muerto.
   Por eso ninguno va solo: se corre una carrera y gana el que conteste. */
/* EL PUENTE DE PRISMA. La portada ya no lo necesita (la trae el robot); lo que
   sigue esperándolo son las búsquedas: Mi pueblo y los rumores.
   Se monta gratis en 10 minutos siguiendo DESPLEGAR-PUENTE.txt y se pega aquí:
     const PUENTE_OFICIAL='https://prisma-puente.TU-USUARIO.workers.dev';
   Vacío, la app funciona igual y esas búsquedas miran solo en lo que Prisma ya
   tiene, diciéndolo: los puentes públicos gratuitos están caídos o saturados. */
const PUENTE_OFICIAL='';
const puente=()=>(((ST.worker&&ST.worker.trim())||PUENTE_OFICIAL)||'').replace(/\/+$/,'');
const PROXIES={
  worker:     u=>puente()+'/?url='+enc(u),
  corsproxy:  u=>'https://corsproxy.io/?url='+enc(u),
  allorigins: u=>'https://api.allorigins.win/raw?url='+enc(u),
  codetabs:   u=>'https://api.codetabs.com/v1/proxy/?quest='+enc(u),
  corseu:     u=>'https://cors.eu.org/'+u,
  direct:     u=>u
};
const hasWorker=()=>!!puente();
/* la fiabilidad de cada proxy cambia por día; al arrancar sondeamos y usamos el que responda.
   Si el usuario configuró su PUENTE PROPIO (Cloudflare Worker), ese manda siempre. */
let PROXY_WINNER=null, PROXY_WINNERS=[], probeDone=null;
function hashId(s){ let h=0; s=String(s); for(let i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))>>>0; return h; }
function proxyChain(id){
  const p=ST.proxy, base=['corsproxy','allorigins','codetabs','corseu','direct'];
  const lead=hasWorker()?['worker']:[];
  if(p==='direct') return [...new Set([...lead,'direct','corseu','allorigins'])];
  if(p&&p!=='auto'&&PROXIES[p]) return [...new Set([...lead,p,...base.filter(x=>x!==p)])];
  // reparte el proxy líder entre los ganadores sanos (evita el "efecto rebaño" de un solo proxy)
  const W=PROXY_WINNERS.filter(n=>n!=='worker');
  let leadProxies;
  if(W.length>1 && id!=null){ const rot=hashId(id)%W.length; leadProxies=[W[rot],...W.filter((_,i)=>i!==rot)]; }
  else if(W.length){ leadProxies=W; }
  else { leadProxies=PROXY_WINNER?[PROXY_WINNER]:[]; }
  const rest=[...leadProxies,...base.filter(x=>!leadProxies.includes(x))];
  return [...new Set([...lead,...rest])];
}
async function probeProxy(){
  if(ST.proxy && ST.proxy!=='auto') return;   // proxy fijado por el usuario
  if(probeDone) return probeDone;
  probeDone=(async()=>{
    const test='https://feeds.bbci.co.uk/news/world/rss.xml';
    const cands=hasWorker()?['worker','corsproxy','allorigins','codetabs']:['corsproxy','allorigins','codetabs'];
    const winners=[];
    await Promise.all(cands.map(name=>(async()=>{
      try{ const c=new AbortController(); const to=setTimeout(()=>c.abort(),5500);
        const r=await fetch(PROXIES[name](test),{signal:c.signal}); clearTimeout(to);
        if(!r.ok){ puenteTumbar(name); return; } const t=await r.text();
        if(/<rss|<feed|<channel/i.test(t.slice(0,400))){ puenteOk(name); winners.push(name); if(!PROXY_WINNER) PROXY_WINNER=name; } // el 1º que valide se aplica en caliente
        else puenteTumbar(name);
      }catch(e){ puenteTumbar(name); }   // ni la BBC: a ese no se le pregunta en 10 minutos
    })()));
    PROXY_WINNERS=winners;
    if(!PROXY_WINNER && winners.length) PROXY_WINNER=winners[0];
  })();
  return probeDone;
}
/* ---------- salud de los puentes ----------
   Los puentes públicos se mueren sin avisar: el 14-nov-2026 estaban caídos los
   cuatro (corsproxy pasó a pedir clave y contesta 401). Y uno muerto no siempre
   falla rápido: codetabs se queda colgado hasta agotar el reloj, y como la
   carrera espera a todos, CADA medio perdía 6 s antes de llegar al recurso que
   sí funcionaba. Medido en la web publicada: 71 s de carga y seguía.
   Aquí se cuenta cuántas veces seguidas falla cada puente. A la tercera se le
   deja de preguntar 10 minutos; pasado ese rato se le da otra oportunidad, así
   que si un puente revive vuelve a entrar solo, sin tocar código.
   Solo cuenta como fallo DEL PUENTE lo que es culpa suya: que no conteste, que
   se cuelgue o que nos rechace (401/402/403/429). Si contesta pero el medio no
   trae noticias, el puente está sano y el problema es del medio. */
const SALUD={}, CAIDO_MS=10*60*1000, FALLOS_PARA_CAER=3;
function puenteVivo(n){ const s=SALUD[n]; return !(s&&s.hasta&&Date.now()<s.hasta); }
function puenteFallo(n){
  if(n==='direct') return;               // 'directo' no es un puente: ahí quien falla es el medio
  const s=SALUD[n]=SALUD[n]||{f:0,hasta:0};
  if(++s.f>=FALLOS_PARA_CAER){ s.hasta=Date.now()+CAIDO_MS; s.f=0; }
}
function puenteTumbar(n){ if(n!=='direct') SALUD[n]={f:0,hasta:Date.now()+CAIDO_MS}; }
function puenteOk(n){ const s=SALUD[n]; if(s){ s.f=0; s.hasta=0; } }
const RECHAZO=new Set([401,402,403,429]);
/* una petición por una vía, con reloj, que además lleva la cuenta de su salud.
   Devuelve el texto, o null si no sirvió. */
async function pedirPorVia(name,url,timeout,opciones){
  const ctrl=new AbortController(); const to=setTimeout(()=>ctrl.abort(),timeout);
  try{
    const r=await fetch(PROXIES[name](url),Object.assign({signal:ctrl.signal},opciones||{}));
    if(!r.ok){ if(RECHAZO.has(r.status)) puenteFallo(name); return null; }
    puenteOk(name);
    return letras(await r.arrayBuffer(),r.headers.get('content-type'));
  }catch(e){ puenteFallo(name); return null; }
  finally{ clearTimeout(to); }
}
/* No todos los medios escriben en UTF-8 (Reforma, Folha, Global Times): leídos como
   si lo fueran, cada tilde sale rota. Es la misma cuenta que hace el robot: primero
   UTF-8 estricto y, si no cuadra, lo que diga el propio feed. */
function letras(bytes,tipo){
  try{ return new TextDecoder('utf-8',{fatal:true}).decode(bytes); }catch(e){}
  const inicio=new TextDecoder('windows-1252').decode(bytes.slice(0,300));
  const dice=[(String(tipo||'').match(/charset=["']?([^;"'\s]+)/i)||[])[1],(inicio.match(/encoding=["']([^"']+)/i)||[])[1]].find(x=>x&&!/^utf-?8$/i.test(x));
  try{ return new TextDecoder(dice||'windows-1252').decode(bytes); }catch(e){ return new TextDecoder('windows-1252').decode(bytes); }
}

/* ---------- memoria de vía por medio ----------
   Muchas fuentes (El País, NYT, Fox, DW, RTVE…) entregan su RSS con permiso CORS:
   se pueden leer EN DIRECTO, sin puente, más rápido y sin gastar el cupo de nadie.
   Apuntamos por qué vía respondió cada medio para ir por ahí primero la próxima vez. */
const VK='nvia_v1', VIA_TTL=7*24*3600*1000;
let VIA=(()=>{ try{ const o=JSON.parse(localStorage.getItem(VK)||'{}'), n={}, now=Date.now();
    for(const k in o){ if(o[k]&&o[k].n&&now-o[k].t<VIA_TTL) n[k]=o[k]; } return n; }catch(e){ return {}; } })();
let viaDirty=false, viaTimer=null;
/* se guarda poco después de aprender algo: la portada tarda en terminar y el
   lector puede irse antes; lo aprendido no se puede perder por eso. */
function viaSet(id,name){ const c=VIA[id]; if(!c||c.n!==name){ VIA[id]={n:name,t:Date.now()}; viaDirty=true; clearTimeout(viaTimer); viaTimer=setTimeout(viaSave,1500); } }
function viaSave(){ if(!viaDirty) return; viaDirty=false; try{ localStorage.setItem(VK,JSON.stringify(VIA)); }catch(e){} }
/* orden de vías para UN medio: su puente propio manda; luego la vía que ya le funcionó;
   y si aún no sabemos nada de él, 'directo' entra en la carrera (si la fuente no lo permite
   falla en milisegundos, así que probarlo no cuesta tiempo). */
function outletChain(id){
  const base=proxyChain(id), lead=hasWorker()?['worker']:[];
  const k=VIA[id]&&VIA[id].n;
  const usable=k && (k==='direct' || (PROXIES[k] && (k!=='worker'||hasWorker())));
  return [...new Set([...lead, usable?k:'direct', ...base])];
}
/* Carrera EN PARALELO de todas las vías: gana la primera que traiga algo con cuerpo.
   Antes iba en fila y cada una podía comerse 8 s: con dos puentes muertos delante,
   un solo canal de YouTube tardaba medio minuto (la pestaña Video, 51 s en total). */
async function fetchText(url,{timeout=8000}={}){
  const names=proxyChain().filter(puenteVivo);
  if(!names.length) throw new Error('sin puente');
  try{
    return await Promise.any(names.map(async name=>{
      const t=await pedirPorVia(name,url,timeout,{headers:{'Accept':'text/xml,application/xml,application/rss+xml,text/html,*/*'}});
      if(!t||t.length<=60) throw 0;
      return t;
    }));
  }catch(e){ throw new Error('sin puente'); }
}
/* carrera de proxies en paralelo: gana el primero que responda (para GDELT / búsquedas puntuales) */
async function fetchViaAny(url,timeout=8000){
  const names=proxyChain().filter(n=>n!=='direct'&&puenteVivo(n));
  if(!names.length) throw new Error('sin puente');
  return await Promise.any(names.map(async name=>{
    const t=await pedirPorVia(name,url,timeout);
    if(t&&t.length>40) return t; throw new Error('bad');
  }));
}

/* ---------- parseo RSS/Atom ---------- */
function tag(node,name){ const e=node.getElementsByTagName(name); return e&&e[0]?e[0]:null; }
function tagText(node,name){ const e=tag(node,name); return e? (e.textContent||'').trim():''; }
function pickImg(node,desc,enlace){
  const c=[], de=(n,k)=>[...node.getElementsByTagName(n)].forEach(e=>c.push(e.getAttribute(k)||''));
  for(const m of node.getElementsByTagName('media:content')){ const u=m.getAttribute('url')||''; if(m.getAttribute('medium')==='image'||/image/.test(m.getAttribute('type')||'')||/\.(jpg|jpeg|png|webp)/i.test(u)) c.push(u); }
  de('media:thumbnail','url');
  for(const e of node.getElementsByTagName('enclosure')) if(/image/.test(e.getAttribute('type')||'')) c.push(e.getAttribute('url')||'');
  de('itunes:image','href');
  c.push(...HISTORIAS.fotosDelTexto(desc));
  for(const u of c){ const limpia=u&&HISTORIAS.fotoDe(u,enlace); if(limpia) return limpia; }
  return '';
}
function parseFeed(xml, outlet){
  let doc; try{ doc=new DOMParser().parseFromString(xml,'text/xml'); }catch(e){ return []; }
  if(!doc||doc.getElementsByTagName('parsererror').length) {
    try{ doc=new DOMParser().parseFromString(xml,'text/html'); }catch(e){ return []; }
  }
  let nodes=[...doc.getElementsByTagName('item')];
  if(!nodes.length) nodes=[...doc.getElementsByTagName('entry')];
  const out=[];
  for(const n of nodes){
    const title=stripHtml(tagText(n,'title')); if(!title) continue;
    let link=tagText(n,'link');
    if(!link){ const ls=n.getElementsByTagName('link'); for(const l of ls){ const rel=l.getAttribute('rel'); if(!rel||rel==='alternate'){ link=l.getAttribute('href')||''; if(link)break; } } }
    let descRaw=tagText(n,'description')||tagText(n,'summary')||tagText(n,'content:encoded')||tagText(n,'content');
    const desc=HISTORIAS.letras(stripHtml(descRaw)).slice(0,320);
    const dateS=tagText(n,'pubDate')||tagText(n,'published')||tagText(n,'updated')||tagText(n,'dc:date');
    let ts=dateS? Date.parse(dateS): 0; if(isNaN(ts)) ts=0;
    // Google News añade " - Medio" al final del titular: lo quitamos
    let ftitle=title;
    if(link && link.indexOf('news.google.')>-1) ftitle=title.replace(/\s+[-–|]\s+[^-–|]{2,45}$/,'').trim()||title;
    // categorías/etiquetas propias del feed (señal fuerte para clasificar)
    const cats=[...n.getElementsByTagName('category')].map(c=>((c.getAttribute&&c.getAttribute('term'))||c.textContent||'').trim().toLowerCase()).filter(Boolean).slice(0,6);
    const secc=(link.match(/\/(mundo|internacional|world|politic[ao]|economi[ao]|business|money|tecnolog[ií]a|technology|tech|ciencia|science|salud|health|deporte|sport|cultura|culture|entertainment|espectaculos|farandula|gente|opinion)\b/i)||[])[1];
    if(secc) cats.push(secc.toLowerCase());
    const img=pickImg(n,descRaw,link);
    ftitle=HISTORIAS.titularLimpio(ftitle,outlet,link); if(!ftitle||!ts) continue;      // la misma regla que usa el robot: sin fecha no se sabe si es de hoy
    out.push({title:ftitle,link,desc,ts,img,outlet:outlet.id,cats});
  }
  return out;
}

/* ---------- caché por medio ---------- */
/* un proxy con timeout → items parseados (o null) */
async function tryProxy(url,name,outlet,timeout){
  const t=await pedirPorVia(name,url,timeout);
  if(!t||t.length<60) return null;
  try{ const items=parseFeed(t,outlet); return items.length?items:null; }catch(e){ return null; }
}
/* carrera en paralelo: gana la 1ª vía que devuelva items; si ninguna, null.
   Devuelve también CUÁL ganó, para recordarla. */
async function raceProxies(url,names,outlet,timeout){
  if(!names.length) return null;
  try{
    return await Promise.any(names.map(async name=>{
      const it=await tryProxy(url,name,outlet,timeout);
      if(it&&it.length) return {items:it,via:name};
      throw 0;
    }));
  }catch(e){ return null; }
}
/* fetch JSON con timeout (los fallbacks antes NO lo tenían → colas de minutos) */
/* noticias.html pide el catálogo y los titulares desde su primera línea */
const pronto=k=>{ const p=typeof PRONTO==='object'&&PRONTO&&PRONTO[k]; if(p) PRONTO[k]=null; return p||null; };
/* El archivo del robot pesa 450 KB: con señal lenta (0,4 Mbps) son 9 segundos. Antes se cortaba
   a los 7 aunque estuviera llegando bien, y quien entraba por primera vez se quedaba sin portada.
   Ahora se corta cuando DEJA de llegar, no por ir despacio. */
const aTiempo=(promesa,ms)=>{ let t; return Promise.race([promesa,new Promise((_,no)=>{ t=setTimeout(()=>no(new Error('dejó de llegar')),ms); })]).finally(()=>clearTimeout(t)); };
async function traerJson(pedido,callado){
  const r=await aTiempo(pedido,callado); if(!r||r.ok===false) throw new Error('no llegó');
  if(!r.body||!r.body.getReader) return aTiempo(r.json(),30000);
  const lector=r.body.getReader(), partes=[];
  try{ for(;;){ const {done,value}=await aTiempo(lector.read(),callado); if(done) break; partes.push(value); } }
  catch(e){ lector.cancel().catch(()=>{}); throw e; }
  return JSON.parse(await new Blob(partes).text());
}
async function fetchJsonT(url,timeout){
  const ctrl=new AbortController(); const to=setTimeout(()=>ctrl.abort(),timeout);
  try{ const r=await fetch(url,{signal:ctrl.signal}); return await r.json(); }
  finally{ clearTimeout(to); }
}
/* cascada por feed con PRESUPUESTO total por medio: carrera de proxies → allorigins/get → rss2json */
async function fetchOutletItems(outlet){
  const started=Date.now(), BUDGET=9000;
  const timeLeft=()=>BUDGET-(Date.now()-started);
  for(const url of (outlet.rss||[])){
    if(timeLeft()<1200) break;                       // sin presupuesto: no arranques otra dirección
    const chain=outletChain(outlet.id), sabido=VIA[outlet.id]&&VIA[outlet.id].n;
    // 1) si aún no sabemos por dónde entra este medio, 'directo' va SOLO y primero:
    //    no gasta cupo de ningún puente (corsproxy corta con 429 al rato) y, si la
    //    fuente no lo permite, falla en milisegundos. Solo se paga la primera visita.
    if(!sabido||sabido==='direct'){
      const it=await tryProxy(url,'direct',outlet,Math.min(2500,timeLeft()));
      if(it&&it.length){ viaSet(outlet.id,'direct'); return it; }
    }
    const puentes=chain.filter(n=>n!=='direct'&&puenteVivo(n));   // a un puente caído no se le espera
    // 2) carrera EN PARALELO de los 3 puentes líderes (antes era en fila, 4×7s)
    const won=await raceProxies(url,puentes.slice(0,3),outlet,Math.min(6000,timeLeft()));
    if(won){ viaSet(outlet.id,won.via); return won.items; }
    // 2b) resto de puentes, en serie pero con presupuesto
    for(const name of puentes.slice(3)){
      if(timeLeft()<1200) break;
      const items=await tryProxy(url,name,outlet,Math.min(5000,timeLeft()));
      if(items&&items.length){ viaSet(outlet.id,name); return items; }
    }
    // 2) AllOrigins /get (ahora CON timeout): el XML viene dentro de JSON.contents
    if(timeLeft()>1200 && puenteVivo('allorigins')){   // mismo servidor que allorigins: si cayó uno, cayó el otro
      try{ const j=await fetchJsonT('https://api.allorigins.win/get?url='+enc(url),Math.min(5000,timeLeft()));
        if(j&&j.contents){ puenteOk('allorigins'); const it=parseFeed(j.contents,outlet); if(it.length) return it; } }
      catch(e){ puenteFallo('allorigins'); }
    }
    // 3) rss2json (ahora CON timeout): JSON ya limpio, último recurso
    /* rss2json NO aguanta una portada: medido el 14-nov-2026, contesta 429
       ("estás convirtiendo feeds nuevos demasiado rápido") incluso con 1,2 s
       entre peticiones; solo acierta con los feeds que ya tiene en su caché.
       Va bajo el mismo cortacircuito: al tercer rechazo seguido se le deja en
       paz 10 minutos, en vez de mandarle los otros 80 medios a estrellarse. */
    if(timeLeft()>1200 && puenteVivo('rss2json')){
      try{ const j=await fetchJsonT('https://api.rss2json.com/v1/api.json?rss_url='+enc(url),Math.min(5000,timeLeft()));
        if(j&&j.status==='ok') puenteOk('rss2json'); else puenteFallo('rss2json');
        if(j&&j.status==='ok'&&Array.isArray(j.items)){
          const it=j.items.map(x=>({title:stripHtml(x.title),link:x.link,
            desc:stripHtml(x.description||x.content||'').slice(0,320),
            ts:Date.parse(x.pubDate)||0, img:HISTORIAS.fotoDe(x.thumbnail||(x.enclosure&&x.enclosure.link),x.link), outlet:outlet.id})).map(a=>Object.assign(a,{title:HISTORIAS.titularLimpio(a.title,outlet,a.link)})).filter(a=>a.title&&a.ts);
          if(it.length) return it; } }catch(e){ puenteFallo('rss2json'); }
    }
  }
  return [];
}
const memCache={};
async function loadOutlet(outlet){
  const ttl=10*60*1000, ck='nfeed_'+outlet.id;
  if(memCache[ck]&&Date.now()-memCache[ck].t<ttl) return memCache[ck].items;
  try{ const raw=JSON.parse(localStorage.getItem(ck)||'null'); if(raw&&Date.now()-raw.t<ttl){ memCache[ck]=raw; return raw.items; } }catch(e){}
  if(!outlet.rss||!outlet.rss.length) return [];
  let items=await fetchOutletItems(outlet);
  // sin resultado → sirve la última copia buena (modo offline / proxies caídos)
  if(!items.length){ try{ const raw=JSON.parse(localStorage.getItem(ck)||'null'); if(raw&&raw.items&&raw.items.length) return raw.items; }catch(e){} }
  const rec={t:Date.now(),items};
  memCache[ck]=rec; try{ localStorage.setItem(ck,JSON.stringify(rec)); }catch(e){}
  return items;
}
async function mapLimit(items,limit,fn){
  const ret=new Array(items.length); let i=0;
  const workers=Array.from({length:Math.min(limit,items.length||1)},async()=>{
    while(i<items.length){ const idx=i++; try{ ret[idx]=await fn(items[idx],idx); }catch(e){ ret[idx]=null; } }
  });
  await Promise.all(workers); return ret;
}

/* La IA que usa quien pone su clave. El nombre va una sola vez: el día que Anthropic
   retire este modelo se cambia aquí y nada más. La respuesta llega en bloques y no
   siempre el primero es el texto, así que se escogen por su tipo. */
const MODELO_IA='claude-haiku-4-5-20251001';
const textoIA=j=>((j&&j.content)||[]).filter(b=>b.type==='text').map(b=>b.text).join('').trim();

/* ---------- traducción ---------- */
async function translate(text,target){
  target=target||ST.lang||'es'; if(!text) return text;
  const key=getKey();
  // 1) Anthropic (mejor calidad)
  if(key){
    try{
      const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
        body:JSON.stringify({model:MODELO_IA,max_tokens:500,messages:[{role:'user',content:`Traduce al ${target==='es'?'español':target} de forma natural y neutral, sin añadir nada. Devuelve SOLO la traducción:\n\n${text}`}]})});
      const j=await r.json(), t=textoIA(j); if(t&&j.stop_reason!=='refusal') return t;
    }catch(e){}
  }
  // 2) Google (endpoint gtx): directo (manda CORS *) y si falla, vía proxy
  try{
    const u='https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl='+target+'&dt=t&q='+enc(text);
    let raw='';
    try{ const r=await fetch(u); if(r.ok) raw=await r.text(); }catch(e){}
    if(!raw){ try{ raw=await fetchText(u,{timeout:9000}); }catch(e){} }
    if(raw){ const data=JSON.parse(raw); if(data&&data[0]) return data[0].map(s=>s[0]).join(''); }
  }catch(e){}
  // 3) MyMemory (respaldo oficial; asume origen inglés si no se detecta)
  try{
    const r=await fetch('https://api.mymemory.translated.net/get?q='+enc(text.slice(0,480))+'&langpair=en|'+target);
    const j=await r.json(); const t=j&&j.responseData&&j.responseData.translatedText; if(t&&!/MYMEMORY WARNING/i.test(t)) return t;
  }catch(e){}
  return text;
}

/* ============================================================
   ESTADO DE LA PORTADA
   ============================================================ */
let FEED=[], loading=false, feedToken=0;
/* ============================================================
   EL ROBOT DE TITULARES
   ============================================================
   El navegador no puede leer casi ningún RSS, y los puentes públicos que lo
   hacían por él se murieron tres veces (la última, el 14-nov-2026, los cuatro a
   la vez: la portada quedó en 15 medios). Un servidor sí puede. Así que un robot
   en GitHub (herramientas/robot-titulares.js) les pregunta a los 221 medios varias
   veces al día y deja UN archivo con sus titulares, tal cual los publican.
   La app lee ese archivo primero, y después refresca por su cuenta los medios que
   se dejan leer desde el navegador. Solo si el robot lleva más de un día parado se
   vuelve al camino de los puentes.
   El robot no elige ni reescribe: qué sale y en qué orden lo decide esta app. */
const ROBOT_URL='https://raw.githubusercontent.com/joanhispanista-star/prisma-noticias/datos/titulares.json';
/* Con cuántas horas se da por parado. Estaba en 3 y era un error de medida: a GitHub
   se le pide una vuelta cada 20 minutos, pero la da cuando puede. En 100 vueltas
   seguidas (827 horas, hasta el 25-dic-2026) la mediana fue 7 h y el hueco más largo
   25,8 h: el 64 % del tiempo la app creía parado a un robot sano, enseñaba 100 medios
   en vez de 221 y se iba a buscar puentes que llevan meses caídos. */
const RK='ntit_v1', ROBOT_FRESCO_MS=30*3600*1000;
let ROBOT=null, robotPedido=0;
function robotArmar(doc){
  if(!doc||!Array.isArray(doc.items)||!doc.generado) return null;
  const t=Date.parse(doc.generado); if(!t) return null;
  const porMedio={};
  /* La copia guardada puede ser de antes de una regla nueva, así que se vuelve a pasar.
     Y sin fecha no entra nada: el feed viejo de CNN, muerto desde 2023, solo traía
     anuncios de tarjetas de crédito, y la app los mostraba como titulares de hoy. */
  for(const a of doc.items){
    const o=a&&byId[a.outlet]; if(!o||!a.ts) continue;
    a.title=HISTORIAS.titularLimpio(a.title,o,a.link); a.desc=HISTORIAS.letras(a.desc); a.img=HISTORIAS.fotoDe(a.img,a.link);
    if(a.title) (porMedio[a.outlet]=porMedio[a.outlet]||[]).push(a);
  }
  const medios=new Set(Object.keys(porMedio));
  // los videos de cada canal; la miniatura se deduce del identificador, por eso no viaja
  const videos={};
  for(const v of (doc.videos||[])){
    if(!v||!v.vid||!v.outlet||!byId[v.outlet]) continue;
    (videos[v.outlet]=videos[v.outlet]||[]).push({vid:v.vid,title:v.title||'',pub:v.pub||0,outlet:v.outlet,
      img:v.img||('https://i.ytimg.com/vi/'+v.vid+'/hqdefault.jpg')});
  }
  const shorts=(doc.shorts||[]).filter(v=>v&&v.vid&&byId[v.outlet]).sort((a,b)=>(b.pub||0)-(a.pub||0));
  const desmentidos=(doc.desmentidos||[]).filter(x=>x&&x.title&&x.link&&x.d);
  // los medios que se dejan leer desde el navegador: el robot los comprueba en cada vuelta
  const directos=new Set(doc.directos||[]);
  return medios.size ? {t,porMedio,medios,videos,shorts,desmentidos,directos} : null;
}
const robotFresco=()=>!!(ROBOT && Date.now()-ROBOT.t<ROBOT_FRESCO_MS);
const robotTraeVideos=()=>robotFresco() && !!ROBOT.videos && Object.keys(ROBOT.videos).length>0;
function robotGuardar(doc){
  const s=JSON.stringify(doc);
  try{ localStorage.setItem(RK,s); }
  catch(e){   // sin sitio: las copias medio por medio ya sobran casi todas; se sueltan y se reintenta
    try{ Object.keys(localStorage).filter(k=>k.startsWith('nfeed_')).forEach(k=>localStorage.removeItem(k)); localStorage.setItem(RK,s); }catch(e2){}
  }
}
const robotGuardado=()=>{ try{ return robotArmar(JSON.parse(localStorage.getItem(RK)||'null')); }catch(e){ return null; } };
let robotEnCamino=null;
function cargarRobot(){
  if(robotEnCamino) return robotEnCamino;                    // la portada, Shorts y Video lo piden a la vez: es el mismo pedido
  // como mucho una petición cada 2 minutos: GitHub entrega la misma copia durante 5
  if(ROBOT && Date.now()-robotPedido<120000) return Promise.resolve(ROBOT);
  robotPedido=Date.now();
  robotEnCamino=(async()=>{
    try{
      const doc=await traerJson(pronto('robot')||fetch(ROBOT_URL),12000), r=robotArmar(doc);
      if(r){ ROBOT=r; robotGuardar(doc); }
    }catch(e){}
    if(!ROBOT) ROBOT=robotGuardado();                        // sin red o sin archivo: la última copia que se guardó en este aparato
    robotEnCamino=null;
    return ROBOT;
  })();
  return robotEnCamino;
}
/* Los filtros de la portada NO deciden qué medios se cargan. Lo hacían, y de ahí
   salía una mentira: con «Derecha» escogida solo se cargaban los de derecha, y la
   app anunciaba que la izquierda no cubría la noticia. Se cargan todos los que
   están encendidos y se filtra después (portada.js). */
const encendidos=()=>CATALOGO.filter(o=>!ST.off.includes(o.id));
/* solo si el robot está parado: pedirles a 221 medios desde un teléfono satura los
   puentes, así que se toman 100 repartidos entre todas las regiones */
function activeOutlets(){
  const list=encendidos();
  if(list.length>100){
    const rank={alta:0,media:1,mixta:2,baja:3}, byReg={};
    list.forEach(o=>{ (byReg[o.region]=byReg[o.region]||[]).push(o); });
    Object.values(byReg).forEach(a=>a.sort((x,y)=>(rank[x.cred]||2)-(rank[y.cred]||2)));
    const regs=Object.keys(byReg), out=[]; let i=0, guard=0;
    while(out.length<100 && guard++<2000){ const r=regs[i%regs.length]; i++; if(byReg[r] && byReg[r].length) out.push(byReg[r].shift()); if(regs.every(r=>!byReg[r].length)) break; }
    return out;
  }
  return list;
}
/* Lo que trajo el robot más lo recién leído: el feed de ahora pudo soltar ya una
   noticia que hace una hora sí estaba, y perderla le quitaría una raya a su historia. */
const POR_MEDIO=16, REFRESCO_MS=40*60*1000;
function juntarTitulares(nuevos,viejos){
  const k=new Set(), r=[];
  for(const a of nuevos.concat(viejos||[])){ const t=a.title.toLowerCase(); if(k.has(t)) continue; k.add(t); r.push(a); if(r.length>=POR_MEDIO) break; }
  return r;
}
let pintada=false;            // ¿ya hubo una primera portada?
/* qué se dice donde todavía no hay titulares: si vienen en camino o si no se pudo */
const sinTitulares=()=>vacio(loading||!feedToken?'Los titulares se están cargando. Van a aparecer aquí solos.':'No pudimos traer los titulares. Revisa tu conexión y <button type="button" class="enlace" onclick="buildFeed()">vuelve a intentarlo</button>.');
function repintarEspera(){ if($('#vocesSpectrum').dataset.espera) vocesSpectrum(); if(MAPA.svg&&$('#v-mundo').classList.contains('on')) pintarLugar(); }
async function buildFeed(pedido){
  const yo=++feedToken; loading=true;
  if(!FEED.length){ esqueletoLista(); repintarEspera(); }
  updateNet();
  const medios=encendidos();
  if(!medios.length){
    FEED=[]; PORTADA.historias=[]; loading=false; $('#loadmore').style.display='none';
    $('#feed').innerHTML=CATALOGO.length?vacio('Tienes apagados todos los medios. Enciende alguno en Ajustes y vuelve.'):'';
    if(!CATALOGO.length) sinCodigo();                        // la lista de medios no llegó: no es que estén apagados
    return;
  }
  const porMedio=new Map();
  const juntar=()=>{ FEED=[...porMedio.values()].flat().sort((a,b)=>(b.ts||0)-(a.ts||0)); };
  /* al lector no se le mueve la lista mientras lee: si ya está en algo, se le avisa
     que llegaron titulares y él decide cuándo ponerlos */
  const mostrar=()=>{
    armarHistorias();
    if(pedido||!pintada||!ocupado()){ pintada=true; $('#novedad').hidden=true; pintarPortada(); }
    else { const n=$('#novedad'); n.textContent='Llegaron titulares más nuevos. Ponerlos en la lista'; n.hidden=false; }
    if($('#v-mundo').classList.contains('on')) verMapa();
    if($('#v-canal').classList.contains('on')) pintarPrevia();
    if($('#vocesSpectrum').dataset.espera) vocesSpectrum();          // quien entró a Comparar antes que los titulares
  };
  /* Primero el archivo del robot, tenga la edad que tenga: la portada sale en un
     segundo y con todos los medios. Su edad se dice, no se esconde. */
  const poner=async r=>{
    porMedio.clear(); medios.forEach(o=>{ const t=r.porMedio[o.id]; if(t) porMedio.set(o.id,t); });
    juntar(); updateNet(); await pausa();
    if(yo===feedToken) mostrar();
  };
  const traido=cargarRobot(); let puesto=null;
  /* Quien vuelve tiene en su aparato lo de la última visita. Si la red no contesta pronto sale
     eso, con su edad a la vista, y lo nuevo entra al llegar: antes miraba barras grises. */
  if(!FEED.length&&!await Promise.race([traido.then(()=>true),new Promise(r=>setTimeout(r,1200,false))])){
    if(!ROBOT) ROBOT=robotGuardado();
    if(yo!==feedToken) return;
    if(robotFresco()) await poner(puesto=ROBOT);
  }
  const robot=await traido;
  if(yo!==feedToken) return;
  if(robot&&!(puesto&&puesto.t===robot.t)) await poner(robot);
  if(yo!==feedToken) return;
  /* Después se refresca lo que se puede sin intermediarios: los medios que se dejan
     leer desde el navegador. Con el robot parado de verdad (más de 30 h) se vuelve
     al camino largo de los puentes, que es lento pero es lo que hay. */
  const vivo=robotFresco();
  let pedir=[];
  if(!vivo) pedir=activeOutlets();
  else {
    if(pedido||Date.now()-robot.t>REFRESCO_MS) pedir=medios.filter(o=>robot.directos.has(o.id));
    if(hasWorker()) pedir=pedir.concat(medios.filter(o=>!robot.medios.has(o.id)));    // con puente propio, también lo que el robot no trajo
  }
  if(!vivo&&pedir.length){
    probeProxy();
    if(probeDone) await Promise.race([probeDone, new Promise(r=>setTimeout(r,1500))]);
    if(yo!==feedToken) return;
  }
  let nuevos=0, turno=Date.now();
  await mapLimit(pedir,vivo?5:8,async o=>{
    const url=(o.rss||[])[0];
    const items= vivo&&robot.directos.has(o.id) ? (url?await tryProxy(url,'direct',o,6000):null) : await loadOutlet(o);
    if(yo!==feedToken||!items||!items.length) return;
    const antes=porMedio.get(o.id)||[], sabidos=new Set(antes.map(a=>a.title.toLowerCase()));
    nuevos+=items.filter(a=>!sabidos.has(a.title.toLowerCase())).length;
    porMedio.set(o.id,juntarTitulares(items,antes));
    if(!vivo&&Date.now()-turno>2500){ turno=Date.now(); juntar(); mostrar(); }        // sin robot van llegando de a poco: se enseña lo que hay
  });
  if(yo!==feedToken) return;
  viaSave(); loading=false;
  if(nuevos){ juntar(); await pausa(); if(yo!==feedToken) return; mostrar(); }
  if(!FEED.length){ pintarLista(); repintarEspera(); const s=$('#abierta .sk'); if(s) s.remove(); }
}
/* clasificación de categoría: 1) etiquetas del propio feed, 2) puntuación por palabras (ES+EN, con límites de palabra) */
const CAT_RULES=[
  {key:'deportes', res:[
    /\b(f[uú]tbol|balompi[eé]|goleador|gol(es)?|futbolista|fichaje|mundial de f[uú]tbol|copa (am[eé]rica|libertadores|del rey|mundial)|champions|premier league|la liga|nba|nfl|mlb|tenis|wimbledon|roland garros|f[oó]rmula 1|\bf1\b|motogp|ciclismo|marat[oó]n|ol[ií]mpic|olimpiad|selecci[oó]n nacional|delantero|arquer[oa]|penal(ti)?|hat-?trick|messi|cristiano ronaldo|mbapp[eé]|nadal|alcaraz|vinicius|clasificatori)\b/gi,
    /\b(soccer|football match|playoffs?|touchdown|quarterback|striker|goalkeeper|world cup|super bowl|grand slam|formula one|athletics|gold medal|\bnba\b|\bnfl\b|premier league)\b/gi]},
  {key:'cultura', res:[
    /\b(m[uú]sica|canci[oó]n|cantante|[aá]lbum|concierto|gira musical|artista|far[aá]ndula|celebridad|famos[oa]s?|actor|actriz|pel[ií]cula|estreno|serie de tv|netflix|premios?|grammy|[oó]scars?|libro|novela|museo|regget[oó]n|reggaet[oó]n|k-?pop|shakira|bad bunny|beyonc[eé]|taylor swift|karol g|carnaval|telenovela|videoclip)\b/gi,
    /\b(music|\bsong\b|singer|\balbum\b|concert|\bmovie\b|\bfilm\b|tv series|celebrity|actress|awards? show|grammy|oscars?|\bnovel\b|museum|hollywood|box office|red carpet)\b/gi]},
  {key:'ciencia', res:[
    /\b(ciencia|cient[ií]fic[oa]s?|investigaci[oó]n|\bsalud\b|m[eé]dic[oa]s?|medicina|enfermedad|virus|vacuna|clim[aá]tic|calentamiento global|\bnasa\b|astronom[ií]a|cohete espacial|energ[ií]a renovable|especie|f[oó]sil|gen[eé]tic|\badn\b|c[aá]ncer|neurona)\b/gi,
    /\b(scientists?|research(ers)?|\bstudy\b|\bhealth\b|medical|medicine|disease|\bvirus\b|vaccine|climate|\bnasa\b|astronomy|\brocket\b|renewable|\bspecies\b|\bfossil\b|genetic|\bdna\b|\bcancer\b)\b/gi]},
  {key:'tecnologia', res:[
    /\b(tecnolog[ií]a|inteligencia artificial|\bia\b|smartphone|iphone|android|software|hardware|aplicaci[oó]n m[oó]vil|videojuego|\bgamer\b|robot|rob[oó]tica|\bchip\b|semiconductor|startup|cripto(moneda)?|bitcoin|ethereum|blockchain|ciberseguridad|\bhacker\b|algoritmo|\b5g\b|realidad virtual|metaverso)\b/gi,
    /\b(technology|artificial intelligence|\bai\b|smartphone|iphone|android|\bsoftware\b|videogame|\bgaming\b|\brobot\b|robotics|\bchip\b|semiconductor|startup|\bcrypto\b|bitcoin|blockchain|cybersecurity|\bhacker\b|algorithm|\b5g\b|virtual reality|metaverse|openai|nvidia|chatgpt)\b/gi]},
  {key:'economia', res:[
    /\b(econom[ií]a|inflaci[oó]n|\bd[oó]lar\b|\beuro\b|mercado financiero|\bbolsa\b|acciones|\bbanco\b|banca|tasas? de inter[eé]s|\bpib\b|desempleo|\bsalario\b|impuesto|aranceles?|exportaci[oó]n|importaci[oó]n|\bdeuda\b|recesi[oó]n|petr[oó]leo|inversi[oó]n|d[eé]ficit)\b/gi,
    /\b(economy|inflation|\bdollar\b|stock market|\bstocks?\b|\bshares?\b|central bank|interest rates?|\bgdp\b|unemployment|\bwages?\b|\btariffs?\b|\bexports?\b|\bimports?\b|\bdebt\b|recession|oil price|\bdeficit\b|earnings)\b/gi]},
  {key:'politica', res:[
    /\b(gobierno|president[ae]|elecci[oó]n(es)?|electoral|campa[ñn]a electoral|congreso|senado|parlamento|ministr[oa]|partido pol[ií]tico|oposici[oó]n|\bpetro\b|\btrump\b|reforma|constituci[oó]n|referendo|gobernador|diplomacia|\bonu\b|\botan\b)\b/gi,
    /\b(government|president|elections?|campaign|congress|senate|parliament|minister|political party|opposition|\breform\b|constitution|referendum|governor|diplomacy|white house|\bnato\b)\b/gi]},
  {key:'mundo', res:[
    /\b(guerra|conflicto armado|ataque|bombardeo|ej[eé]rcito|militar|frontera|refugiados?|protesta|manifestaci[oó]n|terremoto|hurac[aá]n|inundaci[oó]n|desastre|ucrania|\brusia\b|\bgaza\b|israel|palestina|migra(ci[oó]n|ntes))\b/gi,
    /\b(\bwar\b|armed conflict|\battack\b|bombing|\bmilitary\b|\bborder\b|refugees?|\bprotest\b|earthquake|hurricane|\bflood\b|disaster|ukraine|russia|\bgaza\b|israel|palestine|migran)\b/gi]},
];
const RSSCAT=[
  [/deporte|sport|f[uú]tbol|\bf1\b|\bnba\b/,'deportes'],
  [/cultura|culture|entreten|entertain|espect|farand|gente|m[uú]sica|music|cine|pel[ií]cula|serie|televis|\btv\b|actor|actriz|arte|\barts?\b|moda|celebrid/,'cultura'],
  [/cienc|science|salud|health|medic|clima|climate/,'ciencia'],
  [/tecnolog|technolog|\btech\b|gadget|inteligencia artificial|\bia\b/,'tecnologia'],
  [/econom|business|money|market|financ|dinero|negocios/,'economia'],
  [/pol[ií]tic|politic|elecc|election|gobierno/,'politica'],
  [/mundo|internacional|world|global/,'mundo']
];
/* puntuación ponderada: el TÍTULO pesa más que la descripción; la etiqueta del feed suma pero no manda sola */
function catScore(text,rule){ let s=0; for(const re of rule.res){ const m=text.match(re); if(m) s+=m.length; } return s; }
function catOf(a,o){
  if(a._cat) return a._cat;
  const title=(a.title||'').toLowerCase(), desc=(a.desc||'').toLowerCase();
  const catsStr=(a.cats||[]).join(' | ');
  const rssKeys=new Set(); if(catsStr) for(const [re,k] of RSSCAT){ if(re.test(catsStr)) rssKeys.add(k); }
  let best='mundo', bestScore=0;
  for(const rule of CAT_RULES){
    let s = catScore(title,rule)*3 + catScore(desc,rule);
    if(rssKeys.has(rule.key)) s += 2;
    if(s>bestScore){ bestScore=s; best=rule.key; }
  }
  // umbral: una mención suelta en la descripción (1) va a "mundo"; título (3) o etiqueta (2) sí clasifican
  a._cat = bestScore>=2 ? best : 'mundo';
  return a._cat;
}
function storyBucket(o){ const c=biasClass(o); return c==='estatal'?'estatal':(c==='izq'||c==='ci')?'izq':(c==='cd'||c==='der')?'der':'centro'; }
function parseGdeltDate(s){ const m=String(s||'').match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/); return m?Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+m[6]):0; }


/* ============================================================
   CANAL · el reportero que no redacta
   ============================================================
   Dos reglas gobiernan esto, y las dos son deliberadas:

   1. NADIE ELIGE LA NOTICIA. El orden sale de contar: cuántos medios
      independientes cubren el mismo hecho, de cuántos países y de cuántas
      posiciones del espectro, con más peso a lo reciente. Con los mismos
      titulares el resultado es siempre el mismo, así que cualquiera puede
      reproducirlo y comprobar que no hubo mano.

   2. EL REPORTERO NO ESCRIBE, CITA. Todo lo que se afirma es un titular
      literal de un medio, seguido de quién lo publicó y cómo está clasificado.
      Lo único generado son las frases de enlace ("la cubren N medios"), que no
      añaden ningún hecho. Así no hay nada que inventar: es imposible alucinar
      un dato si no se redacta ninguno.
   ============================================================ */
/* apagado: se guarda el nodo de la pantalla de "Entrar al canal" porque vive
   DENTRO del recuadro del video, y al meter el iframe se hace innerHTML='' —
   que lo destruiría. Guardado aparte, se puede devolver al apagar. */
const CANAL={ on:false, bloques:[], b:0, l:0, pausado:false, utter:null, apagado:null };

/* puntuación de una historia: corroboración × diversidad × frescura */
function puntuarHistoria(c){
  const ids=[...new Set(c.items.map(a=>a.outlet))].filter(id=>byId[id]);
  if(ids.length<2) return null;                       // una sola fuente no es corroboración
  const paises=new Set(ids.map(id=>byId[id].pais).filter(Boolean));
  const lados=new Set(ids.map(id=>storyBucket(byId[id])));
  const reciente=Math.max(...c.items.map(a=>a.ts||0));
  const horas=(Date.now()-reciente)/3600000;
  const frescura= horas<=1?1 : horas<=3?.85 : horas<=6?.7 : horas<=12?.5 : horas<=24?.3 : .12;
  return { items:c.items, ids, paises, lados, reciente, frescura,
           puntos: ids.length * (1+paises.size*0.35) * (1+lados.size*0.5) * frescura };
}
/* Los titulares traen adornos que en pantalla se leen bien pero en voz alta
   suenan absurdos: el lector de voz pronuncia los emojis ("círculo rojo grande")
   y las barras de sección. En PANTALLA el titular se deja literal, palabra por
   palabra; sólo se limpia lo que va al altavoz, porque un emoji no es una
   palabra que el medio haya escrito. */
function paraVoz(t){
  return String(t||'')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu,' ')
    .replace(/\s*\|\s*/g,'. ')
    .replace(/\s{2,}/g,' ')
    .trim();
}
/* Cuánto cuesta ESCUCHAR un titular. Muchos están escritos para el buscador, no
   para un oyente: "Terremoto EN VIVO en Colombia ÚLTIMAS noticias, daños en
   directo, videos y réplicas SGC". Leído en alto suena a spam.
   La regla mide sólo la TIPOGRAFÍA —mayúsculas sueltas, separadores, emojis,
   comas amontonadas, largo—, nunca lo que el titular dice. No hay lista de
   palabras prohibidas: eso sería una persona decidiendo qué se puede contar, que
   es justo lo que este canal no hace. Es mecánica y reproducible: mismo titular,
   misma nota. */
function penalizacionLectura(t){
  const s=String(t||'');
  const palabras=s.split(/\s+/).filter(Boolean);
  if(!palabras.length) return 999;
  // Mayúsculas: hay que distinguir el grito de la sigla. "DANE" o "SGC" son
  // nombres propios y no molestan al oído; "EN VIVO … ÚLTIMAS" sí. La pista es
  // que los gritos vienen en grupo y las siglas vienen solas: una sola palabra
  // corta en mayúsculas se perdona, dos o más ya son un titular a voces.
  const mayus=palabras.filter(p=>p.length>=4 && p===p.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(p));
  const gritos=(mayus.length===1 && mayus[0].length<=5) ? 0 : mayus.length;
  const separadores=(s.match(/[|·»«—–]/g)||[]).length;
  const comas=(s.match(/,/g)||[]).length;
  const emojis=(s.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu)||[]).length;
  const largo=Math.abs(palabras.length-14)/14;      // ~14 palabras se dicen de un tirón
  return gritos*3 + separadores*2 + emojis*2 + Math.max(0,comas-1) + largo*2;
}
/* un titular por cada lado del espectro: que se oigan las dos versiones, no la
   más repetida. Dentro de cada lado gana el que mejor se escucha; los empates
   los rompe el orden alfabético del medio, para que no quede nada al azar. */
function titularesDelBloque(b){
  const porLado={izq:[],centro:[],der:[],estatal:[]};
  b.items.forEach(a=>{ const o=byId[a.outlet]; if(o) porLado[storyBucket(o)].push({a,o}); });
  for(const lado in porLado){
    porLado[lado].sort((x,y)=>
      penalizacionLectura(x.a.title)-penalizacionLectura(y.a.title) || x.o.id.localeCompare(y.o.id));
  }
  const salida=[], vistos=new Set();
  for(const lado of ['izq','der','centro','estatal']){
    const c=porLado[lado].find(x=>!vistos.has(x.o.id));
    if(c){ vistos.add(c.o.id); salida.push(c); }
  }
  return salida.slice(0,4);
}
function guionDelBloque(b,pos){
  const L=[];
  L.push({ tipo:'cabecera', txt:(pos===0?'Abre el noticiero. ':'Siguiente historia. ')+cuantos(b)+' están contando esto.' });
  for(const {a,o} of titularesDelBloque(b)){
    const lado=o.sesgo==='estatal'?'medio estatal':biasWord(o).toLowerCase();
    L.push({ tipo:'titular', outlet:o.id, link:a.link,
             // el titular va literal: ni una palabra reescrita
             txt:'«'+a.title.replace(/\s+/g,' ').trim()+'»',
             qui:o.nombre+', '+o.pais+', '+lado,
             voz:paraVoz(a.title)+'. Titular de '+o.nombre+', '+o.pais+', '+lado+'.' });
  }
  /* antes decía «ningún medio de la derecha está cubriendo esta historia». Prisma no
     sabe eso: sabe qué hay entre los últimos titulares de los medios que leyó */
  const falta=loQueFalta(b);
  if(falta.length) falta.forEach(f=>L.push({ tipo:'ciego', txt:'Falta la '+deLado[f.lado]+'. '+textoFalta(f) }));
  else if(b.lados.has('izq')&&b.lados.has('der')) L.push({ tipo:'ciego', txt:'La cuentan medios de izquierda y de derecha.' });
  return L;
}
function construirCanal(){
  // las mismas historias de la portada, y en el mismo orden: no hay una segunda selección
  const bloques=(PORTADA.historias.length?PORTADA.historias:armarHistorias()).slice(0,12).map(h=>Object.assign({},h));
  bloques.forEach((b,i)=>{ b.lineas=guionDelBloque(b,i); });
  CANAL.bloques=bloques; CANAL.b=0; CANAL.l=0;
  return bloques.length;
}
/* la pantallita: se prefiere la señal de un medio que SÍ cubre esta historia */
function videoDelBloque(b){
  if(!ENVIVO.length) return null;
  const suyo=ENVIVO.find(c=>c.medio&&b.ids.includes(c.medio));
  if(suyo) return { canal:suyo, propio:true };
  return { canal:ENVIVO[(CANAL.b)%ENVIVO.length], propio:false };
}
function pintarCanal(){
  const b=CANAL.bloques[CANAL.b]; if(!b) return;
  const cont=$('#canalLineas'); cont.innerHTML='';
  b.lineas.forEach((li,i)=>{
    const d=el('p','canal-linea '+li.tipo+(i===CANAL.l?' on':''));
    const o=li.outlet&&byId[li.outlet];
    d.innerHTML=(li.link?`<a href="${enlace(li.link)}" target="_blank" rel="noopener">${esc(li.txt)}</a>`:esc(li.txt))+(li.qui?`<span class="qui">${o?`<i class="r ${biasClass(o)}"></i>`:''}${esc(li.qui)}</span>`:'');
    cont.appendChild(d);
  });
  // por qué suena esta y no otra
  const p=$('#canalPorque'); p.hidden=false;
  p.innerHTML=`<h3>Por qué suena esta historia</h3>
    <p>Es la número ${CANAL.b+1} de ${CANAL.bloques.length}: la cuentan <b>${cuantos(b)}</b>, y el titular más reciente es de ${hace(b.reciente)}. Ninguna persona ordenó esta lista.</p>
    ${espectroHtml(b.ids,{paso:1.55,grande:true})}${ejeHtml(cuentaLados(b.ids))}
    <p class="letra">${b.ids.map(id=>esc(byId[id].nombre)).join(', ')}.</p>`;
  // la pantallita
  const v=videoDelBloque(b), caja=$('#canalVideo'), aviso=$('#canalAviso');
  if(v && CANAL.on){
    if(caja._canal!==v.canal.canal){
      caja._canal=v.canal.canal;
      caja.innerHTML=`<iframe src="https://www.youtube-nocookie.com/embed/live_stream?channel=${esc(v.canal.canal)}&autoplay=1&mute=1&rel=0&playsinline=1" title="Señal en vivo de ${esc(v.canal.nombre)}" allow="autoplay;encrypted-media;picture-in-picture" allowfullscreen playsinline></iframe>`;
    }
    aviso.hidden=false;
    const sobreVideo = `<b>Señal en vivo de ${esc(v.canal.nombre)}</b>, sin sonido. `+(v.propio
      ? 'Es uno de los medios que cuenta esta historia, pero <b>la imagen no es de esta noticia</b>: es su emisión de ahora mismo.'
      : '<b>La imagen no es de esta noticia</b>: ningún medio con señal en directo la está contando, así que esto es su emisión de ahora mismo.');
    // si además no se oye la voz, eso va primero: es lo que el lector necesita saber
    aviso.innerHTML = (CANAL.mudas>=4 ? '<p>'+textoSinVoz()+'</p>' : '') + '<p>'+sobreVideo+'</p>';
  }
}
function hablarLinea(){
  const b=CANAL.bloques[CANAL.b]; if(!b) return;
  const li=b.lineas[CANAL.l];
  if(!li){ siguienteBloque(); return; }
  pintarCanal();
  if(!('speechSynthesis' in window)){ setTimeout(()=>{ CANAL.l++; hablarLinea(); },2600); return; }
  const u=new SpeechSynthesisUtterance(li.voz||li.txt);
  u.lang='es-ES'; u.rate=1.02; u.pitch=1;
  const v=vozElegidaCanal(); if(v) u.voice=v;
  /* Si el aparato no está reproduciendo de verdad —teléfono en silencio, permiso
     de sonido denegado, navegador que descarta la locución— 'end' salta al
     instante. Encadenando ahí sin más, el noticiero se dispara: medido, 27.993
     líneas en 40 segundos. Así que se cronometra: lo que acaba en menos de
     200 ms no sonó, y entonces el canal avanza con reloj en vez de a la carrera. */
  const t0=Date.now();
  const seguir=()=>{
    if(!CANAL.on||CANAL.pausado) return;
    const duro=Date.now()-t0;
    if(duro<200){
      CANAL.mudas=(CANAL.mudas||0)+1;
      if(CANAL.mudas===4) avisarSinVoz();     // ya no es casualidad: hay que decirlo
      CANAL.l++; setTimeout(hablarLinea,CANAL.mudas>=4?4000:600);
      return;
    }
    CANAL.mudas=0; CANAL.l++; hablarLinea();
  };
  u.onend=seguir;
  u.onerror=seguir;
  CANAL.utter=u; speechSynthesis.speak(u);
}
/* el canal no puede fingir que está hablando si no se le oye.
   El texto lo pinta pintarCanal, que es quien manda en esta caja: si lo
   escribiera aquí, el siguiente repintado se lo llevaría por delante. */
function avisarSinVoz(){ pintarCanal(); }
function textoSinVoz(){
  return '<b>Tu aparato no está reproduciendo la voz.</b> Puede estar en silencio, sin permiso de sonido o sin voces instaladas. '+
         'El canal sigue pasando las historias con el texto en pantalla; sube el volumen y vuelve a entrar para oírlo.';
}
function siguienteBloque(){
  CANAL.b++; CANAL.l=0;
  if(CANAL.b>=CANAL.bloques.length){          // se acabó la vuelta: se rehace con lo último
    if(!construirCanal()){ pararCanal(); return; }
    CANAL.b=0;
  }
  hablarLinea();
}
function vozElegidaCanal(){
  const sel=$('#canalVoz');
  if(sel&&sel.value){ const v=(_voces||[]).find(x=>x.name===sel.value); if(v) return v; }
  return vozPara('es');
}
function llenarVocesCanal(){
  const sel=$('#canalVoz'); if(!sel) return;
  const lista=(_voces||[]).filter(v=>/^es/i.test(v.lang));
  const previo=sel.value;
  // las neuronales (Natural/Online/Enhanced/Premium, o las que no son locales) primero
  const natural=v=>(/natural|online|neural|enhanced|premium|siri/i.test(v.name)||v.localService===false);
  lista.sort((a,b)=>(natural(b)?1:0)-(natural(a)?1:0)||a.name.localeCompare(b.name));
  sel.innerHTML=lista.length
    ? lista.map(v=>`<option value="${esc(v.name)}">${esc(v.name.replace(/^Microsoft /,''))}${natural(v)&&!/natural/i.test(v.name)?' (natural)':''}</option>`).join('')
    : '<option value="">Sin voces en español</option>';
  if(previo&&lista.some(v=>v.name===previo)) sel.value=previo;
}
/* dos cosas sonando a la vez no se entienden: lo que se enciende de último calla lo demás */
function callarRadio(){ const r=$('#audio'); if(!r.paused){ r.pause(); pintarRadio(false); } callarLectura(); }
function callarLectura(){ if(_speaking){ speechSynthesis.cancel(); _speaking=false; } }      // el resumen con IA, si se estaba leyendo en voz alta
function callarPantallas(){ apagarTele(); if(CANAL.on) pararCanal(); callarLectura(); }
function arrancarCanal(){
  if(!FEED.length){ toast('Los titulares todavía se están cargando'); return; }
  if(!construirCanal()){ toast('Todavía no hay ninguna historia que cuenten dos medios'); return; }
  callarRadio(); CANAL.on=true; CANAL.pausado=false; CANAL.mudas=0;
  CANAL.apagado=CANAL.apagado||$('#canalApagado');   // antes de que el iframe lo borre
  if(CANAL.apagado) CANAL.apagado.style.display='none';
  $('#canalMandos').hidden=false;
  llenarVocesCanal();
  loadEnVivo().then(()=>{ pintarCanal(); hablarLinea(); });
}
function pararCanal(){
  CANAL.on=false; CANAL.pausado=false;
  if('speechSynthesis' in window) speechSynthesis.cancel();
  const caja=$('#canalVideo');
  CANAL.apagado=CANAL.apagado||$('#canalApagado');
  caja._canal=null; caja.innerHTML='';                 // esto se lleva por delante el iframe…
  if(CANAL.apagado){ CANAL.apagado.style.display=''; caja.appendChild(CANAL.apagado); }  // …y aquí vuelve la portada del canal
  const p=$('#btnCanalPausa'); if(p) p.textContent='Pausar';
  $('#canalMandos').hidden=true; $('#canalAviso').hidden=true; $('#canalPorque').hidden=true;
  pintarPrevia();
}
function relojCanal(){ const e=$('#canalReloj'); if(e) e.textContent=new Date().toLocaleTimeString('es-CO',{hour:'numeric',minute:'2-digit'}); }
/* Con el canal apagado, la pantalla enseña la historia con la que abriría y el guion
   las que vendrían después: se sabe qué se va a oír antes de darle volumen. */
function pintarPrevia(){
  const c=$('#canalLineas'), abre=$('#canalAbre'); if(!c||CANAL.on) return;
  const H=PORTADA.historias.slice(0,6), h=H[0];
  if(abre) abre.innerHTML= h
    ? `<h3 class="canal-t${tituloDe(h.rep).length>100?' largo':''}" lang="${idiomaMostrado(h.rep)}">${esc(tituloDe(h.rep))}</h3>${espectroHtml(h.ids,{paso:1.6})}<p>Con esta abriría ahora mismo: la cuentan ${cuantos(h)}.</p>`
    : '<p>Aquí sale la historia que más medios están contando, en cuanto lleguen los titulares.</p>';
  c.innerHTML= H.length>1
    ? `<p class="canal-espera">Después seguiría con estas:</p><ol class="canal-previa" start="2">${H.slice(1).map(x=>`<li><b lang="${idiomaMostrado(x.rep)}">${esc(tituloDe(x.rep))}</b><span>${cuantos(x)}</span></li>`).join('')}</ol>`
    : '<p class="canal-espera">Aquí aparece lo que se va leyendo, con el medio que lo publicó.</p>';
}

/* ============================================================
   EN VIVO · el muro de pantallas
   ============================================================
   La lista vive en envivo.json y NO se escribió a mano: sale de medir, canal
   por canal, cuánto lleva su emisión encendida (herramientas/comprobar-*.js).
   Una señal continua lleva días o años sin cortarse; una transmisión suelta
   —un juicio, una rueda de prensa— unas horas. Solo entran las continuas.
   Se abre con el canal, no con un video: YouTube resuelve en ese momento qué
   está emitiendo, así que la lista no caduca aunque cambien de emisión.
   La IMAGEN sí depende de la emisión de hoy (el `vid`): si el canal la reinicia,
   la imagen desaparece, queda su nombre en el recuadro y el canal abre igual. Y no
   es lo que está saliendo al aire: es la carátula que cada canal le pone a su
   emisión, y por eso la pantalla lo dice.
   Hasta el 25-dic-2026 cada canal decía cuántos días llevaba al aire, y ese
   número se había medido una sola vez, en agosto: cada día era más falso. */
let ENVIVO=[];
async function loadEnVivo(){
  if(ENVIVO.length) return ENVIVO;
  try{ const r=await fetch('envivo.json',{cache:'no-cache'}); if(r&&r.ok){ const d=await r.json(); if(Array.isArray(d)) ENVIVO=d; } }catch(e){}
  return ENVIVO;
}
const deDonde=(c,o)=>(o?`<i class="r ${biasClass(o)}"></i>${biasWord(o)}`:'<i class="r nadie"></i>Sin clasificar')+(c.pais?', '+esc(c.pais):'');
function liveCard(c){
  const d=el('button','live'); d.type='button'; d.dataset.canal=c.canal;
  d.innerHTML=`<span class="lv-f" data-n="${esc(c.nombre)}">${c.vid?`<img src="https://i.ytimg.com/vi/${esc(c.vid)}/hqdefault_live.jpg" alt="" loading="lazy" decoding="async">`:''}</span>
    <span class="lv-nm">${esc(c.nombre)}</span><span class="lv-meta">${deDonde(c,byId[c.medio])}</span>`;
  /* cuando la señal ya no existe, YouTube contesta «no existe» y manda igual un cuadro
     gris de 120 px, que el navegador da por bueno: se mira el tamaño */
  const im=d.querySelector('img'), sin=si=>d.classList.toggle('sin-foto',si);
  if(im){ im.addEventListener('error',()=>sin(true)); im.addEventListener('load',()=>sin(im.naturalWidth<=120)); } else sin(true);
  d.addEventListener('click',()=>openLive(c.canal));
  return d;
}
let teleIdioma='', canalAbierto=null;
function idiomasTele(){
  const otros=[...new Set(ENVIVO.map(c=>c.lang).filter(l=>l&&l!=='es'&&l!=='en'))];
  let nombre=l=>l; try{ const n=new Intl.DisplayNames(['es'],{type:'language'}); nombre=l=>n.of(l); }catch(e){}
  const May=t=>t[0].toUpperCase()+t.slice(1);
  return [['','Todos'],['es','Español'],['en','Inglés']].concat(otros.length?[['otros', otros.length<3?May(otros.map(nombre).join(' y ')):'Otros idiomas']]:[]);
}
async function buildEnVivo(){
  const list=$('#livelist'); if(!list) return;
  if(!ENVIVO.length) esperar(list,8,'v');
  await loadEnVivo();
  list.innerHTML='';
  if(!ENVIVO.length){ list.innerHTML=vacio('No se pudo cargar la lista de canales. Revisa tu conexión y vuelve a abrir esta pestaña.'); loaded.envivo=false; return; }
  $('#teleIdiomas').innerHTML=idiomasTele().map(([k,t])=>`<button type="button" class="segbtn${k===teleIdioma?' on':''}" data-l="${k}" aria-pressed="${k===teleIdioma}">${t}</button>`).join('');
  ENVIVO.filter(c=> !teleIdioma || (teleIdioma==='otros' ? (c.lang!=='es'&&c.lang!=='en') : c.lang===teleIdioma)).forEach(c=>list.appendChild(liveCard(c)));
  marcarCanal();
}
function marcarCanal(){ $$('#livelist .live').forEach(b=>{ const si=b.dataset.canal===canalAbierto; b.classList.toggle('on',si); b.setAttribute('aria-pressed',si); }); }
/* se ve al lado del muro, para cambiar de canal como en un televisor */
function openLive(canal){
  const c=ENVIVO.find(x=>x.canal===canal); if(!c) return;
  const estaba=!!canalAbierto, o=byId[c.medio];
  callarRadio(); canalAbierto=canal; marcarCanal();
  $('#telePantalla').innerHTML=`<iframe class="vframe" src="https://www.youtube-nocookie.com/embed/live_stream?channel=${esc(canal)}&autoplay=1&rel=0&playsinline=1" title="${esc(c.nombre)} en vivo" allow="autoplay;encrypted-media;picture-in-picture;fullscreen" allowfullscreen playsinline></iframe>
    <div class="tele-pie"><p><b>${esc(c.nombre)}</b><span class="lv-meta">${deDonde(c,o)}</span></p>
    <p><a href="https://www.youtube.com/channel/${esc(canal)}/live" target="_blank" rel="noopener">Verlo en YouTube</a><button type="button" class="enlace" onclick="apagarTele()">Apagar</button></p></div>`;
  // debajo, quién paga ese canal y qué titula el mismo medio en el idioma del canal; primero lo que otros también cuentan
  const comun=x=>PORTADA.deEnlace&&PORTADA.deEnlace.has(x.link)?1:0;
  const suyos=o?FEED.filter(x=>x.outlet===o.id&&idiomaDe(x)===c.lang).sort((x,y)=>comun(y)-comun(x)||(y.ts||0)-(x.ts||0)).slice(0,3):[];
  $('#teleMas').innerHTML=(o&&o.dueno?`<p class="de-quien">Dueño: ${esc(o.dueno)}</p>`:'')+(suyos.length?`<h3>Qué está titulando ${esc(o.nombre)}</h3>`+suyos.map(x=>`<article class="renglon"><h4><a href="${enlace(x.link)}" target="_blank" rel="noopener">${esc(tituloDe(x))}</a></h4><p>${hora(x.ts)}</p></article>`).join(''):'');
  $('#teleIzq').hidden=false; $('#tele').classList.add('on');
  if(!estaba) window.scrollTo({top:0,behavior:'smooth'});       // al encender, la pantalla aparece arriba; al cambiar de canal nada se mueve
}
function apagarTele(){ if(!canalAbierto) return; canalAbierto=null; $('#telePantalla').innerHTML=''; $('#teleIzq').hidden=true; $('#tele').classList.remove('on'); marcarCanal(); }

/* ============================================================
   VIDEO / SHORTS (YouTube RSS por canal)
   ============================================================ */
const ytCache={};
async function loadYT(outlet){
  if(!outlet.yt) return [];
  if(ytCache[outlet.yt]&&Date.now()-ytCache[outlet.yt].t<15*60*1000) return ytCache[outlet.yt].v;
  // primero el robot: ya trae lo último de cada canal, sin pasar por ningún puente.
  // Solo si a este canal no lo trajo (o el robot está parado) se pide como antes.
  if(robotFresco() && ROBOT.videos && ROBOT.videos[outlet.id] && ROBOT.videos[outlet.id].length){
    const v=ROBOT.videos[outlet.id]; ytCache[outlet.yt]={t:Date.now(),v}; return v;
  }
  const url='https://www.youtube.com/feeds/videos.xml?channel_id='+outlet.yt;
  let vids=[];
  try{
    const xml=await fetchText(url); const doc=new DOMParser().parseFromString(xml,'text/xml');
    const entries=[...doc.getElementsByTagName('entry')];
    vids=entries.map(n=>{
      const vid=tagText(n,'yt:videoId'); const title=tagText(n,'title');
      const th=n.getElementsByTagName('media:thumbnail')[0]; const img=th?th.getAttribute('url'):('https://i.ytimg.com/vi/'+vid+'/hqdefault.jpg');
      const pub=Date.parse(tagText(n,'published'))||0;
      return {vid,title,img,pub,outlet:outlet.id};
    }).filter(v=>v.vid);
  }catch(e){}
  ytCache[outlet.yt]={t:Date.now(),v:vids};
  return vids;
}
/* Por qué no hay videos, dicho con la verdad.
   Antes esto decía "revisa tu conexión o cambia el puente en Ajustes", y eso le
   echaba la culpa al lector de algo que no era suyo: el 14-nov-2026 YouTube
   contestaba 404 a todos los feeds de canal, medido desde dos redes distintas
   (esta máquina y el robot en GitHub). Si el robot acaba de pasar y volvió sin
   videos, el problema es la fuente y se dice. Si no hay robot ni red, entonces sí
   puede ser la conexión. */
function sinVideosHtml(que){
  if(!robotFresco()) return vacio('No pudimos traer los '+que+' ahora. Revisa tu conexión y vuelve a abrir esta pestaña.');
  if(robotTraeVideos()) return vacio('La última lista que armó Prisma no trae '+que+' de los medios que tienes encendidos. Se rehace varias veces al día: vuelve más tarde.');
  return vacio('<b>YouTube no está entregando la lista de videos de sus canales.</b> No es tu conexión: el servicio del que salían dejó de responder. Prisma vuelve a preguntar varias veces al día y, cuando regrese, aparecerán aquí solos.')
    +'<div class="empty"><button type="button" class="btn btn-negro btn-sm" onclick="switchTab(\'envivo\')">Ver los canales en vivo</button></div>';
}
/* Cuatro de cada diez videos que trae el robot están en inglés (medido el 25-dic-2026).
   Un titular se traduce; un video, no: por eso salen los del idioma del lector y los
   demás quedan a un toque. La misma preferencia vale para Video y para Shorts. */
function porIdioma(lista,sel){
  const mios=lista.filter(v=>!otroIdioma(v)), todos=ST.videos===''||!mios.length;
  sel.innerHTML=`<option value="mio">En ${IDIOMAS[ST.lang]||'español'}</option><option value="">En todos los idiomas</option>`;
  sel.value=todos?'':'mio'; sel.closest('.fgroup').hidden=!mios.length||mios.length===lista.length;
  return todos?lista:mios;
}
async function buildVideos(single){
  const grid=$('#videos'); if(!grid.children.length||single) esperar(grid,6,'v');
  await cargarRobot();
  const suyos=robotTraeVideos()?ROBOT.videos:null, conVideo=o=>suyos?!!(suyos[o.id]&&suyos[o.id].length):!!o.yt;
  // en el selector solo van los canales que tienen algo que mostrar
  const fv=$('#fVideo'), antes=fv.value;
  fv.innerHTML='<option value="">Todos</option>'+CATALOGO.filter(o=>conVideo(o)&&!ST.off.includes(o.id)).sort((a,b)=>a.nombre.localeCompare(b.nombre)).map(o=>`<option value="${o.id}">${esc(o.nombre)}</option>`).join('');
  fv.value=single||antes; if(fv.selectedIndex<0) fv.value='';
  let all=[];
  if(suyos){          // ya los trajo el robot: salen de una vez
    CATALOGO.forEach(o=>{ if(conVideo(o)&&(single?o.id===single:!ST.off.includes(o.id))) all=all.concat(suyos[o.id]); });
  } else {
    await probeProxy();
    const outs=(single?[byId[single]]:CATALOGO.filter(o=>o.yt&&!ST.off.includes(o.id))).filter(Boolean);
    (await mapLimit(outs,5,loadYT)).forEach(l=>{ if(l) all=all.concat(l); });
  }
  all.sort((a,b)=>b.pub-a.pub);
  if(single) $('#fVideoLang').closest('.fgroup').hidden=true;      // ese canal ya se escogió: sale entero
  else all=porIdioma(all,$('#fVideoLang'));
  grid.innerHTML='';
  if(!all.length){ grid.innerHTML= single&&suyos ? vacio('Ese canal no tiene videos recientes.') : sinVideosHtml('videos'); return; }
  all.slice(0,48).forEach(v=>grid.appendChild(vcard(v)));
}
/* Los títulos de YouTube vienen vestidos para el buscador: etiquetas al final («#humor
   #parati»), dibujitos y la firma del canal. Se les quita eso y nada más: las palabras
   quedan como las escribió el medio. Ojo con «Nuevos quemados en #Antioquia»: ahí la
   etiqueta es parte de la frase, y se le quita solo el numeral. */
const ETIQUETA_SUELTA=/(\s*#(shorts?|news|noticias|viral|fyp|parati|sigueme|humor|\w*news))+$/i;
const DEJA_COLGANDO=/(^|\s)(de|del|en|el|la|los|las|un|una|a|al|con|por|para|sobre|y|o|of|in|the|and|to|for|at|on|with|from)$/i;
const FIRMA=/\s*[|•·ー]\s*(dw news|dw espa[ñn]ol|citytv|france 24( \w+)?|nhk world.*|rtve( noticias)?|euronews( \w+)?|watch)$/i;
function tituloVideo(v,o){
  let t=HISTORIAS.sinDibujitos(v.title).replace(ETIQUETA_SUELTA,'');
  t=t.replace(/(\s*#\p{L}[\p{L}\p{N}_]*)+$/u,(m,_,i)=>DEJA_COLGANDO.test(t.slice(0,i))?m:'').replace(/#(?=\p{L})/gu,'').replace(/\s*[|•·]$/,'').trim().replace(FIRMA,'');
  return HISTORIAS.titularLimpio(t,o)||t||v.title;
}
function vcard(v){
  const o=byId[v.outlet]; const c=el('button','vcard'); c.type='button';
  c.innerHTML=`<span class="vth"><img src="${enlace(v.img)}" alt="" loading="lazy" decoding="async"><span class="play">${ico('video')}</span></span>
    <span class="vb"><span class="vt">${esc(tituloVideo(v,o))}</span><span class="vs"><i class="r ${biasClass(o)}"></i>${esc(o.nombre)}${v.pub?', '+hace(v.pub):''}</span></span>`;
  c.addEventListener('click',()=>openVideo(v.vid,false,tituloVideo(v,o)));
  return c;
}
/* Los Shorts de verdad, de la lista que YouTube guarda aparte. Hasta el 25-dic-2026
   aquí salían los videos normales recortados a lo alto. */
async function buildShorts(){
  const rail=$('#shorts'); esperar(rail,8,'alto');
  await cargarRobot();
  const all=porIdioma(((ROBOT&&ROBOT.shorts)||[]).filter(v=>!ST.off.includes(v.outlet)),$('#fShortLang'));
  rail.innerHTML='';
  if(!all.length){ rail.innerHTML=sinVideosHtml('Shorts'); loaded.shorts=false; return; }
  all.slice(0,60).forEach(v=>{
    const o=byId[v.outlet], s=el('button','short'); s.type='button';
    s.innerHTML=`<span class="sf"><img src="https://i.ytimg.com/vi/${esc(v.vid)}/oardefault.jpg" alt="" loading="lazy" decoding="async"></span><span class="st">${esc(tituloVideo(v,o))}</span><span class="vs"><i class="r ${biasClass(o)}"></i>${esc(o.nombre)}${v.pub?', '+hace(v.pub):''}</span>`;
    /* si YouTube no tiene la foto vertical contesta «no existe» y manda de todas formas
       un cuadro gris de 120 px: el navegador la da por buena, así que se mira el tamaño */
    const im=s.querySelector('img'), otra='https://i.ytimg.com/vi/'+v.vid+'/hqdefault.jpg', cambia=()=>{ if(im.src!==otra) im.src=otra; };
    im.addEventListener('error',cambia); im.addEventListener('load',()=>{ if(im.naturalWidth<=120) cambia(); });
    s.addEventListener('click',()=>openVideo(v.vid,true,tituloVideo(v,o)));
    rail.appendChild(s);
  });
}
function openVideo(id,vertical,titulo){
  callarRadio();
  abrirVentana(`<iframe class="vframe" src="https://www.youtube-nocookie.com/embed/${esc(id)}?autoplay=1&rel=0&playsinline=1" title="${esc(titulo||'Video')}" allow="autoplay;encrypted-media;picture-in-picture;fullscreen" allowfullscreen playsinline></iframe>
    <p class="vpie"><a href="https://www.youtube.com/watch?v=${esc(id)}" target="_blank" rel="noopener">Verlo en YouTube</a></p>`,vertical?'vert':'');
}
/* Abrir una ventana deja un paso en el historial: en el teléfono, «atrás» cierra el
   video en vez de sacar de la app. */
function abrirVentana(html,clase){
  const m=$('#modal'); $('#modalBox').className='box'+(clase?' '+clase:''); $('#modalInner').innerHTML=html;
  if(!m.classList.contains('on')){ m._foco=document.activeElement; m.classList.add('on'); history.pushState(Object.assign({},history.state,{ventana:true}),''); }
  $('#modalX').focus({preventScroll:true});
}
function closeModal(desdeAtras){
  const m=$('#modal'); if(!m.classList.contains('on')) return;
  m.classList.remove('on'); $('#modalInner').innerHTML='';
  if(desdeAtras!==true&&history.state&&history.state.ventana) history.back();
  if(m._foco&&m._foco.focus) m._foco.focus({preventScroll:true});
}
function abrirMedio(id){ const o=byId[id]; if(!o) return; abrirVentana('<div class="ficha"></div>','papel'); const c=channelCard(o,true); const d=c.querySelector('details'); if(d) d.open=true; $('#modalInner .ficha').appendChild(c); }

/* ============================================================
   RADIO (radio-browser)
   ============================================================ */
const RB=['de1','de2','fi1'].map(s=>'https://'+s+'.api.radio-browser.info/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=100&');
let curStation=null, radioVez=0;
/* el directorio lo llena la gente, y le escribe al nombre la frecuencia, las siglas,
   la dueña y la ciudad: «Caracol Radio (Bogotá) - 100.9 FM / 810 AM - HJGL / HJCY -
   PRISA Radio». Aquí queda el nombre con el que la gente la conoce */
function nombreEmisora(s){
  const partes=String(s.name||'').replace(/^[\s#_*.-]+/,'').split(/\s+[-–|]\s+|\s*\|\s*/).map(p=>p.trim()).filter(Boolean);
  let n=partes.find(p=>!/^[A-Z]{2,4}[A-Z0-9]{0,4}$/.test(p)||/^[A-Z]{3}$/.test(p)&&partes.length===1)||partes[0]||'Emisora';
  n=n.replace(/\([^)]*(\d|[kM]hz|mp3|aac|hls|kbps)[^)]*\)?/ig,'').replace(/\b(mp3|aac\+?|hls|hd|\d+\s?k(bps)?)\b/ig,'').replace(/\s+(en vivo|online|en directo|live)$/i,'').replace(/\s{2,}/g,' ').replace(/[\s,:;-]+$/,'').trim();
  if(n.length>9&&n===n.toUpperCase()&&/[A-Z]{4}/.test(n)) n=n.toLowerCase().replace(/(^|[\s(])(\p{L})/gu,(m,a,b)=>a+b.toUpperCase()).replace(/\s(De|Del|La|Las|Los|El|Y|En)(?=\s)/g,m=>m.toLowerCase());
  return n?n[0].toUpperCase()+n.slice(1):'Emisora';
}
const TEMAS_RADIO=[[/deport|sport|soccer|f[uú]tbol/,'deportes'],[/econom|business|negocio/,'economía'],[/cultur/,'cultura'],[/politic|pol[ií]tica/,'política'],[/local|regional/,'lo local']];
const MUSICA=/\b(hits?|pop|rock|dance|reggaeton|cumbia|vallenat\w*|salsa|merengue|rom[aá]ntic\w*|baladas?|rancheras?|tropical|crossover|adult contemporary|classic|19[5-9]0s|2000s|charts|jazz|electr[oó]nica|cristian\w*|christian|cat[oó]lica|juvenil)\b/;
let nombrePais=c=>c; try{ const d=new Intl.DisplayNames(['es'],{type:'region'}); nombrePais=c=>{ try{ return d.of(c); }catch(e){ return ''; } }; }catch(e){}
const paisEmisora=s=>/^[A-Z]{2}$/.test(s.countrycode||'')?nombrePais(s.countrycode):(s.country||'');
async function pedirEmisoras(consulta){
  for(const base of RB){ try{ const r=await fetch(base+consulta,{headers:{'Accept':'application/json'}}); if(r.ok) return await r.json(); }catch(e){} }
  return null;                                          // null no es «no hay»: es que no contestó nadie
}
async function buildRadio(){
  const yo=++radioVez, list=$('#radiolist'); esperar(list,8);
  const donde=$('#fRadioPais').value, q=($('#qRadio').value||'').trim();
  const lugar= donde==='es'?'language=spanish&':donde?'countrycode='+donde+'&':'';
  /* la misma emisora está como «news» o como «noticias» según quién la inscribió */
  const pedidos= q ? ['name='+enc(q)] : donde ? [lugar+'tag=noticias',lugar+'tag=news'] : ['tag=news'];
  const res=await Promise.all(pedidos.map(pedirEmisoras));
  if(yo!==radioVez) return;
  const vistas=new Set(), arr=res.flatMap(r=>r||[]).filter(s=>{
    // que suene en cualquier teléfono: con candado y en un formato que el iPhone entienda. El que no lo dice se deja probar
    const u=s.url_resolved||s.url||'', c=(s.codec||'').trim();
    if(!u.startsWith('https')||(c&&!/^unknown$/i.test(c)&&!/(mp3|aac|ogg|opus|vorbis)/i.test(c))) return false;
    // esta pestaña es de noticias: la que se inscribió con dos géneros de música o más es otra cosa
    if(!q&&(s.tags||'').toLowerCase().split(',').filter(t=>MUSICA.test(t)).length>1) return false;
    const k=sinTildes(nombreEmisora(s)).replace(/[^\p{L}\p{N}]/gu,'')+(s.countrycode||''); if(vistas.has(k)) return false; vistas.add(k); return true;
  }).sort((a,b)=>(b.clickcount||0)-(a.clickcount||0));
  list.innerHTML='';
  if(!arr.length){
    list.innerHTML= res.every(r=>!r) ? vacio('El directorio de emisoras no contestó. Revisa tu conexión.')+'<div class="empty"><button type="button" class="btn btn-ghost btn-sm" onclick="buildRadio()">Volver a intentar</button></div>'
      : vacio('No encontramos emisoras así. Prueba con otro país o busca por nombre.');
    return;
  }
  arr.slice(0,60).forEach(s=>list.appendChild(rcard(s)));
}
function rcard(s){
  const c=el('button','rstat'); c.type='button'; c.dataset.url=s.url_resolved||s.url;
  const t=(s.tags||'').toLowerCase(), temas=TEMAS_RADIO.filter(([re])=>re.test(t)).map(x=>x[1]).slice(0,2);
  c.innerHTML=`<span class="ricon">${ico('radio')}${/^https:/.test(s.favicon||'')?`<img${/blanc|white/i.test(s.favicon)?' class="claro"':''} src="${esc(s.favicon)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:''}</span>
    <span class="rtxt"><span class="rnm">${esc(nombreEmisora(s))}</span><span class="rmeta">${esc([paisEmisora(s),temas.length?'también '+temas.join(' y '):''].filter(Boolean).join(', '))}</span></span>`;
  const img=c.querySelector('img'); if(img){ img.addEventListener('error',()=>img.remove()); img.addEventListener('load',()=>{ if(img.naturalWidth<24) img.remove(); else img.classList.add('ya'); }); }
  if(curStation&&(curStation.url_resolved||curStation.url)===c.dataset.url) c.classList.add('playing');
  c.addEventListener('click',()=>playRadio(s,c));
  return c;
}
function pintarRadio(suena){ const b=$('#rbToggle'); b.innerHTML=ico(suena?'pausa':'video'); b.setAttribute('aria-label',suena?'Pausar la radio':'Seguir oyendo la radio'); $('#rbState').textContent=suena?'Radio en directo':'En pausa'; }
function playRadio(s,card){
  const audio=$('#audio'); const url=s.url_resolved||s.url;
  $$('.rstat.playing').forEach(x=>x.classList.remove('playing')); if(card)card.classList.add('playing');
  curStation=s; callarPantallas();
  $('#rbName').textContent=nombreEmisora(s); pintarRadio(true);
  $('#radiobar').classList.add('on'); document.body.classList.add('con-radio');
  audio.src=url; audio.play().catch(e=>{ if(e&&e.name==='AbortError') return; pintarRadio(false); $('#rbState').textContent='No suena'; toast('Esta emisora no está sonando ahora. Prueba otra.'); });
  if('mediaSession' in navigator){
    navigator.mediaSession.metadata=new MediaMetadata({title:nombreEmisora(s),artist:paisEmisora(s)||'Radio en vivo',album:'Prisma',artwork:s.favicon?[{src:s.favicon,sizes:'128x128'}]:[]});
    navigator.mediaSession.setActionHandler('pause',()=>{audio.pause();pintarRadio(false);});
    navigator.mediaSession.setActionHandler('play',()=>{audio.play();pintarRadio(true);});
  }
}
$('#rbToggle')&&$('#rbToggle').addEventListener('click',()=>{ const a=$('#audio'); if(a.paused){ callarPantallas(); a.play().catch(()=>{}); pintarRadio(true); } else { a.pause(); pintarRadio(false); } });
$('#rbStop')&&$('#rbStop').addEventListener('click',()=>{ const a=$('#audio'); a.pause(); a.removeAttribute('src'); curStation=null; $('#radiobar').classList.remove('on'); document.body.classList.remove('con-radio'); $$('.rstat.playing').forEach(x=>x.classList.remove('playing')); });

/* ============================================================
   CANALES (directorio con historia + medidor de sesgo)
   ============================================================ */
/* la misma raya de la portada, sola: donde queda este medio */
function biasMeterHtml(o,conEje){
  const CRED={alta:'alta',media:'media',baja:'baja',mixta:'mixta'}, quien=clasificadoPor(o), estatal=o.sesgo==='estatal';
  const donde= estatal
    ? '<b>Medio estatal</b>: en distinto grado refleja la posición del gobierno que lo paga.'
    : `<b>${biasWord(o)}</b>${quien.length&&o.conf==='baja'?', sin consenso claro entre quienes lo clasifican':''}.`;
  return `<div class="bmeter">${espectroHtml([o.id])}${conEje?'<div class="eje"><span>Izquierda</span><span>Centro</span><span>Derecha</span><span class="eje-e">Estatal</span></div>':''}</div>
    <p class="bsrc">${donde} Credibilidad <b>${CRED[o.cred||'mixta']||'mixta'}</b>. <span>${quien.length?'Según '+quien.join(' y ')+'.':estatal?'':'Lo estima Prisma: ningún clasificador internacional lo evalúa.'}</span></p>`;
}
/* Quién puso a cada medio en su lado. A casi la mitad no los evalúa nadie de afuera
   (ningún clasificador internacional mira la prensa regional colombiana) y ahí el lado
   es una estimación nuestra. Hasta el 25-dic-2026 esta pantalla decía que los 221
   venían de clasificadores independientes, y no era cierto. */
function clasificadoPor(o){
  const f=sinTildes(o.fuente); if(!f||/^(sin|no) /.test(f)) return [];
  // «MBFC (Right-Center…); sin clasificación formal de AllSides»: uno sí y el otro no
  const dicen=f.split(/[;.] /).filter(x=>!/estimacion|\bsin (clasific|calific|ficha|fuente|pagina)|\bno (lo|la) clasific/.test(x)).join(' ');
  return [[/allsides/,'AllSides'],[/mbfc|media bias/,'Media Bias/Fact Check'],[/ad fontes/,'Ad Fontes Media']].filter(([re])=>re.test(dicen)).map(x=>x[1]);
}
/* 151 fichas traen por historia una frase de molde («X es un medio de Colombia, fundado
   en 1990. Pertenece a Y»), que repite lo que ya está dicho arriba y abajo de ella */
const historiaPropia=o=>/^.{2,80}? es un medio de /.test(o.hist||'')?'':(o.hist||'');
// once fichas traen de fuente una dirección pelada: ahí se puede ir a comprobarlo
const fuenteDueno=f=>/^https?:\/\/\S+$/.test(f)?`<a href="${enlace(f)}" target="_blank" rel="noopener">${esc(new URL(f).hostname.replace(/^www\./,''))}</a>`:esc(f.replace(/\.+$/,''));
/* "seguir el dinero": propietario, país del dueño, grupo, financiación y conflictos de interés */
function ownershipHtml(o){
  if(!o.grupo && !o.financ && !o.interes && !o.duenoPais) return '';
  const noInt = !o.interes || /sin (un )?conflicto|no se le documenta|no hay conflicto|sin conflicto de inter|sin interés notable|sin interes notable/i.test(o.interes||'');
  const dueno=o.propietario||o.dueno||'', filas=[];
  const f=(t,d,c)=>filas.push(`<div class="own-row${c?' '+c:''}"><dt>${t}</dt><dd>${d}</dd></div>`);
  if(dueno) f('Dueño',esc(dueno));
  if(o.duenoPais) f('País del dueño',esc(o.duenoPais)+(o.duenoExtranjero?', capital extranjero':'')+(o.duenoPaisNota&&(o.duenoExtranjero||/mixto|varios|bolsa/i.test(o.duenoPaisNota))?'. '+esc(o.duenoPaisNota):''));
  if(o.grupo) f('Grupo económico',esc(o.grupo));
  if(o.financ) f('Vive de',esc(o.financ));
  if(o.interes) f('Posibles intereses',esc(o.interes),noInt?'':'ojo');
  return `<details class="own"><summary>Quién está detrás</summary><dl class="own-body">${filas.join('')}</dl>${o.fuenteProp?`<p class="own-src">Fuente: ${fuenteDueno(o.fuenteProp)}.</p>`:''}</details>`;
}
/* El catálogo trae el año de muchas formas: «1983», «1960-06-15», «c. 2006», «sin dato» o
   un párrafo entero. En la ficha se leía «Colombia, desde sin dato». */
const anoDe=o=>+(/\b\d{4}\b/.exec(o.fundado||'')||[0])[0];
const desdeCuando=o=>anoDe(o)?(/^c\./.test(o.fundado)?', desde cerca de ':', desde ')+anoDe(o):'';
function channelCard(o,conEje){
  const c=el('article','chan'), hist=historiaPropia(o);
  c.innerHTML=`<header class="chan-h"><h3 class="nm">${esc(o.nombre)}</h3><p class="meta">${esc(o.pais)}${desdeCuando(o)}</p>${o.dueno?`<p class="de-quien">Dueño: ${esc(o.dueno)}</p>`:''}</header>
    ${biasMeterHtml(o,conEje)}
    ${hist?`<p class="hist">${esc(hist)}</p>`:''}
    ${ownershipHtml(o)}
    <p class="chan-links"><button type="button" class="enlace verport">Ver sus titulares</button><a href="${enlace(o.sitio)}" target="_blank" rel="noopener">Su sitio</a>${o.yt?`<a href="https://www.youtube.com/channel/${esc(o.yt)}" target="_blank" rel="noopener">Su canal de YouTube</a>`:''}</p>`;
  c.querySelector('.verport').addEventListener('click',()=>verSolo(o.id));
  return c;
}
/* Los 221 en una sola tira, de izquierda a derecha. Es lo primero que hay que saber
   de una lista de medios: para dónde carga. Si carga, se dice. */
function pintarBalanza(){
  const caja=$('#balanza'); if(!caja||caja._hecha) return; caja._hecha=true;
  const n=cuentaLados(CATALOGO.map(o=>o.id));
  const ord=CATALOGO.slice().sort((a,b)=>(a.sesgo==='estatal')-(b.sesgo==='estatal')||(a.sesgo_num||0)-(b.sesgo_num||0)||a.nombre.localeCompare(b.nombre));
  caja.innerHTML=ord.map(o=>`<i class="${biasClass(o)}" data-medio="${o.id}" title="${esc(o.nombre)}, ${esc(o.pais)}"></i>`).join('');
  const mas=Math.max(n.izq,n.der), menos=Math.min(n.izq,n.der);
  const carga= mas>menos*1.1 ? ` La lista carga hacia la ${n.izq>n.der?'izquierda':'derecha'}: tenlo en cuenta cuando una historia tenga más rayas de ese lado.` : '';
  const deAfuera=CATALOGO.filter(o=>clasificadoPor(o).length).length;
  $('#saberTxt').textContent=`A ${deAfuera} de los ${CATALOGO.length} medios los evalúan clasificadores independientes: AllSides, Media Bias/Fact Check o Ad Fontes Media. A los otros ${CATALOGO.length-deAfuera}, casi todos de Colombia y América Latina, no los mira ninguno: su lado y su credibilidad los estimó Prisma por su dueño, su historia y su línea editorial. La ficha de cada uno dice cuál es el caso.`;
  $('#balanzaTxt').textContent=`Son ${CATALOGO.length}: ${n.izq} de izquierda, ${n.centro} de centro, ${n.der} de derecha y ${n.estatal} estatales.${carga}`;
}
function buildChannels(){
  pintarBalanza();
  const grid=$('#channels'); grid.innerHTML='';
  const q=sinTildes(($('#qChan').value||'').trim()), fb=$('#fChanBias').value, sort=$('#fChanSort').value;
  let list=CATALOGO.filter(o=> (fb==='all'||biasClass(o)===fb) && (!q||sinTildes(o.nombre+' '+o.pais+' '+(o.duenoPais||'')+' '+(o.dueno||'')+' '+(o.propietario||'')+' '+(o.grupo||'')).includes(q)));
  if(sort==='bias') list.sort((a,b)=>(a.sesgo==='estatal')-(b.sesgo==='estatal')||a.sesgo_num-b.sesgo_num||a.nombre.localeCompare(b.nombre));
  else if(sort==='name') list.sort((a,b)=>a.nombre.localeCompare(b.nombre));
  else if(sort==='country') list.sort((a,b)=>a.pais.localeCompare(b.pais)||a.sesgo_num-b.sesgo_num);
  else if(sort==='duenopais') list.sort((a,b)=>(a.duenoPais||'zzz').localeCompare(b.duenoPais||'zzz')||a.nombre.localeCompare(b.nombre));
  else if(sort==='year') list.sort((a,b)=>(anoDe(a)||9999)-(anoDe(b)||9999));
  if(!list.length){ grid.innerHTML=vacio('Ningún medio coincide con esa búsqueda.'); return; }
  /* 221 fichas de una vez traban un teléfono: van por tandas, al ir bajando */
  let i=0; const tanda=()=>{ list.slice(i,i+=24).forEach(o=>grid.appendChild(channelCard(o))); if(i<list.length){ const m=el('button','btn btn-ghost mas-medios','Ver más medios'); m.type='button'; m.addEventListener('click',()=>{ m.remove(); tanda(); }); grid.appendChild(m); } };
  tanda();
}

/* ============================================================
   PRISMA · contenido propio (resumen IA, espectro, eventos)
   ============================================================ */
/* Se escribió a mano y buildAgenda esconde sola la que ya pasó. Al sumar una: la fecha
   se lee en la página del evento, y si no la han anunciado se pone «sin confirmar». */
const EVENTOS=[
  {nombre:'CES 2027',fecha:'6-9 ene 2027',iso:'2027-01-06',ciudad:'Las Vegas',pais:'Estados Unidos',tipo:'tech',online:false,url:'https://www.ces.tech/',
   desc:'La feria de electrónica de consumo más influyente del mundo: ahí se anuncia buena parte de lo que sale en el año.'},
  {nombre:'Foro Económico Mundial 2027',fecha:'18-22 ene 2027',iso:'2027-01-18',ciudad:'Davos',pais:'Suiza',tipo:'summit',online:true,url:'https://www.weforum.org/meetings/',
   desc:'Reúne a líderes políticos, empresariales y sociales. Muchas sesiones se transmiten en vivo para el público.'},
  {nombre:'Web Summit Catar 2027',fecha:'31 ene - 3 feb 2027',iso:'2027-01-31',ciudad:'Doha',pais:'Catar',tipo:'summit',online:false,url:'https://qatar.websummit.com/',
   desc:'La edición de Web Summit en Oriente Medio, con startups e inversionistas de tres continentes.'},
  {nombre:'LEAP 2027',fecha:'3-6 feb 2027',iso:'2027-02-03',ciudad:'Riad',pais:'Arabia Saudita',tipo:'summit',online:false,url:'https://onegiantleap.com/',
   desc:'El gran evento tecnológico saudí, con foco en inteligencia artificial, ciberseguridad y gobierno digital.'},
  {nombre:'MWC Barcelona 2027',fecha:'1-4 mar 2027',iso:'2027-03-01',ciudad:'Barcelona',pais:'España',tipo:'tech',online:false,url:'https://www.mwcbarcelona.com/',
   desc:'El mayor congreso mundial de telecomunicaciones y telefonía móvil, con más de 100.000 asistentes.'},
  {nombre:'4YFN 2027',fecha:'1-4 mar 2027',iso:'2027-03-01',ciudad:'Barcelona',pais:'España',tipo:'startup',online:false,url:'https://www.4yfn.com/',
   desc:'La feria de startups que va dentro del MWC: una puerta de entrada a Europa para emprendedores de América Latina.'},
  {nombre:'GDC 2027',fecha:'1-5 mar 2027',iso:'2027-03-01',ciudad:'San Francisco',pais:'Estados Unidos',tipo:'gaming',online:false,url:'https://gdconf.com/',
   desc:'La Game Developers Conference, el encuentro profesional de referencia para quienes hacen videojuegos.'},
  {nombre:'NVIDIA GTC 2027',fecha:'15-18 mar 2027',iso:'2027-03-15',ciudad:'San José, California',pais:'Estados Unidos',tipo:'ia',online:true,url:'https://www.nvidia.com/gtc/',
   desc:'La conferencia de NVIDIA sobre computación para inteligencia artificial. La presentación de Jensen Huang se puede ver en línea.'},
  {nombre:'SXSW 2027',fecha:'15-21 mar 2027',iso:'2027-03-15',ciudad:'Austin',pais:'Estados Unidos',tipo:'cultura',online:false,url:'https://www.sxsw.com/',
   desc:'Festival que cruza tecnología, startups, cine y música.'},
  {nombre:'Nerdearla Chile 2027',fecha:'14-16 abr 2027',iso:'2027-04-14',ciudad:'Santiago',pais:'Chile',tipo:'tech',online:true,url:'https://nerdearla.com/',
   desc:'Evento gratuito de tecnología y código abierto en español, en el Centro GAM y por internet.'},
  {nombre:'Talent Land México 2027',fecha:'27-29 abr 2027',iso:'2027-04-27',ciudad:'Ciudad de México',pais:'México',tipo:'tech',online:false,url:'https://talent-land.mx/',
   desc:'Reúne a miles de jóvenes, empresas y comunidades alrededor de la inteligencia artificial, en Expo Santa Fe.'},
  {nombre:'Google I/O 2027',fecha:'12-14 may 2027, sin confirmar',iso:'2027-05-12',ciudad:'Mountain View',pais:'Estados Unidos',tipo:'ia',online:true,url:'https://io.google/',
   desc:'La conferencia anual de Google para desarrolladores: Android, Gemini e inteligencia artificial.'},
  {nombre:'Web Summit Vancouver 2027',fecha:'25-28 may 2027',iso:'2027-05-25',ciudad:'Vancouver',pais:'Canadá',tipo:'summit',online:false,url:'https://vancouver.websummit.com/',
   desc:'La edición norteamericana de Web Summit, con startups e inversionistas en la costa oeste.'},
  {nombre:'Computex 2027',fecha:'1-4 jun 2027',iso:'2027-06-01',ciudad:'Taipéi',pais:'Taiwán',tipo:'tech',online:true,url:'https://www.computextaipei.com.tw/',
   desc:'La mayor feria de equipos y chips de Asia, con Nvidia, AMD e Intel.'},
  {nombre:'Apple WWDC 2027',fecha:'semana del 7 jun 2027, sin confirmar',iso:'2027-06-07',ciudad:'Cupertino',pais:'Estados Unidos',tipo:'tech',online:true,url:'https://developer.apple.com/wwdc/',
   desc:'La conferencia de Apple para desarrolladores, donde se presentan las versiones nuevas de iOS y macOS.'},
  {nombre:'Web Summit Río 2027',fecha:'14-17 jun 2027',iso:'2027-06-14',ciudad:'Río de Janeiro',pais:'Brasil',tipo:'summit',online:false,url:'https://rio.websummit.com/',
   desc:'La principal conferencia de tecnología y startups de Sudamérica.'},
  {nombre:'VivaTech 2027',fecha:'16-19 jun 2027',iso:'2027-06-16',ciudad:'París',pais:'Francia',tipo:'tech',online:false,url:'https://vivatech.com/',
   desc:'Uno de los mayores eventos de innovación de Europa, con más de 200.000 asistentes.'},
  {nombre:'Nerdearla Madrid 2027',fecha:'4-6 nov 2027',iso:'2027-11-04',ciudad:'Madrid',pais:'España',tipo:'tech',online:true,url:'https://nerdearla.com/',
   desc:'La edición española del mayor evento gratuito de tecnología en español, en La Nave y por internet.'}
];
/* markdown mínimo → HTML */
function mdToHtml(t){
  const inl=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/(?<!\*)\*(?!\*)(.+?)\*(?!\*)/g,'<i>$1</i>');
  const lines=String(t||'').split('\n'); let html='', ul=false;
  for(const raw of lines){ const l=raw.trim();
    if(!l){ if(ul){html+='</ul>';ul=false;} continue; }
    if(/^#{1,4}\s+/.test(l)){ if(ul){html+='</ul>';ul=false;} html+='<h4>'+inl(l.replace(/^#{1,4}\s+/,''))+'</h4>'; continue; }
    if(/^([•\-\*]|\d+[.)])\s+/.test(l)){ if(!ul){html+='<ul>';ul=true;} html+='<li>'+inl(l.replace(/^([•\-\*]|\d+[.)])\s+/,''))+'</li>'; continue; }
    if(ul){html+='</ul>';ul=false;} html+='<p>'+inl(l)+'</p>';
  }
  if(ul) html+='</ul>'; return html;
}
function aiFootnote(n,m){ const d=new Date(); return `<p class="letra">Lo escribió una IA con ${plural(n,'titular','titulares')}${m?(' de '+plural(m,'medio','medios')):''}, el ${d.toLocaleString('es-CO',{hour:'2-digit',minute:'2-digit',day:'numeric',month:'short'})}. Es un resumen automático, no una fuente: puede equivocarse. Verifica en los medios originales.</p>`; }
function nokeyHtml(){ return `<div class="nokey"><p><b>Hace falta tu clave de IA.</b> Este texto lo redacta una IA con tu propia clave de Anthropic, que se guarda solo en este aparato. Se pone en Ajustes, en «Inteligencia artificial».</p><button type="button" class="btn btn-negro btn-sm" onclick="switchTab('ajustes')">Ir a Ajustes</button></div>`; }
async function aiComplete(system,user,maxTokens){
  const key=getKey(); if(!key) throw new Error('nokey');
  const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',
    headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
    body:JSON.stringify({model:MODELO_IA,max_tokens:maxTokens||1000,system,messages:[{role:'user',content:user}]})});
  const j=await r.json();
  if(j&&j.type==='error') throw new Error((j.error&&j.error.message)||'error de la API');
  if(j&&j.stop_reason==='refusal') throw new Error('la IA no pudo completar esta petición');
  const t=textoIA(j); if(!t) throw new Error('sin respuesta'); return t;
}
/* muestra equilibrada: tope por medio para que un editor de alto volumen no domine (clave para la neutralidad) */
function balancedSample(perCap,max){ const per={}, out=[]; for(const a of (FEED||[])){ per[a.outlet]=(per[a.outlet]||0)+1; if(per[a.outlet]<=perCap){ out.push(a); if(out.length>=max) break; } } return out; }
/* --- Resumen neutral del día --- */
async function buildResumen(){
  const box=$('#resumenOut');
  if(!getKey()){ box.innerHTML=nokeyHtml(); return; }
  if(!FEED.length){ box.innerHTML='<div class="ai-loading">Cargando los titulares</div>'; await buildFeed(); }
  /* Las historias más contadas, con lo que dice cada lado; si no hay historias
     armadas, una muestra pareja de titulares. Antes eran solo los 34 más nuevos, y
     el resumen del día salía de lo que hubiera caído en la última hora. */
  let top=[]; PORTADA.historias.slice(0,12).forEach(h=>titularesDelBloque(h).forEach(x=>top.push(x.a)));
  if(top.length<12) top=balancedSample(2,34);
  if(!top.length){ box.innerHTML=vacio('Todavía no hay titulares cargados. Espera un momento y vuelve a tocar «Escribir el resumen».'); return; }
  const items=top.map(a=>{ const o=byId[a.outlet]; return '- '+a.title+(o?(' — '+o.nombre+' ('+biasWord(o)+')'):''); }).join('\n');
  box.innerHTML='<div class="ai-loading">Escribiendo el resumen con '+top.length+' titulares</div>';
  const system='Eres un editor de noticias imparcial y riguroso. Escribes SOLO a partir de los titulares que te dan, sin añadir hechos externos ni inventar. Separas los hechos de las opiniones. Español claro y neutral, sin adjetivos cargados. Nunca tomas partido político.';
  const user='Titulares reales de múltiples medios (con su medio y sesgo), de ahora mismo:\n\n'+items+'\n\nRedacta un RESUMEN NEUTRAL de lo más importante que ocurre en el mundo, en 6-9 viñetas breves agrupadas por tema (usa **negrita** para el tema al inicio de cada viñeta). Reglas: usa SOLO estos titulares; no inventes cifras ni hechos; si un titular es opinión o los medios discrepan, indícalo; sé conciso.';
  try{ const t=await aiComplete(system,user,1100);
    box.innerHTML='<div class="ai-card"><button type="button" class="btn btn-ghost btn-sm" id="btnEscuchar">Escuchar</button>'+mdToHtml(t)+'</div>'+aiFootnote(top.length,new Set(top.map(a=>a.outlet)).size);
    const plain=String(t).replace(/[*#>_`]/g,'').replace(/\n+/g,'. ');
    $('#btnEscuchar').addEventListener('click',e=>speakText(plain,e.currentTarget));
  }
  catch(e){ box.innerHTML='<div class="nokey"><p><b>No se pudo escribir el resumen.</b> '+esc(e.message==='nokey'?'Falta la clave de IA en Ajustes.':e.message)+'</p></div>'; }
}
/* voz del navegador (gratis, sin clave): leer el resumen en voz alta */
let _speaking=false;
/* Las voces del navegador NO están listas cuando arranca la página: getVoices()
   devuelve una lista vacía y sólo se llena más tarde, avisando con 'voiceschanged'.
   Medido aquí: 0 voces al primer intento. Por eso la primera vez que alguien
   pulsaba "Escuchar" no se elegía voz española y un texto en español se leía con
   acento inglés. Guardamos la lista en cuanto el navegador la publica. */
let _voces=[];
function _cargarVoces(){ try{ _voces=speechSynthesis.getVoices()||[]; }catch(e){ _voces=[]; } }
if('speechSynthesis' in window){
  _cargarVoces();
  // Safari sólo tiene la propiedad onvoiceschanged; Chrome y Firefox además el
  // addEventListener. Se usa lo que haya, sin dar por hecho ninguno de los dos.
  if(typeof speechSynthesis.addEventListener==='function') speechSynthesis.addEventListener('voiceschanged',_cargarVoces);
  else speechSynthesis.onvoiceschanged=_cargarVoces;
}
function vozPara(lang){
  const lista=_voces.length?_voces:((('speechSynthesis' in window)&&speechSynthesis.getVoices())||[]);
  const pre=String(lang||'es').slice(0,2).toLowerCase();
  // primero una voz del país (es-CO, es-MX…), si no, cualquiera del idioma
  return lista.find(v=>v.lang&&v.lang.toLowerCase().startsWith(pre+'-'))
      || lista.find(v=>v.lang&&v.lang.toLowerCase().startsWith(pre))
      || null;
}
function speakText(text,btn){
  if(!('speechSynthesis' in window)){ toast('Tu navegador no puede leer en voz alta'); return; }
  if(_speaking){ speechSynthesis.cancel(); _speaking=false; if(btn)btn.textContent='Escuchar'; return; }
  callarRadio(); const u=new SpeechSynthesisUtterance(text); u.lang=(ST.lang==='es'?'es-ES':ST.lang); u.rate=1.02;
  const v=vozPara(ST.lang); if(v)u.voice=v;
  u.onend=()=>{ _speaking=false; if(btn)btn.textContent='Escuchar'; };
  u.onerror=()=>{ _speaking=false; if(btn)btn.textContent='Escuchar'; };
  speechSynthesis.cancel(); speechSynthesis.speak(u); _speaking=true; if(btn)btn.textContent='Detener';
}
/* --- El mismo hecho, muchas voces (espectro + IA) --- */
/* un tema, y lo que titula cada lado. Se busca en TODOS los medios encendidos, sin
   los filtros de la portada: comparar con la mitad escondida no es comparar */
function vocesSpectrum(){
  const spec=$('#vocesSpectrum'), escrito=($('#vocesQ').value||'').trim(), q=sinTildes(escrito).split(/\s+/).filter(Boolean); $('#vocesOut').innerHTML='';
  const ia=n=>{ $('#btnVocesIA').hidden=n<2; };      // la IA compara titulares: hasta que no haya dos, su botón no tiene qué hacer
  if(!FEED.length){
    ia(0); spec.dataset.espera='1'; spec.innerHTML=sinTitulares(); return null;
  }
  delete spec.dataset.espera;
  if(!q.length){ ia(0); temasDeHoy(); return null; }
  const list=FEED.filter(a=>cuadra(a,q));
  ia(list.length);
  if(!list.length){ spec.innerHTML=vacio('Ningún titular habla de «'+esc(escrito)+'» ahora mismo. Prueba con otra palabra.'); return null; }
  const groups={izq:[],centro:[],der:[]};
  list.forEach(a=>{ const o=byId[a.outlet]; if(!o)return; const c=biasClass(o); const b=(c==='izq'||c==='ci')?'izq':(c==='cd'||c==='der')?'der':'centro'; groups[b].push({a,o}); });
  const ids=[...new Set(list.map(a=>a.outlet))];
  spec.innerHTML=`<p class="note">${plural(list.length,'titular','titulares')} de ${plural(ids.length,'medio','medios')} hablan de «${esc(escrito)}».</p>
    ${espectroHtml(ids,{paso:1.1,grande:true})}${ejeHtml(cuentaLados(ids))}${ladosHtml(list,{tope:10})}`;
  return {q:escrito,groups};
}
/* sin tema escrito: las historias que hoy sí cuentan los dos lados, listas para abrir */
function temasDeHoy(){
  const spec=$('#vocesSpectrum'), H=PORTADA.historias.filter(h=>h.lados.has('izq')&&h.lados.has('der')).slice(0,9);
  if(!H.length){ spec.innerHTML=vacio('Escribe un tema arriba y verás qué titula cada lado.'); return; }
  spec.innerHTML='<h3 class="arch-h">Hoy las cuentan los dos lados</h3><div class="rejilla"></div>';
  H.forEach(h=>{ const f=filaHistoria(h); f.style.setProperty('--t','18px'); f.querySelector('.fila-t button').addEventListener('click',()=>switchTab('portada')); spec.lastChild.appendChild(f); });
}
async function buildVocesIA(){
  if(!($('#vocesQ').value||'').trim()){ toast('Escribe primero el tema que quieres comparar'); $('#vocesQ').focus(); return; }
  const data=vocesSpectrum(); const out=$('#vocesOut'); if(!data) return;
  if(!getKey()){ out.innerHTML=nokeyHtml(); return; }
  const total=data.groups.izq.length+data.groups.centro.length+data.groups.der.length;
  if(total<2){ out.innerHTML='<div class="nokey"><p>Con un solo titular no hay nada que comparar. Prueba con otro tema.</p></div>'; return; }
  const fmt=g=>g.slice(0,7).map(x=>'- '+x.a.title+' ('+x.o.nombre+')').join('\n')||'(sin titulares de este lado)';
  out.innerHTML='<div class="ai-loading">Comparando cómo lo cuenta cada lado</div>';
  const system='Eres un analista de medios imparcial. Comparas coberturas SOLO a partir de los titulares dados, sin inventar. Distingues el hecho del encuadre/opinión. Español neutral. No tomas partido.';
  const user='Tema: '+data.q+'\n\nTitulares de medios de IZQUIERDA:\n'+fmt(data.groups.izq)+'\n\nTitulares de CENTRO:\n'+fmt(data.groups.centro)+'\n\nTitulares de DERECHA:\n'+fmt(data.groups.der)+'\n\nCon SOLO estos titulares, responde en secciones con estos títulos exactos (en negrita):\n**Hechos en común** — lo que todos reportan.\n**Cómo lo enmarca cada lado** — izquierda, centro y derecha, con ejemplos breves.\n**Síntesis neutral** — 2-3 frases equilibradas.\nNo inventes datos; si un lado no tiene titulares, dilo.';
  try{ const t=await aiComplete(system,user,1200); out.innerHTML='<div class="ai-card">'+mdToHtml(t)+'</div>'+aiFootnote(total,new Set([...data.groups.izq,...data.groups.centro,...data.groups.der].map(x=>x.o.id)).size); }
  catch(e){ out.innerHTML='<div class="nokey"><p><b>No se pudo analizar.</b> '+esc(e.message)+'</p></div>'; }
}
/* --- Eventos que conectan --- */
const EV_MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
/* cuándo termina un evento, leído de su fecha en palabras («31 ago - 3 sep 2026»):
   el 25-dic-2026 la lista de «próximos» tenía 17 de 35 que ya habían pasado */
function finDe(e){
  const m=[...String(e.fecha||'').matchAll(/(\d{1,2})\s+(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)\w*\s+(\d{4})/gi)].pop();
  let t=m?Date.UTC(+m[3],EV_MES.indexOf(m[2].toLowerCase()),+m[1]):Date.parse(e.iso+'T00:00:00Z');
  if(/semana del/i.test(e.fecha||'')) t+=6*864e5;
  return t+864e5;                                          // el último día todavía cuenta
}
function evCard(e){
  const d=new Date(e.iso+'T00:00:00Z'), ok=!isNaN(d);
  return `<article class="evcard">
    <p class="ev-date"><b>${ok?d.getUTCDate():''}</b>${ok?EV_MES[d.getUTCMonth()]+' '+d.getUTCFullYear():''}</p>
    <div><h3 class="ev-nm">${e.url?`<a href="${enlace(e.url)}" target="_blank" rel="noopener">${esc(e.nombre)}</a>`:esc(e.nombre)}</h3>
      <p class="ev-meta">${esc(e.ciudad)}${e.pais&&e.pais!==e.ciudad?', '+esc(e.pais):''}. ${esc(e.fecha)}${e.online?'. También en línea':''}</p>
      <p class="ev-desc">${esc(e.desc)}</p></div>
  </article>`;
}
function buildAgenda(){
  const grid=$('#agendaGrid'); if(!grid) return;
  const hoy=Date.now(), sel=$('#agendaTipo');
  [...sel.options].forEach(x=>{ if(x.value!=='todos'&&!EVENTOS.some(e=>e.tipo===x.value&&finDe(e)>hoy)) x.remove(); });      // un tipo sin eventos no se ofrece
  const tipo=sel.value, online=$('#agendaOnline').checked;
  const list=EVENTOS.filter(e=>finDe(e)>hoy&&(tipo==='todos'||e.tipo===tipo)&&(!online||e.online)).sort((a,b)=>a.iso<b.iso?-1:1);
  grid.innerHTML = list.length? list.map(evCard).join('') : vacio('No hay ningún evento próximo con ese filtro.');
}
/* en el teléfono la fila de pestañas puede no caber: la escogida se trae a la vista */
function asomar(b){ const c=b&&b.closest('.vistas'); if(c) c.scrollLeft=b.offsetLeft-(c.clientWidth-b.offsetWidth)/2; }
function selectPrismaSeg(s){
  $$('#prismaSeg .segbtn').forEach(x=>x.classList.toggle('on',x.dataset.s===s)); asomar($('#prismaSeg .on'));
  $$('#v-prisma .seg-view').forEach(v=>v.classList.toggle('on',v.id==='s-'+s));
}

/* ============================================================
   ARCHIVO · histórico (Internet Archive · TV News · Wayback)
   ============================================================ */
/* El cuadro de cada uno lo escogió Prisma: Internet Archive pone de portada el primero que
   encuentra, y de doce salían cuatro negros, quemados o con letras borrosas. Casi todos miden
   160 × 110, y por eso van a ese tamaño al lado del texto y no estirados a lo ancho.
   Primero los que se entienden sin saber inglés. La ficha de cada documental se leyó antes de
   describirlo: de «Con ánimo de lucro» se decía que trataba de derechos de autor, y es
   sobre la pobreza (25-dic-2026). */
const FEATURED_DOCS=[
  {id:'LaEducacionProhibida-WithEnglishSubtitles',t:'La Educación Prohibida',y:'2012',l:'en español',f:'LaEducacionProhibida-WithEnglishSubtitles.thumbs/LaEducacinProhibida-720pHD-en_subtitles_004314.jpg',d:'Otras formas de educar, contadas por más de 90 educadores.'},
  {id:'documental_con_animo_de_lucro',t:'Con ánimo de lucro',y:'2006',l:'en español',f:'documental_con_animo_de_lucro.thumbs/documental_con_animo_de_lucro_000900.jpg',d:'La pobreza vista desde Nicaragua y desde Barcelona: qué hacen con ella las ONG, la televisión y los políticos.'},
  {id:'ChelovekskinoapparatomManWithAMovieCamera',t:'El hombre de la cámara',y:'1929',l:'sin palabras',f:'ChelovekskinoapparatomManWithAMovieCamera.thumbs/Chelovek_s_kino-apparatom_000840.jpg',d:'Dziga Vértov filma un día en la ciudad soviética, sin actores, ni guion, ni letreros.'},
  {id:'Apollo1116mmOnboardFilm',t:'Apolo 11: lo que filmaron los astronautas',y:'1969',l:'sin sonido',f:'Apollo1116mmOnboardFilm.thumbs/apollo11_6_1_004680.jpg',d:'La cámara de 16 mm que iba a bordo: el descenso, la caminata y el regreso.'},
  {id:'nanookOfTheNorth1922',t:'Nanuk, el esquimal',y:'1922',l:'muda, con letreros en inglés',f:'nanookOfTheNorth1922.thumbs/NanookOfTheNorth1922_001254.jpg',d:'Una familia inuit en el Ártico canadiense. Varias escenas se actuaron para la cámara.'},
  {id:'CosmosAPersonalVoyage',t:'Cosmos',y:'1980',l:'en inglés',f:'CosmosAPersonalVoyage.thumbs/1980 Cosmos (A Personal Voyage) - Ep 1 The Shores of the Cosmic Ocean_001721.jpg',d:'Carl Sagan recorre el universo en 13 capítulos.'},
  {id:'the-world-at-war-1973-thames-television-world-war-two',t:'El mundo en guerra',y:'1973',l:'en inglés',f:'the-world-at-war-1973-01-a-new-germany-1933-1939-thames-television-world-war-two.thumbs/23 Pacific (February 1942 – July 1945)_002349.jpg',d:'La Segunda Guerra Mundial en 26 capítulos, con testimonios de quienes la vivieron.'},
  {id:'TheCenturyOfTheSelfPart1',t:'El siglo del yo',y:'2002',l:'en inglés',f:'TheCenturyOfTheSelfPart1.thumbs/The Century Of The Self (Part 1)_000270.jpg',d:'Adam Curtis sigue las ideas de Freud hasta la publicidad y la política. Primera parte.'},
  {id:'TheInternetsOwnBoyTheStoryOfAaronSwartz',t:'El chico de internet: la historia de Aaron Swartz',y:'2014',l:'en inglés',f:'TheInternetsOwnBoyTheStoryOfAaronSwartz.thumbs/TheInternetsOwnBoy_TheStoryofAaronSwartz-HD_004830.jpg',d:'El programador que quiso liberar el conocimiento, y el proceso judicial que lo llevó al límite.'},
  {id:'ConnectionsByJamesBurke',t:'Connections',y:'1978',l:'en inglés',f:'ConnectionsByJamesBurke.thumbs/Connections/Season 1/Connections S01E05 - The Wheel of Fortune_002506.jpg',d:'James Burke muestra cómo un invento lleva a otro, a veces con siglos de por medio.'},
  {id:'battle_of_san_pietro',t:'La batalla de San Pietro',y:'1945',l:'en inglés',f:'battle_of_san_pietro.thumbs/battle_of_san_pietro_001500.jpg',d:'John Huston en el frente italiano. El ejército, que se la encargó, no quiso mostrarla al principio: enseñaba demasiado lo que cuesta una batalla.'},
  {id:'DuckandC1951',t:'Agáchate y cúbrete (Duck and Cover)',y:'1951',l:'en inglés',f:'DuckandC1951.thumbs/DuckandC1951_000540.jpg',d:'La tortuga Bert les enseñaba a los niños de Estados Unidos qué hacer si caía una bomba atómica.'},
];
const IA_SAFE='collection:(prelinger OR academic_films OR nasa OR usnationalarchives OR computerchronicles OR classic_tv)';
async function iaSearch(q,rows,sort='downloads desc'){       // con sort='' salen por lo que más hablan del tema
  const u='https://archive.org/advancedsearch.php?q='+enc(q)+'&fl[]=identifier&fl[]=title&fl[]=year'+(sort?'&sort[]='+enc(sort):'')+'&rows='+(rows||24)+'&output=json';
  const r=await fetch(u); const j=await r.json(); return (j.response&&j.response.docs)||[];
}
const iaThumb=id=>'https://archive.org/services/img/'+id;
/* Las estaciones vienen con su sigla de antena («KDTV» es el Univision de San Francisco).
   La que no esté aquí sale con su sigla, que es mejor que adivinar. */
const CADENAS=Object.fromEntries(`KDTV WFDC WUVP:Univision|KSTS WZDC:Telemundo|KFSF:UniMás|TELESUR:teleSUR|GLOBOVISION:Globovisión|CANALCATORCE:Canal Catorce|CHILEVISION:Chilevisión|CRONICA:Crónica TV|CANALCARIBE:Canal Caribe|CNN CNNW:CNN|MSNBC MSNBCW:MSNBC|MSNOW:MS NOW|FOXNEWS FOXNEWSW:Fox News|FBC:Fox Business|CSPAN CSPAN2 CSPAN3:C-SPAN|KGO WJLA WMAR:ABC|KPIX WUSA WJZ:CBS|KNTV WRC WBAL:NBC|KTVU WTTG:Fox|KQED KQEH WETA WHUT WMPT:PBS|LINKTV:Link TV|BLOOMBERG:Bloomberg|BBCNEWS:BBC News|DW:Deutsche Welle|FRANCE24:France 24|ALJAZ:Al Jazeera|ALJAZAM:Al Jazeera America|CBCNEWS:CBC News|PRESSTV:Press TV|TRTWORLD:TRT World|ESPRESO:Espreso TV|RUSSIA24:Rossiya 24|RUSSIA1:Rossiya 1`.split('|').flatMap(x=>{ const [s,n]=x.split(':'); return s.split(' ').map(k=>[k,n]); }));
/* «Despierta America! : KDTV : October 12, 2010 7:00am-10:00am PDT» → programa, canal y día */
function emisionDe(titulo){
  const p=String(titulo||'').split(' : '), m=p.length>1&&p[p.length-1].match(/^[A-Z][a-z]+ \d{1,2}, \d{4}\b/), f=m&&new Date(m[0]+' 12:00');
  if(!f||isNaN(f)) return null;
  const sigla=p[p.length-2].trim(), canal=CADENAS[sigla]||sigla, cuando=f.toLocaleDateString('es-CO',{day:'numeric',month:'long',year:'numeric'});
  return p.length>2?{programa:p.slice(0,-2).join(': '),canal,cuando}:{programa:canal,canal:'',cuando};
}
function openArchive(id,titulo,buscado){
  callarRadio();
  const url='https://archive.org/details/'+esc(id);
  abrirVentana(`<div class="marco" data-abre="Internet Archive tarda unos segundos en abrir"><iframe class="vframe" src="https://archive.org/embed/${esc(id)}" title="${esc(titulo||'Archivo')}" allow="fullscreen" allowfullscreen></iframe></div>
    <p class="vpie">${buscado?`Aquí se ven los primeros cinco minutos. <a href="${url}?q=${enc(buscado)}" target="_blank" rel="noopener">Buscar «${esc(buscado)}» dentro de la emisión</a>`:`<a href="${url}" target="_blank" rel="noopener">Verlo en Internet Archive</a>`}</p>`);
}
function archCard(d,buscado){
  const id=d.identifier||d.id, e=d.t?null:emisionDe(d.title), t=d.t||(e?e.programa:String(d.title||id)), c=el('button','doc'); c.type='button';
  const foto=d.f?'https://archive.org/download/'+enc(id)+'/'+d.f.split('/').map(enc).join('/'):iaThumb(id);
  c.innerHTML=`<span class="vth"><img src="${esc(foto)}" alt="" loading="lazy" decoding="async"></span>
    <span><span class="vt">${esc(t)}</span><span class="vs">${(e?[e.canal,e.cuando]:[d.y||d.year,d.l]).filter(Boolean).map(esc).join(', ')}</span>${d.d?`<span class="vd">${esc(d.d)}</span>`:''}</span>`;
  c.querySelector('img').addEventListener('error',ev=>{ ev.target.src=iaThumb(id); },{once:true});
  c.addEventListener('click',()=>openArchive(id,t,e?buscado:''));
  return c;
}
function renderFeaturedDocs(){ const g=$('#docGrid'); if(!g)return; $('#btnDocFeat').hidden=true; $('#docTitulo').textContent='Documentales destacados'; g.innerHTML=''; FEATURED_DOCS.forEach(d=>g.appendChild(archCard(d))); }
async function buildDocs(){
  const q=($('#docQ').value||'').trim();
  if(!q){ renderFeaturedDocs(); return; }
  const g=$('#docGrid'); $('#btnDocFeat').hidden=false; $('#docTitulo').textContent='Archivos sobre «'+q+'»'; esperar(g,6,'d');
  let docs=[], fallo=false; try{ docs=await iaSearch('mediatype:movies AND '+IA_SAFE+' AND ('+q+')',30); }catch(e){ fallo=true; }
  g.innerHTML='';
  if(!docs.length){ g.innerHTML=vacio(fallo?'Internet Archive no contestó. Espera un momento y vuelve a buscar.':'No hay nada sobre «'+esc(q)+'» en los archivos de confianza. Prueba con otra palabra, mejor en inglés.'); return; }
  docs.forEach(d=>g.appendChild(archCard(d)));
}
let hemVez=0;
async function buildHemeroteca(){
  const q=($('#hemQ').value||'').trim(), year=$('#hemYear').value, out=$('#hemOut');
  if(!q){ out.innerHTML=vacio('Escribe un tema para buscar en el archivo, o toca una de las ideas de arriba.'); return; }
  const yo=++hemVez;
  /* la televisión contesta en un segundo y la prensa en quince: cada una sale cuando
     llega, en vez de hacer esperar a las dos */
  out.innerHTML='<h3 class="arch-h">En televisión</h3><div class="docs" id="hemTv"></div><h3 class="arch-h">En la prensa</h3><div id="hemPress"><div class="ai-loading">Preguntando al índice de prensa. Suele tardar unos 15 segundos</div></div>';
  const g=$('#hemTv'), p=$('#hemPress'); esperar(g,4,'d');
  let tq='collection:tvnews AND ('+q+')'; if(year) tq+=' AND year:'+year;
  /* por lo que más hablan del tema, no por fecha: ordenados por fecha, «Bin Laden, 2011»
     abría con un programa del 31 de diciembre que lo nombraba de pasada */
  const tele=iaSearch(tq,24,'').catch(()=>null).then(tv=>{
    if(yo!==hemVez) return; g.innerHTML='';
    if(!tv) g.innerHTML=vacio('Internet Archive no contestó. Espera un momento y vuelve a buscar.');
    else if(!tv.length) g.innerHTML=vacio('No hay emisiones sobre «'+esc(q)+'»'+(year?' en '+year:'')+'. El archivo empieza en 2009 y es sobre todo de canales en inglés: prueba con otro año o con el nombre en inglés.');
    else tv.forEach(d=>g.appendChild(archCard(d,q)));
  });
  const prensa=pedirGdelt(q,'&maxrecords=30'+(year?'&startdatetime='+year+'0101000000&enddatetime='+year+'1231235959':'')).then(arts=>{
    if(yo!==hemVez) return; p.innerHTML='';
    if(!arts) p.innerHTML=vacio('El índice de prensa no contestó. No es que no haya notas: espera unos segundos y vuelve a buscar.');
    else if(!arts.length) p.innerHTML=vacio('El índice de prensa no tiene notas sobre «'+esc(q)+'»'+(year?' en '+year:'')+'. Solo guarda desde 2017.');
    else arts.forEach(a=>{ const o=byId[DOMAIN_IDX[dominioDe(a)]]; p.appendChild(newsRow({title:a.title,link:a.url,ts:parseGdeltDate(a.seendate),src:o?o.nombre:dominioDe(a)})); });
  });
  await Promise.all([tele,prensa]);
}
const WB_SRCS=['eltiempo','espectador','elpais','clarin','lajornada','nyt','wapo','cnn','bbc','guardian'];
/* Se pide la copia de mediodía: con la fecha sola el archivo entiende medianoche y devolvía
   la víspera. Y cuando está ocupado contesta «ninguna copia» con un error al lado: eso no
   es que no haya (la del 5-nov-2008 existe y salía «no hay»), así que se vuelve a preguntar.
   Devuelve la copia, null si de verdad no hay, o undefined si no contestó. */
async function copiaCercana(dominio,sello){
  for(let i=0;i<3;i++){
    if(i) await new Promise(r=>setTimeout(r,1200));
    try{
      const j=JSON.parse(await fetchText('https://archive.org/wayback/available?url='+enc(dominio)+'&timestamp='+sello,{timeout:12000}));
      const s=j&&j.archived_snapshots&&j.archived_snapshots.closest;
      if(s&&s.url&&s.timestamp) return s;
      if(j&&!j.error) return null;
    }catch(e){}
  }
}
let wbVez=0;
async function buildWayback(){
  const date=$('#wbDate').value, id=$('#wbSrc').value, out=$('#wbOut'), yo=++wbVez;
  if(!date||!byId[id]){ out.innerHTML=vacio('Escoge una fecha y un periódico.'); return; }
  const o=byId[id]; let domain; try{ domain=new URL(o.sitio).hostname.replace(/^www\./,''); }catch(e){ domain=o.sitio; }
  const enTexto=s=>new Date(s+'T12:00:00').toLocaleDateString('es-CO',{day:'numeric',month:'long',year:'numeric'});
  const tarjeta=(titulo,texto,url,boton)=>`<div class="wb-card"><div><h3>${titulo}</h3><p>${texto}</p></div><a class="btn btn-negro" href="${enlace(url)}" target="_blank" rel="noopener">${boton}</a></div>`;
  out.innerHTML='<div class="ai-loading">Buscando la portada de '+esc(o.nombre)+' del '+esc(enTexto(date))+'</div>';
  const sello=date.replace(/-/g,'')+'120000', s=await copiaCercana(domain,sello);
  if(yo!==wbVez) return;
  if(s){
    const f=s.timestamp.slice(0,4)+'-'+s.timestamp.slice(4,6)+'-'+s.timestamp.slice(6,8), dias=Math.round((Date.parse(f)-Date.parse(date))/864e5);
    out.innerHTML=tarjeta(esc(o.nombre)+', '+esc(enTexto(f)), dias?'Del '+esc(enTexto(date))+' no hay copia. La más cercana es de '+plural(Math.abs(dias),'día','días')+(dias<0?' antes.':' después.'):'Es la portada de ese mismo día.', s.url.replace('http://','https://'),'Ver la portada');
  } else if(s===null) out.innerHTML=vacio('El archivo no guarda ninguna portada de '+esc(o.nombre)+'. Prueba con otro periódico.');
  else out.innerHTML=tarjeta('El archivo está tardando','No alcanzó a decirnos de qué día es la copia de '+esc(o.nombre)+'. Este botón abre la más cercana al '+esc(enTexto(date))+'.','https://web.archive.org/web/'+sello+'/'+o.sitio,'Abrirla allá');
}
function initArchivo(){
  const y=$('#hemYear'); if(y && !y._built){ y._built=true; const now=new Date().getFullYear(); let o='<option value="">Cualquiera</option>'; for(let yr=now; yr>=2009; yr--) o+='<option value="'+yr+'">'+yr+'</option>'; y.innerHTML=o; }
  const sel=$('#wbSrc'); if(sel && !sel._built){ sel._built=true; sel.innerHTML=WB_SRCS.filter(id=>byId[id]).map(id=>`<option value="${id}">${esc(byId[id].nombre)}</option>`).join(''); }
  const dt=$('#wbDate'); if(dt && !dt.value) dt.value='2001-09-11';
  const pr=$('#wbPresets'); if(pr && !pr._built){ pr._built=true;
    pr._data=[['11 de septiembre, 2001','2001-09-11','nyt'],['Gana Obama, 2008','2008-11-05','nyt'],['Muere García Márquez, 2014','2014-04-18','eltiempo'],['Paz en Colombia, 2016','2016-09-27','eltiempo'],['Se declara la pandemia, 2020','2020-03-12','elpais']];
    pr.innerHTML=pr._data.map((p,i)=>`<button class="wb-preset" data-i="${i}">${esc(p[0])}</button>`).join('');
    pr.addEventListener('click',e=>{ const b=e.target.closest('.wb-preset'); if(!b)return; const p=pr._data[+b.dataset.i]; $('#wbDate').value=p[1]; $('#wbSrc').value=p[2]; buildWayback(); });
  }
  /* Un buscador vacío no invita. Estas ideas se probaron una por una el 25-dic-2026: todas
     traen emisiones, y casi todas de canales en español. «Obama, 2008» estaba aquí y no
     traía ninguna, porque el archivo empieza en 2009. */
  const hi=$('#hemIdeas'); hi.innerHTML=[['Los mineros de Chile','mineros','2010'],['Muere Chávez','Chávez','2013'],['Muere Mandela','Mandela','2013'],['Muere García Márquez','García Márquez','2014'],['Paz en Colombia','Colombia paz','2016'],['Pandemia','pandemia','2020']].map(([n,t,y])=>`<button type="button" class="wb-preset" data-t="${t}" data-y="${y}">${n}, ${y}</button>`).join('');
  hi.addEventListener('click',e=>{ const b=e.target.closest('[data-t]'); if(!b) return; $('#hemQ').value=b.dataset.t; $('#hemYear').value=b.dataset.y; buildHemeroteca(); });
  renderFeaturedDocs();
}
function selectArchivoSeg(s){
  $$('#archivoSeg .segbtn').forEach(x=>x.classList.toggle('on',x.dataset.s===s)); asomar($('#archivoSeg .on'));
  $$('#v-archivo .seg-view').forEach(v=>v.classList.toggle('on',v.id==='s-'+s));
}

/* ============================================================
   COMUNIDAD · noticias locales + desmentidos + reportar
   ============================================================ */
function gnewsUrl(q,loc){ const L=loc==='en'?['en-US','US','US:en']:['es-419','CO','CO:es-419']; return 'https://news.google.com/rss/search?q='+enc(q)+'&hl='+L[0]+'&gl='+L[1]+'&ceid='+L[2]; }
async function fetchGnews(url){
  await probeProxy();
  /* Cuando ningún puente contesta se devuelve una lista vacía MARCADA. Sin esa
     marca, quien llama no distingue "busqué y no hay nada" de "no pude buscar", y
     la pantalla de desmentidos acababa afirmando que nadie había verificado un
     rumor cuando en realidad Prisma ni siquiera había podido preguntar. */
  const sinPuente=()=>{ const v=[]; v.sinPuente=true; return v; };
  let xml; try{ xml=await fetchViaAny(url,9000); }catch(e){ try{ xml=await fetchText(url,{timeout:9000}); }catch(e2){ return sinPuente(); } }
  let doc; try{ doc=new DOMParser().parseFromString(xml,'text/xml'); }catch(e){ return []; }
  return [...doc.getElementsByTagName('item')].map(n=>{
    let t=tagText(n,'title'); const link=tagText(n,'link');
    const se=n.getElementsByTagName('source')[0]; const src=(se&&se.textContent)||'';
    t=t.replace(/\s+[-–|]\s+[^-–|]{2,45}$/,'').trim();
    return { title:t, link, ts:Date.parse(tagText(n,'pubDate'))||0, src };
  }).filter(a=>a.title);
}
function newsRow(a,srcHtml){
  const row=el('article','renglon');
  row.innerHTML=`<h4><a href="${enlace(a.link)}" target="_blank" rel="noopener">${esc(a.title)}</a></h4><p>${srcHtml||esc(a.src||'')}${a.ts?((srcHtml||a.src)?', ':'')+hora(a.ts):''}</p>`;
  return row;
}
/* --- Mi pueblo (hiperlocal) --- */
function localChips(){ const c=$('#localChips'); if(!c)return; const L=ST.lugares||[];
  c.innerHTML=L.map((p,i)=>`<span class="fchip2"><button type="button" data-pick="${esc(p)}">${esc(p)}</button><button type="button" data-del="${i}" aria-label="Quitar ${esc(p)}">${ico('cerrar')}</button></span>`).join(''); }
/* los municipios que nombran hoy los titulares colombianos, para empezar tocando uno */
const MUNICIPIOS='Aguachica|Apartadó|Arauca|Armenia|Barrancabermeja|Barranquilla|Bello|Bucaramanga|Buenaventura|Buga|Cali|Cartagena|Cartago|Caucasia|Chía|Chiquinquirá|Ciénaga|Cúcuta|Dosquebradas|Duitama|Envigado|Facatativá|Florencia|Floridablanca|Fusagasugá|Girardot|Ibagué|Inírida|Ipiales|Itagüí|Jamundí|La Ceja|La Dorada|Leticia|Lorica|Magangué|Maicao|Manizales|Medellín|Mitú|Mocoa|Mompox|Montería|Neiva|Ocaña|Palmira|Pasto|Pereira|Piedecuesta|Pitalito|Popayán|Puerto Asís|Puerto Carreño|Quibdó|Riohacha|Rionegro|San Gil|Santa Marta|Santander de Quilichao|Sincelejo|Soacha|Sogamoso|Tibú|Tuluá|Tumaco|Tunja|Turbo|Valledupar|Villavicencio|Yopal|Yumbo|Zipaquirá'.split('|');
function pintarIdeasLocal(){
  const c=$('#localIdeas'); if(!c) return;
  const T=FEED.filter(a=>{ const o=byId[a.outlet]; return o&&o.pais==='Colombia'; }).map(a=>[a,' '+a.title.replace(/[^\p{L}\p{N}]+/gu,' ')+' ']);
  const L=MUNICIPIOS.map(m=>[m,T.filter(([,t])=>t.includes(' '+m+' ')).map(x=>x[0])]).filter(x=>x[1].length).sort((a,b)=>b[1].length-a[1].length).slice(0,12);
  if(!L.length){ c.innerHTML=vacio('Escribe tu municipio, tu corregimiento o tu vereda.'); return; }
  const ya=new Set(), tres=arts=>arts.filter(a=>!ya.has(a.link)).slice(0,3).map(a=>{ ya.add(a.link); return newsRow(a,`<i class="r ${biasClass(byId[a.outlet])}"></i>${esc(byId[a.outlet].nombre)}`).outerHTML; }).join('');
  c.innerHTML=`<h3 class="arch-h">Salen hoy en los titulares</h3><div class="ev-chips">${L.map(([m,k])=>`<button type="button" class="wb-preset" data-pick="${m}">${m} <span>${k.length}</span></button>`).join('')}</div>
    <div class="pueblos">${L.slice(0,6).map(([m,arts])=>`<section><h3>${m}</h3>${tres(arts)}</section>`).join('')}</div>`;
}
/* Dos sitios donde mirar. Primero los titulares que Prisma ya tiene, que no fallan
   nunca; después Google Noticias, que necesita un intermediario y casi nunca hay. */
let localVez=0;
async function buildLocal(place){
  const q=(place||$('#localQ').value||'').trim(), out=$('#localOut');
  if(!q){ out.innerHTML=vacio('Escribe tu municipio, tu corregimiento o tu vereda.'); return; }
  const yo=++localVez; $('#localIdeas').innerHTML='';
  ST.lugares=ST.lugares||[]; if(!ST.lugares.includes(q)){ ST.lugares.unshift(q); ST.lugares=ST.lugares.slice(0,6); save(); localChips(); }
  out.innerHTML='<div class="ai-loading">Buscando a '+esc(q)+'</div>';
  if(!FEED.length) await buildFeed();
  if(yo!==localVez) return;
  const lugar=new RegExp('(^|[^a-z0-9])'+sinTildes(q).replace(/[^a-z0-9 ]/g,'.').replace(/\s+/g,'\\s+')+'($|[^a-z0-9])');
  const propios=FEED.filter(a=>{ const o=byId[a.outlet]; return o&&o.pais==='Colombia'&&lugar.test(sinTildes(a.title+' '+(a.desc||''))); }).slice(0,30);
  const pinta=(fuera,buscando)=>{
    out.innerHTML='';
    const parte=(t,arr,f)=>{ out.appendChild(el('h3','arch-h',t)); const d=el('div','renglones'); arr.forEach(a=>d.appendChild(f(a))); out.appendChild(d); };
    if(propios.length) parte('En los medios que lee Prisma',propios,a=>newsRow(a,`<i class="r ${biasClass(byId[a.outlet])}"></i>${esc(byId[a.outlet].nombre)}`));
    if(fuera&&fuera.length) parte('En Google Noticias, últimos 21 días',fuera.slice(0,40),a=>newsRow(a));
    if(buscando) out.appendChild(el('div','ai-loading','Preguntando también en Google Noticias'));
    else if(!fuera.length){
      const nada= fuera.sinPuente
        ? 'Tampoco pudimos preguntar en Google Noticias, que es donde salen los pueblos más pequeños: hace falta un intermediario y hoy ninguno contesta. Que no salga nada aquí no quiere decir que no haya pasado nada.'
        : 'Google Noticias no tiene notas recientes de «'+esc(q)+'».';
      out.insertAdjacentHTML('beforeend',vacio(propios.length ? (fuera.sinPuente?'En Google Noticias no pudimos preguntar hoy: hace falta un intermediario y ninguno contesta.':nada) : 'Ningún titular de los medios colombianos que lee Prisma nombra a «'+esc(q)+'» en los últimos días. '+nada));
    }
  };
  if(propios.length) pinta(null,true);
  const fuera=await fetchGnews(gnewsUrl('"'+q+'" Colombia when:21d','es'));
  if(yo===localVez) pinta(fuera,false);
}
/* --- Desmentidos (verificadores profesionales) --- */
const FACTCHECK=[
  {n:'Colombiacheck',d:'colombiacheck.com',loc:'es'},
  /* la ruta importa: con solo "lasillavacia.com" salían las noticias normales del
     medio bajo el rótulo de "Detector", que es su sección de chequeos y nada más */
  {n:'La Silla · Detector',d:'lasillavacia.com/detector-de-mentiras',loc:'es'},
  {n:'Maldita.es',d:'maldita.es',loc:'es'},
  {n:'Newtral',d:'newtral.es',loc:'es'},
  {n:'Chequeado',d:'chequeado.com',loc:'es'},
  {n:'AFP Factual',d:'factual.afp.com',loc:'es'},
  {n:'EFE Verifica',d:'verifica.efe.com',loc:'es'},
  {n:'Snopes',d:'snopes.com',loc:'en'},
  {n:'PolitiFact',d:'politifact.com',loc:'en'},
  {n:'Full Fact',d:'fullfact.org',loc:'en'},
];
/* un chequeo, y no el buscador ni la lista de etiquetas del verificador */
const chequeo=x=>!!(x.title=HISTORIAS.titularLimpio(x.title,{nombre:x.fc.n,sitio:x.fc.d,lang:x.fc.loc}));
async function buildDesmentidos(query){
  const out=$('#fcOut'); const q=(query||'').trim(); $('#btnFcRecent').hidden=!q;
  out.innerHTML='<div class="ai-loading">'+(q?('Buscando chequeos sobre «'+esc(q)+'»'):'Trayendo los últimos desmentidos')+'</div>';
  let all=[], sinPuente=false;
  /* Los últimos chequeos ya los trae el robot. Con una búsqueda se mira primero ahí:
     un rumor que está circulando hoy suele tener un chequeo de esta semana. */
  await cargarRobot();
  const porDominio=Object.fromEntries(FACTCHECK.map(fc=>[fc.d,fc]));
  const delRobot= (robotFresco() && ROBOT.desmentidos) ? ROBOT.desmentidos.filter(x=>porDominio[x.d]).map(x=>Object.assign({},x,{fc:porDominio[x.d]})).filter(chequeo) : [];
  const palabras=sinTildes(q).split(/\s+/).filter(p=>p.length>2);
  all= q ? delRobot.filter(x=>palabras.length&&palabras.every(p=>sinTildes(x.title).includes(p))) : delRobot;
  if(!all.length || q){
    const results=await mapLimit(FACTCHECK,5,async fc=>{
      const term=(q?('"'+q+'" '):'')+'site:'+fc.d+(q?' when:180d':' when:20d');
      try{ const arts=await fetchGnews(gnewsUrl(term,fc.loc)); if(arts.sinPuente) sinPuente=true; return arts.map(a=>Object.assign({},a,{fc})).filter(chequeo).slice(0,q?4:3); }catch(e){ sinPuente=true; return []; }
    });
    const ya=new Set(all.map(x=>x.title));
    all=all.concat(results.flat().filter(x=>x&&x.title&&!ya.has(x.title)));
  }
  all.sort((a,b)=>b.ts-a.ts);
  const verificadores='<a href="https://colombiacheck.com" target="_blank" rel="noopener">Colombiacheck</a>, <a href="https://maldita.es" target="_blank" rel="noopener">Maldita.es</a> o <a href="https://chequeado.com" target="_blank" rel="noopener">Chequeado</a>';
  /* Aquí una frase falsa hace daño de verdad: decirle a alguien que "no hay
     chequeos sobre esto" cuando Prisma no pudo preguntar es empujarlo a creer un
     rumor. Si no se pudo preguntar, se dice eso y nada más. */
  if(!all.length && sinPuente){
    out.innerHTML=vacio('<b>No pudimos preguntarles a los verificadores'+(q?(' por «'+esc(q)+'»'):'')+'.</b> Eso NO significa que no haya chequeos: '+(q?'entre los más recientes no hay ninguno con esas palabras, y para buscar en los anteriores ':'para llegar a ellos ')+'hace falta un intermediario que hoy no contesta. No des el rumor por cierto ni por falso, y búscalo directamente en '+verificadores+'.');
    return;
  }
  if(!all.length){ out.innerHTML=vacio(q?('No hay chequeos publicados sobre «'+esc(q)+'». Que nadie lo haya verificado no lo hace cierto ni falso: no lo reenvíes sin confirmar.'):'No pudimos traer los desmentidos ahora. Espera un momento y <button type="button" class="enlace">vuelve a intentarlo</button>.'); const b=out.querySelector('button'); if(b) b.addEventListener('click',()=>buildDesmentidos('')); return; }
  /* Los tres primeros salían en inglés, por ser los más nuevos: a quien busca un rumor
     de WhatsApp en español no le servían de nada ahí arriba */
  out.innerHTML='';
  const mio=ST.lang||'es', lenguas=[...new Set(all.map(x=>x.fc.loc))].sort((x,y)=>(y===mio)-(x===mio));
  lenguas.forEach((l,i)=>{
    out.appendChild(el('h3','arch-h',i||(!q&&l!==mio)?'En '+IDIOMAS[l]:q?'Chequeos sobre «'+esc(q)+'»':'Lo último de los verificadores'));
    const box=el('div','renglones'); all.filter(x=>x.fc.loc===l).slice(0,30).forEach(x=>box.appendChild(newsRow(x,esc(x.fc.n)))); out.appendChild(box);
  });
  if(q&&sinPuente) out.insertAdjacentHTML('beforeend','<p class="letra">Solo pudimos mirar los chequeos más recientes. Para los anteriores, busca directamente en '+verificadores+'.</p>');
}
/* --- Reportar (periodismo ciudadano + revisión con IA) --- */
function reportCard(r){
  const st=r.verif?(r.verif.nivel||'revisado por IA'):'sin verificar';
  const c=el('article','chan');
  c.innerHTML=`<header class="chan-h"><h3 class="nm">${esc(r.title)}</h3><p class="meta">${r.place?esc(r.place)+', ':''}${new Date(r.ts).toLocaleDateString('es-CO',{day:'numeric',month:'long',year:'numeric'})}. Reporte ciudadano, <b>${esc(st)}</b></p></header>
    <p class="hist cuerpo">${esc(r.body)}</p>
    ${r.verif?`<div class="ai-card">${mdToHtml(r.verif.texto)}</div><p class="letra">Es una revisión automática: no confirma los hechos, ayuda a verificarlos.</p>`:''}
    <p class="chan-links">${/^https?:/.test(r.link||'')?`<a href="${enlace(r.link)}" target="_blank" rel="noopener">La fuente que aportaste</a>`:''}<button type="button" class="enlace rep-share">Compartir</button>${!r.verif&&getKey()?'<button type="button" class="enlace rep-check">Revisar con IA</button>':''}<button type="button" class="enlace rep-del">Eliminar</button></p>`;
  c.querySelector('.rep-share').addEventListener('click',()=>shareArticle('[Reporte ciudadano, SIN VERIFICAR] '+r.title, r.link||location.href));
  const chk=c.querySelector('.rep-check'); if(chk) chk.addEventListener('click',()=>verifyReport(r));
  c.querySelector('.rep-del').addEventListener('click',()=>{ if(!confirm('¿Eliminar este reporte? No se puede recuperar.')) return; ST.reports=(ST.reports||[]).filter(x=>x.id!==r.id); save(); renderReports(); });
  return c;
}
function renderReports(){ const list=$('#repList'), h=$('#repListH'); const rs=ST.reports||[]; if(h)h.style.display=rs.length?'':'none'; if(list){ list.innerHTML=''; rs.forEach(r=>list.appendChild(reportCard(r))); } }
async function verifyReport(r){
  if(!getKey()){ toast('Pon tu clave de IA en Ajustes para revisar'); return; }
  const out=$('#repOut'); if(out) out.innerHTML='<div class="ai-loading">Revisando «'+esc(r.title)+'» y comparándolo con los titulares reales</div>';
  const ctx=balancedSample(1,40).map(a=>'- '+a.title).join('\n');
  const system='Eres un ASISTENTE de verificación periodística, prudente y honesto. NO confirmas ni declaras verdadero/falso un hecho: AYUDAS a verificar. Español claro. No difamas. Si el reporte acusa a una persona concreta sin pruebas, adviértelo con claridad.';
  const user='REPORTE CIUDADANO (sin verificar):\nTitular: '+r.title+'\nRelato: '+r.body+(r.place?('\nLugar: '+r.place):'')+(r.link?('\nFuente aportada: '+r.link):'\nFuente: ninguna')+'\n\nTITULARES REALES recientes (para contrastar):\n'+ctx+'\n\nHaz una REVISIÓN en secciones con estos títulos exactos en negrita:\n**Qué se puede comprobar** — afirmaciones verificables y cómo.\n**Señales de alerta** — falta de fuente, sensacionalismo, posible difamación, parecido a bulos; si no hay, dilo.\n**¿Coincide con lo que reportan los medios?** — usa SOLO los titulares dados; di si contradice, coincide o no aparece.\n**Plausibilidad** — una palabra (alta / media / baja / sin poder evaluar) y por qué; recuerda que sin fuente no se puede confirmar.\nSé breve y prudente.';
  try{ const t=await aiComplete(system,user,900);
    const nm=t.match(/plausibilidad[^\n]*?(alta|media|baja|sin poder evaluar)/i);
    r.verif={ texto:t, nivel:'IA: plausibilidad '+(nm?nm[1].toLowerCase():'revisada') }; save();
    if(out) out.innerHTML='<p class="note"><b>Revisión lista.</b> Está abajo, en «Mis reportes». Es una ayuda automática, no una confirmación.</p>';
    renderReports();
  }catch(e){ if(out) out.innerHTML='<div class="nokey"><p><b>No se pudo revisar.</b> '+esc(e.message)+'</p></div>'; }
}
async function submitReport(){
  const title=($('#repTitle').value||'').trim(), body=($('#repBody').value||'').trim();
  const place=($('#repPlace').value||'').trim(), link=($('#repLink').value||'').trim();
  if(!title||body.length<15){ toast('Escribe un titular y cuenta qué pasó con algo de detalle'); return; }
  const r={ id:'r'+Date.now(), title, body, place, link, ts:Date.now(), verif:null };
  ST.reports=ST.reports||[]; ST.reports.unshift(r); save();
  $('#repTitle').value=''; $('#repBody').value=''; $('#repPlace').value=''; $('#repLink').value=''; renderReports();
  if(!getKey()){ $('#repOut').innerHTML='<div class="nokey"><p><b>Guardado como «sin verificar».</b> Lo puedes compartir así: siempre sale con ese aviso. Para que una IA lo revise hace falta tu clave, que se pone en Ajustes.</p></div>'; return; }
  await verifyReport(r);
}
function initComunidad(){
  localChips(); renderReports();
  $('#localIdeas').addEventListener('click',e=>{ const b=e.target.closest('[data-pick]'); if(b){ $('#localQ').value=b.dataset.pick; buildLocal(b.dataset.pick); } });
  if((ST.lugares||[]).length) buildLocal(ST.lugares[0]); else if(FEED.length) pintarIdeasLocal(); else buildFeed().then(pintarIdeasLocal);
}
function selectComunidadSeg(s){
  $$('#comunidadSeg .segbtn').forEach(x=>x.classList.toggle('on',x.dataset.s===s)); asomar($('#comunidadSeg .on'));
  $$('#v-comunidad .seg-view').forEach(v=>v.classList.toggle('on',v.id==='c-'+s));
  if(s==='desmentidos' && !$('#fcOut').innerHTML.trim()) buildDesmentidos('');
  if(s==='agenda') buildAgenda();
}

/* ============================================================
   NAVEGACIÓN / TABS
   ============================================================ */
const loaded={};
let pestana='portada';
/* La dirección dice en qué pestaña estás (#canal, #envivo). Así funcionan los
   accesos directos del ícono, que prometían abrir el Canal y abrían la portada; y
   «atrás» vuelve siempre a la portada, sin desandar una por una las pestañas. */
function switchTab(v,desdeAtras){
  if(!$('#v-'+v)) v='portada';
  if(!desdeAtras&&v!==pestana){
    const url=v==='portada'?location.pathname+location.search:'#'+v;
    if(pestana==='portada') history.pushState({v},'',url); else history.replaceState({v},'',url);
  }
  pestana=v; document.body.classList.remove('con-menu'); $('#btnMas').setAttribute('aria-expanded','false');
  let fuera=false;
  $$('#tabs .tab').forEach(t=>{ const si=t.dataset.v===v; t.classList.toggle('on',si); if(si){ t.setAttribute('aria-current','page'); fuera=!t.classList.contains('fijo'); } else t.removeAttribute('aria-current'); });
  $('#btnMas').classList.toggle('on',fuera);            // en el teléfono, «Más» queda encendido si estás en algo de adentro
  $$('.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+v));
  document.body.classList.toggle('en-portada',v==='portada');
  window.scrollTo(0,0);
  if(v==='portada'&&mediosCambiados){ mediosCambiados=false; buildFeed(true); }
  if(v==='mundo'){ if(!FEED.length) buildFeed().then(verMapa); else verMapa(); }
  if(v!=='canal' && CANAL.on) pararCanal();   // salir del canal calla al reportero
  if(v!=='envivo') apagarTele();              // y salir de la televisión la apaga
  if(v==='canal'){ if(!loaded.canal){ loaded.canal=true; relojCanal(); setInterval(relojCanal,30000); } pintarPrevia(); }
  if(v==='envivo'&&!loaded.envivo){ loaded.envivo=true; buildEnVivo(); }
  if(v==='video'&&!loaded.video){ loaded.video=true; buildVideos(); }
  if(v==='shorts'&&!loaded.shorts){ loaded.shorts=true; buildShorts(); }
  if(v==='radio'&&!loaded.radio){ loaded.radio=true; buildRadio(); }
  if(v==='canales'&&!loaded.canales){ loaded.canales=true; buildChannels(); }
  if(v==='prisma'&&!($('#vocesQ').value||'').trim()) vocesSpectrum();
  if(v==='archivo'&&!loaded.archivo){ loaded.archivo=true; initArchivo(); }
  if(v==='comunidad'&&!loaded.comunidad){ loaded.comunidad=true; initComunidad(); }
}

/* ============================================================
   AJUSTES UI
   ============================================================ */
let mediosCambiados=false;
function syncSettingsUI(){
  $('#setLang').value=ST.lang; $('#setProxy').value=ST.proxy;
  $('#setWorker').value=ST.worker||'';
  $('#setAuto').classList.toggle('on',!!ST.auto); $('#setAuto').setAttribute('aria-checked',!!ST.auto);
  $('#fCat').value=ST.cat; $('#fReg').value=ST.reg; $('#fBias').value=ST.bias;
  // los medios que se pueden apagar
  const sp=$('#srcpick');
  if(!sp._built&&CATALOGO.length){ sp._built=true; sp.innerHTML='';
    CATALOGO.slice().sort((a,b)=>a.nombre.localeCompare(b.nombre)).forEach(o=>{ const l=el('label'); l.dataset.b=sinTildes(o.nombre+' '+o.pais); l.innerHTML=`<input type="checkbox" data-id="${o.id}"><i class="r ${biasClass(o)}"></i><span>${esc(o.nombre)}<small>${esc(o.pais)}</small></span>`; sp.appendChild(l); });
    sp.addEventListener('change',e=>{ const id=e.target.dataset.id; if(!id) return; ST.off=e.target.checked?ST.off.filter(x=>x!==id):[...new Set([...ST.off,id])]; mediosCambiados=true; save(); });
  }
  $$('#srcpick input').forEach(i=>{ i.checked=!ST.off.includes(i.dataset.id); });
}
function updateNet(){
  const on=navigator.onLine;
  $('#netchip').className='chip-net '+(on?'on':'off');
  // de cuándo son los titulares: el robot pasa varias veces al día, y su última vuelta se dice en vez de esconderla
  const edad=ROBOT?hace(ROBOT.t):'';
  $('#nettxt').textContent=(on?'':'Sin conexión. ')+(edad?'Titulares de '+edad:on?'Buscando titulares':'');
  $('#edadTel').textContent=on?edad:'Sin conexión';
}

/* ============================================================
   ARRANQUE
   ============================================================ */
function bind(){
  // pestañas
  $('#tabs').addEventListener('click',e=>{
    if(e.target.closest('#btnMas')){ const si=document.body.classList.toggle('con-menu'); $('#btnMas').setAttribute('aria-expanded',si); return; }
    const t=e.target.closest('.tab'); if(!t) return;
    // en el teléfono, tocar «Portada» estando en ella sube al principio
    if(t.dataset.v===pestana&&pestana==='portada'){ document.body.classList.remove('con-menu'); if(ancho()) $('#lista').scrollTop=0; else window.scrollTo({top:0,behavior:'smooth'}); return; }
    switchTab(t.dataset.v);
  });
  document.addEventListener('click',e=>{ if(document.body.classList.contains('con-menu')&&!e.target.closest('#tabs')){ document.body.classList.remove('con-menu'); $('#btnMas').setAttribute('aria-expanded','false'); } });
  window.addEventListener('popstate',()=>{
    const st=history.state||{};
    if(!st.ventana) closeModal(true);
    if(!st.leyendo) cerrarLectura(true);
    const v=location.hash.slice(1)||'portada'; if(v!==pestana) switchTab(v,true);
  });
  /* el nombre de un medio abre su ficha y la cinta guarda, estén donde estén: en
     Comparar y en el mapa los dos botones se veían y no hacían nada */
  document.addEventListener('click',e=>{
    const m=e.target.closest('[data-medio]'); if(m){ abrirMedio(m.dataset.medio); return; }
    const g=e.target.closest('[data-guardar]'); if(!g) return;
    const k=g.dataset.guardar, a=[$('#abierta')._a].concat(FEED,ST.saved||[]).find(x=>x&&x.link===k); if(a) toggleSave(a);
  });
  // canal
  $('#btnCanalOn').addEventListener('click',arrancarCanal);
  $('#btnCanalPausa').addEventListener('click',e=>{
    CANAL.pausado=!CANAL.pausado;
    e.currentTarget.textContent=CANAL.pausado?'Seguir':'Pausar';
    if(CANAL.pausado){ if('speechSynthesis' in window) speechSynthesis.cancel(); }
    else hablarLinea();
  });
  $('#btnCanalSalta').addEventListener('click',()=>{
    if(!CANAL.on) return;
    if('speechSynthesis' in window) speechSynthesis.cancel();
    CANAL.pausado=false; $('#btnCanalPausa').textContent='Pausar';
    siguienteBloque();
  });
  $('#btnCanalVoces').addEventListener('click',()=>{
    // Voces naturales gratis: no hace falta pagar IA ni claves, hace falta que el
    // SISTEMA tenga instaladas voces neuronales. Cada plataforma las regala.
    abrirVentana(`<div class="ficha">
      <h3>Cómo poner una voz natural, gratis</h3>
      <p>La voz no la pone Prisma, la pone tu aparato, y por eso no cuesta nada. Las que vienen de fábrica suenan a robot, pero Windows, iPhone y Android regalan otras mucho mejores. Se instalan una vez y sirven para todo.</p>
      <dl class="own-body">
        <div class="own-row"><dt>Microsoft Edge</dt><dd>Abre Prisma en Edge: ya trae voces naturales, sin instalar nada.</dd></div>
        <div class="own-row"><dt>Windows 11</dt><dd>Configuración, Accesibilidad, Narrador, «Agregar voces naturales». Descarga una en español y reinicia el navegador.</dd></div>
        <div class="own-row"><dt>iPhone y iPad</dt><dd>Ajustes, Accesibilidad, Contenido hablado, Voces, Español. Toca la nube para bajar la versión mejorada.</dd></div>
        <div class="own-row"><dt>Android</dt><dd>Ajustes, Accesibilidad, Texto a voz, motor de Google, «Instalar datos de voz», Español.</dd></div>
      </dl>
      <p>Prisma las detecta sola y las pone de primeras en la lista.</p>
    </div>`,'papel');
  });
  $('#canalVoz').addEventListener('change',()=>{
    if(!CANAL.on||CANAL.pausado) return;
    if('speechSynthesis' in window) speechSynthesis.cancel();   // se relee la línea con la voz nueva
    hablarLinea();
  });
  // en vivo
  $('#teleIdiomas').addEventListener('click',e=>{ const b=e.target.closest('[data-l]'); if(b){ teleIdioma=b.dataset.l; buildEnVivo(); } });
  // video
  $('#fVideo').addEventListener('change',e=>buildVideos(e.target.value||null));
  ['#fVideoLang','#fShortLang'].forEach(s=>$(s).addEventListener('change',e=>{ ST.videos=e.target.value; save(); if(loaded.video) buildVideos(); if(loaded.shorts) buildShorts(); }));
  // radio
  $('#fRadioPais').addEventListener('change',buildRadio);
  let rT; $('#qRadio').addEventListener('input',()=>{ clearTimeout(rT); rT=setTimeout(buildRadio,400); });
  // canales
  let cT; $('#qChan').addEventListener('input',()=>{ clearTimeout(cT); cT=setTimeout(buildChannels,220); });
  $('#fChanBias').addEventListener('change',buildChannels); $('#fChanSort').addEventListener('change',buildChannels);
  // prisma
  $('#prismaSeg').addEventListener('click',e=>{ const b=e.target.closest('.segbtn'); if(b) selectPrismaSeg(b.dataset.s); });
  $('#btnResumen').addEventListener('click',buildResumen);
  $('#btnVoces').addEventListener('click',vocesSpectrum);
  $('#btnVocesIA').addEventListener('click',buildVocesIA);
  $('#vocesQ').addEventListener('keydown',e=>{ if(e.key==='Enter') vocesSpectrum(); });
  $('#agendaTipo').addEventListener('change',buildAgenda);
  $('#agendaOnline').addEventListener('change',buildAgenda);
  // archivo
  $('#archivoSeg').addEventListener('click',e=>{ const b=e.target.closest('.segbtn'); if(b) selectArchivoSeg(b.dataset.s); });
  $('#btnHem').addEventListener('click',buildHemeroteca);
  $('#hemQ').addEventListener('keydown',e=>{ if(e.key==='Enter') buildHemeroteca(); });
  $('#btnDoc').addEventListener('click',buildDocs);
  $('#docQ').addEventListener('keydown',e=>{ if(e.key==='Enter') buildDocs(); });
  $('#btnDocFeat').addEventListener('click',()=>{ $('#docQ').value=''; renderFeaturedDocs(); });
  $('#btnWb').addEventListener('click',buildWayback);
  // comunidad
  $('#comunidadSeg').addEventListener('click',e=>{ const b=e.target.closest('.segbtn'); if(b) selectComunidadSeg(b.dataset.s); });
  $('#btnLocal').addEventListener('click',()=>buildLocal());
  $('#localQ').addEventListener('keydown',e=>{ if(e.key==='Enter') buildLocal(); });
  $('#localChips').addEventListener('click',e=>{ const del=e.target.closest('[data-del]'); if(del){ e.stopPropagation(); const i=+del.dataset.del; ST.lugares.splice(i,1); save(); localChips(); return; } const b=e.target.closest('[data-pick]'); if(b){ $('#localQ').value=b.dataset.pick; buildLocal(b.dataset.pick); } });
  $('#btnFc').addEventListener('click',()=>buildDesmentidos($('#fcQ').value));
  $('#fcQ').addEventListener('keydown',e=>{ if(e.key==='Enter') buildDesmentidos($('#fcQ').value); });
  $('#btnFcRecent').addEventListener('click',()=>{ $('#fcQ').value=''; buildDesmentidos(''); });
  $('#btnReport').addEventListener('click',submitReport);
  // ajustes
  $('#setLang').addEventListener('change',e=>{ ST.lang=e.target.value; save(); loaded.video=loaded.shorts=false; if(FEED.length){ armarHistorias(); PORTADA.escogida=false; pintarPortada(); } });   // el titular que da la cara es el del idioma del lector
  $('#setProxy').addEventListener('change',e=>{ ST.proxy=e.target.value; save(); toast('Intermediario cambiado'); });
  $('#btnSaveWorker').addEventListener('click',()=>{ ST.worker=($('#setWorker').value||'').trim(); save(); PROXY_WINNER=null; probeDone=null; Object.keys(memCache).forEach(k=>delete memCache[k]); toast(ST.worker?'Tu puente quedó guardado':'Puente quitado'); });
  $('#setAuto').addEventListener('click',()=>{ ST.auto=!ST.auto; save(); syncSettingsUI(); if(ST.auto){ traducirFilas(); traducirAbierta(true); } });
  $('#btnSaveKey').addEventListener('click',()=>{ setKey($('#setKey').value.trim()); toast($('#setKey').value.trim()?'Clave guardada en este aparato':'Clave borrada'); });
  $('#btnExport').addEventListener('click',exportData);
  $('#btnImport').addEventListener('click',importData);
  /* "Borrar mis datos" tiene que borrarlo TODO. Antes solo quitaba las
     preferencias (SK) y dejaba atrás la clave de IA, la copia de titulares y la
     memoria de por dónde entra cada medio. Alguien que pulsa este botón para
     dejar limpio un teléfono prestado se iba con su clave puesta. */
  $('#btnSrcTodos').addEventListener('click',()=>{ ST.off=[]; mediosCambiados=true; save(); syncSettingsUI(); toast('Todos los medios encendidos'); });
  $('#qSrc').addEventListener('input',e=>{ const q=sinTildes(e.target.value.trim()); $$('#srcpick label').forEach(l=>{ l.hidden=!!q&&!l.dataset.b.includes(q); }); });
  $('#btnClear').addEventListener('click',()=>{
    if(!confirm('¿Borrar TODO lo que Prisma guardó en este aparato?\n\nPreferencias, noticias guardadas, tus municipios, tus reportes, la copia de titulares y —si pusiste una— tu clave de IA.')) return;
    try{
      Object.keys(localStorage)
        .filter(k=>k===SK||k===KK||k===VK||k===RK||k.startsWith('nfeed_'))
        .forEach(k=>localStorage.removeItem(k));
    }catch(e){}
    ST={...defaults}; VIA={};
    if($('#setKey')) $('#setKey').value='';
    PORTADA.trad.clear(); PORTADA.solo=null; localChips(); renderReports();
    syncSettingsUI(); buildFeed(true);
    toast('Borrado: no queda nada de Prisma en este aparato');
  });
  // modal
  $('#modalX').addEventListener('click',closeModal); $('#modal').addEventListener('click',e=>{ if(e.target.id==='modal')closeModal(); });
  document.addEventListener('keydown',e=>{ if(e.key!=='Escape') return; if($('#modal').classList.contains('on')) closeModal(); else if(document.body.classList.contains('con-menu')) document.body.classList.remove('con-menu'); else cerrarLectura(); });
  // red
  window.addEventListener('online',updateNet); window.addEventListener('offline',updateNet);
}
function exportData(){
  const blob=new Blob([JSON.stringify({ST,ts:Date.now()},null,2)],{type:'application/json'});
  const a=el('a'); a.href=URL.createObjectURL(blob); a.download='prisma-respaldo.json'; a.click();
}
function importData(){
  const inp=el('input'); inp.type='file'; inp.accept='application/json';
  inp.onchange=()=>{ const f=inp.files[0]; if(!f)return; const r=new FileReader(); r.onload=()=>{ try{ const d=JSON.parse(r.result); if(d.ST){ ST=Object.assign({},defaults,d.ST); save(); syncSettingsUI(); buildFeed(true); localChips(); renderReports(); toast('Copia restaurada'); } }catch(e){ toast('Ese archivo no es una copia de Prisma'); } }; r.readAsText(f); };
  inp.click();
}
function clock(){ const d=new Date(); $('#clock').innerHTML=`<b>${d.toLocaleTimeString('es-CO',{hour:'numeric',minute:'2-digit'})}</b><span>${d.toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long'})}</span>`; updateNet(); }

let ultimaCarga=Date.now();
function init(){
  $('#yr').textContent=new Date().getFullYear();
  $('#chanCount').textContent=CATALOGO.length;
  clock(); setInterval(clock,30000);
  bind(); bindPortada();
  syncSettingsUI();
  document.body.classList.add('en-portada');
  // entrar por un acceso directo (#canal): por debajo queda la portada, para que «atrás» caiga ahí
  const v=location.hash.slice(1);
  if(v&&v!=='portada'&&$('#v-'+v)){ history.replaceState({v:'portada'},'',location.pathname+location.search); switchTab(v); }
  /* La copia para abrir sin internet se baja cuando ya hay portada: antes competía con los
     titulares por la misma señal. */
  const instalar=()=>{ if('serviceWorker' in navigator){ try{ navigator.serviceWorker.register('sw-prisma.js'); }catch(e){} } };
  Promise.race([buildFeed(),new Promise(r=>setTimeout(r,15000))]).then(instalar,instalar);
  setTimeout(loadEnVivo,1500);        // la lista de canales pesa poco: con ella lista, el muro abre de una
  // volver a la app después de un rato trae lo nuevo sin tener que tocar nada
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&Date.now()-ultimaCarga>20*60000){ ultimaCarga=Date.now(); buildFeed(); } });
}
async function boot(){
  try{ const r=await (pronto('catalogo')||fetch('catalogo.json',{cache:'no-cache'})); if(r&&r.ok){ const data=await r.json(); if(Array.isArray(data)&&data.length) CATALOGO=data; } }
  catch(e){ /* sin red y sin caché del SW: arrancamos con lo que haya */ }
  buildIndexes();
  init();
}
document.addEventListener('DOMContentLoaded',boot);
