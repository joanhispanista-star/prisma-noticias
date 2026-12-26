/* ============================================================
   PRISMA · la portada
   ============================================================
   La idea sale del ícono. Cada noticia tiene su ESPECTRO: una raya por cada
   medio que la cuenta, puesta donde queda ese medio entre la izquierda y la
   derecha. Se ve quién la trae y quién no antes de leer una sola palabra.

   Tres reglas, y mandan sobre cualquier arreglo que se le haga después:

   1. EL COLOR SOLO DICE DE QUÉ LADO ESTÁ UN MEDIO. Nada más va en azul ni en
      rojo: ni «en vivo», ni un error, ni un botón. El dorado es lo del lector
      (lo que escogió, lo que guardó).
   2. EL TAMAÑO DEL TITULAR SALE DE CONTAR cuántos medios lo traen. Aquí nadie
      escoge portada.
   3. LO QUE FALTA SE AFIRMA SOLO SI SE MIRÓ. Antes, con un filtro puesto, la app
      cargaba únicamente los medios de ese filtro y luego decía «la derecha no lo
      cubre»: era falso, no los había mirado. Las historias se arman siempre con
      TODOS los medios encendidos, y los filtros escogen entre las ya armadas.

   Este archivo se carga antes que app.js y usa sus piezas ($, byId, FEED, ST…)
   solo dentro de funciones, cuando ya existen.
   ============================================================ */
"use strict";

const LADOS=['izq','centro','der','estatal'];
const LADO={izq:'Izquierda',centro:'Centro',der:'Derecha',estatal:'Estatales'};
const IDIOMAS={es:'español',en:'inglés',pt:'portugués',fr:'francés',de:'alemán',it:'italiano'};

const PORTADA={
  historias:[],             // todas, ya ordenadas; los filtros escogen de aquí
  deEnlace:new Map(),       // enlace de un titular → la historia a la que pertenece
  con:new Set(),            // medios encendidos que trajeron al menos un titular
  vista:'historias',        // historias | titulares | guardados
  lista:[], puestas:0,      // lo que toca pintar y cuánto va pintado
  abierta:null,             // enlace del titular que se está leyendo
  escogida:false,           // ¿lo abrió el lector, o se abrió solo al llegar?
  solo:null,                // «ver solo lo de este medio»
  trad:new Map()            // lo ya traducido en esta visita
};
const POR_TANDA=24;

/* ---------- piezas cortas ---------- */
const ancho=()=>matchMedia('(min-width:1024px)').matches;
const sinMovimiento=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const YA_MIRADO=new Map();      // el idioma de cada titular se mira una vez: la portada lo pregunta muchas
const idiomaDe=a=>{ let l=YA_MIRADO.get(a.title); if(l===undefined){ const o=byId[a.outlet]; YA_MIRADO.set(a.title,l=HISTORIAS.idioma(a.title,((o&&o.lang)||'').slice(0,2))); } return l; };
const otroIdioma=a=>{ const l=idiomaDe(a); return !!l && l!==(ST.lang||'es'); };

/* ============================================================
   EL ESPECTRO
   ============================================================ */
/* Dónde va cada raya. Dos medios con la misma clasificación caerían uno encima
   del otro y se contarían como uno solo; aquí se separan lo mínimo, sin cambiar
   su orden (regresión isotónica: el menor movimiento total que deja a cada uno a
   un paso de su vecino). */
function repartir(puestos,paso,min,max){
  const n=puestos.length; if(!n) return [];
  const g=[];
  puestos.forEach((p,i)=>{
    g.push({s:p-i*paso,n:1});
    while(g.length>1){
      const u=g[g.length-1], v=g[g.length-2];
      if(v.s/v.n<=u.s/u.n) break;
      v.s+=u.s; v.n+=u.n; g.pop();
    }
  });
  const x=[]; g.forEach(b=>{ for(let k=0;k<b.n;k++) x.push(b.s/b.n+x.length*paso); });
  for(let i=0;i<n;i++) x[i]=Math.max(x[i],min+i*paso);            // que ninguna se salga por la izquierda
  for(let i=n-1;i>=0;i--) x[i]=Math.min(x[i],max-(n-1-i)*paso);   // ni por la derecha
  return x;
}
/* El eje político ocupa del 0 al 84 %. Los medios estatales van en su propio
   rincón: un medio del gobierno chino o ruso no está «a la izquierda» ni «a la
   derecha», responde a quien le paga. */
const EJE=84, RINCON=95;
function rayas(ids,paso){
  const eje=[], est=[];
  ids.forEach(id=>{ const o=byId[id]; if(o) (storyBucket(o)==='estatal'?est:eje).push(o); });
  const orden=(x,y)=>(x.sesgo_num||0)-(y.sesgo_num||0)||x.nombre.localeCompare(y.nombre);
  eje.sort(orden); est.sort(orden);
  const xe=repartir(eje.map(o=>1+((o.sesgo_num||0)+3)/6*(EJE-2)), Math.min(paso,(EJE-2)/Math.max(1,eje.length-1)), 1, EJE-1);
  const xs=repartir(est.map(()=>RINCON), Math.min(paso,8/Math.max(1,est.length-1)), 91, 99);
  return eje.map((o,i)=>({o,x:xe[i]})).concat(est.map((o,i)=>({o,x:xs[i]})));
}
function cuentaLados(ids){
  const n={izq:0,centro:0,der:0,estatal:0};
  ids.forEach(id=>{ const o=byId[id]; if(o) n[storyBucket(o)]++; });
  return n;
}
/* lo mismo que se ve, dicho en palabras para quien usa lector de pantalla */
function fraseLados(n){
  const p=[]; if(n.izq) p.push(n.izq+' de izquierda'); if(n.centro) p.push(n.centro+' de centro');
  if(n.der) p.push(n.der+' de derecha'); if(n.estatal) p.push(plural(n.estatal,'estatal','estatales'));
  return p.length<2 ? p.join('') : p.slice(0,-1).join(', ')+' y '+p[p.length-1];
}
function espectroHtml(ids,{paso=1.7,grande=false,destacar=null}={}){
  const r=rayas(ids,paso).map(({o,x})=>
    `<i class="r ${biasClass(o)}${destacar===o.id?' yo':''}" data-o="${o.id}" style="left:${x.toFixed(2)}%"></i>`).join('');
  return `<div class="esp${grande?' grande':''}${destacar&&ids.length>1?' con-yo':''}" role="img" aria-label="Quién lo cuenta: ${esc(fraseLados(cuentaLados(ids)))}">${r}</div>`;
}
function ejeHtml(n){
  const t=(k,c)=>`<span${c?` class="${c}"`:''}>${k==='estatal'?'Estatal':LADO[k]} <b>${n[k]}</b></span>`;
  return `<div class="eje">${t('izq')}${t('centro')}${t('der')}${t('estatal','eje-e')}</div>`;
}

/* ============================================================
   LAS HISTORIAS
   ============================================================ */
/* El titular que da la cara por el grupo: entre los cuatro más parecidos a lo que
   dicen todos (y en el idioma del lector, si lo hay), el que se lee mejor. Es la
   misma cuenta que usa el Canal: mide mayúsculas y separadores, no el tema. En la
   prensa mexicana «EU» es Estados Unidos y en el resto del mundo es la Unión Europea:
   ese titular no puede ir solo en la portada si hay otro. */
const confunde=a=>/\bEU\b/.test(a.title)&&(byId[a.outlet]||{}).pais==='México';
function representante(items){
  const mios=items.filter(a=>!otroIdioma(a));
  return (mios.length?mios:items).slice(0,4)
    .map((a,i)=>({a,p:penalizacionLectura(a.title)+i*.6+(confunde(a)?5:0)}))
    .sort((x,y)=>x.p-y.p)[0].a;
}
function temaDe(items){
  const n={}; let t='mundo';
  items.forEach(a=>{ const o=byId[a.outlet]; if(o){ const c=catOf(a,o); n[c]=(n[c]||0)+1; if(n[c]>(n[t]||0)) t=c; } });
  return t;
}
function armarHistorias(){
  PORTADA.con=new Set(FEED.map(a=>a.outlet));
  const H=HISTORIAS.agrupar(FEED,Date.now()).map(puntuarHistoria).filter(Boolean);
  H.forEach(h=>{ h.rep=representante(h.items); h.id=h.rep.link; h.tema=temaDe(h.items); });
  H.sort((x,y)=>y.puntos-x.puntos||(x.id<y.id?-1:1));
  PORTADA.historias=H; PORTADA.deEnlace=new Map();
  H.forEach(h=>h.items.forEach(a=>PORTADA.deEnlace.set(a.link,h)));
  return H;
}
/* El hueco. Decir «la derecha no lo cuenta» es casi una acusación, así que solo se
   dice cuando se puede sostener: lo traen cinco medios o más, ninguno es de ese
   lado, y en esos mismos países Prisma leyó por lo menos tres que sí lo son. A la
   noticia de un pueblo que traen tres diarios de la región no le falta nadie. */
function loQueFalta(h){
  if(h.ids.length<5) return [];
  return ['izq','der'].filter(l=>!h.lados.has(l)).map(lado=>({lado,
    hay:[...PORTADA.con].filter(id=>{ const o=byId[id]; return o&&h.paises.has(o.pais)&&storyBucket(o)===lado; }).length
  })).filter(f=>f.hay>=3);
}
const deLado={izq:'izquierda',der:'derecha'};
function textoFalta(f){
  return 'Prisma leyó '+plural(f.hay,'medio','medios')+' de '+deLado[f.lado]+' en esos países'+
    (ST.off.length?', contando los que tienes encendidos,':'')+' y ninguno lo trae entre sus últimos titulares.';
}
const cuantos=h=>plural(h.ids.length,'medio','medios')+' de '+plural(h.paises.size,'país','países');

/* ---------- filtros ---------- */
const enRegion=(o,r)=>r==='todas'||o.region===r||(r==='Latinoamérica'&&o.region==='Colombia');
const palabrasBuscadas=()=>{ const q=$('#q'); return sinTildes(q?q.value:'').split(/\s+/).filter(Boolean); };
/* todas las palabras, en cualquier orden y sin importar las tildes: antes
   «bogota» no encontraba «Bogotá» */
function cuadra(a,palabras){
  if(!palabras.length) return true;
  if(a._b==null){ const o=byId[a.outlet]; a._b=sinTildes(a.title+' '+(a.desc||'')+' '+(o?o.nombre+' '+o.pais:'')); }
  return palabras.every(p=>a._b.includes(p));
}
function matchesFilters(a){
  const o=byId[a.outlet]; if(!o) return false;
  if(PORTADA.solo && PORTADA.solo!==o.id) return false;
  if(!enRegion(o,ST.reg)) return false;
  if(ST.bias!=='all' && biasClass(o)!==ST.bias) return false;
  if(ST.cat!=='todas' && catOf(a,o)!==ST.cat) return false;
  return cuadra(a,palabrasBuscadas());
}
function historiasFiltradas(){
  const q=palabrasBuscadas(), todoLado=ST.reg==='todas'&&ST.bias==='all'&&!PORTADA.solo;
  return PORTADA.historias.filter(h=>
    (ST.cat==='todas'||h.tema===ST.cat) &&
    (todoLado||h.ids.some(id=>{ const o=byId[id]; return enRegion(o,ST.reg)&&(ST.bias==='all'||biasClass(o)===ST.bias)&&(!PORTADA.solo||PORTADA.solo===id); })) &&
    (!q.length||h.items.some(a=>cuadra(a,q))));
}
const hayFiltros=()=>ST.cat!=='todas'||ST.reg!=='todas'||ST.bias!=='all'||!!PORTADA.solo||palabrasBuscadas().length>0;
function quitarFiltros(){
  ST.cat='todas'; ST.reg='todas'; ST.bias='all'; PORTADA.solo=null; $('#q').value='';
  save(); syncSettingsUI(); pintarLista();
}

/* ============================================================
   LA LISTA
   ============================================================ */
/* Fotos que vienen de otros sitios: unas ya no existen, otras miden 90 px. Se
   prueban en orden hasta que una sirva; si ninguna llega al tamaño pedido se
   queda la más grande, y si ninguna carga, el hueco se quita del todo. */
function ponerFoto(img,candidatas,minimo,alListo){
  let i=0, mejor=null, quieta=false;
  const listo=a=>{ quieta=true; if(alListo) alListo(a); };
  const sigue=()=>{
    if(i<candidatas.length){ img.src=candidatas[i++].img; return; }
    if(mejor&&img.src!==mejor.a.img){ quieta=true; img.src=mejor.a.img; if(alListo) alListo(mejor.a); return; }
    if(mejor){ listo(mejor.a); return; }
    if(alListo) alListo(null); img.remove();
  };
  img.referrerPolicy='no-referrer'; img.alt=''; img.decoding='async';
  img.onerror=()=>{ if(!quieta) sigue(); else img.remove(); };
  img.onload=()=>{
    if(quieta) return;
    const a=candidatas[i-1], w=img.naturalWidth;
    if(w<40){ sigue(); return; }                        // un píxel de contar visitas no es una foto
    if(!mejor||w>mejor.w) mejor={a,w};
    if(w>=minimo) listo(a); else sigue();
  };
  sigue();
}
// de cada foto se pide primero la versión del tamaño en que se va a ver; la original queda de respaldo
const enChico=(l,ancho)=>l.flatMap(a=>{ const u=HISTORIAS.fotoChica(a.img,ancho); return u===a.img?[a]:[{...a,img:u},a]; });
const conFoto=(rep,items)=>[rep,...items.filter(a=>a!==rep)].filter(a=>/^https?:/.test(a.img||''));
function fotoFila(candidatas,minimo){
  if(!candidatas.length) return null;
  const m=el('span','fila-f'), img=el('img'); img.loading='lazy'; m.appendChild(img);
  ponerFoto(img,enChico(candidatas.slice(0,6),minimo>400?900:400),minimo,a=>{ if(!a) m.remove(); });
  return m;
}
/* cuántos medios lo cuentan → a qué tamaño va el titular */
const tamano=n=>n>=15?26:n>=10?23:n>=7?21:n>=5?19:n>=3?17.5:16;
function fila(clave,titulo,lang,px,alAbrir){
  const f=el('article','fila'); f.dataset.id=clave; f.style.setProperty('--t',px+'px');
  const cab=el('div','fila-a'), h=el('h3','fila-t'), b=el('button'); b.type='button'; b.textContent=titulo; if(lang) b.lang=lang;
  b.addEventListener('click',()=>alAbrir()); h.appendChild(b); cab.appendChild(h); f.appendChild(cab);
  return f;
}
function filaHistoria(h,primera){
  const f=fila(h.id,tituloDe(h.rep),idiomaMostrado(h.rep),tamano(h.ids.length),()=>abrirHistoria(h,true));
  const foto=fotoFila(conFoto(h.rep,h.items),primera?480:120); if(foto) f.firstChild.appendChild(foto);
  if(primera) f.classList.add('primera');
  const falta=loQueFalta(h);
  f.insertAdjacentHTML('beforeend',espectroHtml(h.ids)+
    `<p class="fila-m">${cuantos(h)}, ${hora(h.reciente)}${falta.length?`. <b>${falta.length>1?'Solo lo trae el centro':'Falta la '+deLado[falta[0].lado]}</b>`:''}</p>`);
  f._a=h.rep;
  return f;
}
function filaTitular(a){
  const o=byId[a.outlet]; if(!o) return null;
  const h=PORTADA.deEnlace.get(a.link);
  const f=fila(a.link,tituloDe(a),idiomaMostrado(a),16,()=>abrirTitular(a,true));
  const foto=fotoFila(conFoto(a,[]),60); if(foto) f.firstChild.appendChild(foto);
  f.insertAdjacentHTML('beforeend',(h?espectroHtml(h.ids,{destacar:o.id}):'')+
    `<p class="fila-m"><i class="r ${biasClass(o)}"></i><span class="fila-o">${esc(o.nombre)}</span>, ${esc(o.pais)}${a.ts?', '+hora(a.ts):''}${h?`. Lo cuentan ${h.ids.length} medios`:''}</p>`);
  f._a=a;
  return f;
}
function pintarLista(){
  const feed=$('#feed'); if(!feed) return;
  $$('#viewSeg .segbtn').forEach(b=>{ const si=b.dataset.view===PORTADA.vista; b.classList.toggle('on',si); b.setAttribute('aria-pressed',si); });
  const hint=$('#viewHint');
  hint.textContent={
    historias:'Cada raya es un medio, puesta según su lado. El tamaño del titular sale de cuántos lo cuentan: aquí nadie escoge.',
    titulares:'Todo lo que va llegando, de lo más nuevo a lo más viejo. Con las rayas, los que otros medios también cuentan.',
    guardados:'Lo que guardaste. Está solo en este aparato.'}[PORTADA.vista];
  pintarChipSolo(); pintarBotonMundo();
  feed.innerHTML=''; PORTADA.puestas=0;
  if(PORTADA.vista==='guardados') PORTADA.lista=(ST.saved||[]).filter(a=>byId[a.outlet]);
  else if(PORTADA.vista==='titulares'){
    /* un cable de agencia sale igual, palabra por palabra, en varios medios: en la
       historia cada uno cuenta; en una lista por hora sería el mismo renglón repetido */
    const vistos=new Set();
    PORTADA.lista=FEED.filter(a=>{ if(!matchesFilters(a)) return false; const k=a.title.toLowerCase(); if(vistos.has(k)) return false; vistos.add(k); return true; });
  }
  else PORTADA.lista=historiasFiltradas();
  if(!PORTADA.lista.length){ feed.appendChild(listaVacia()); $('#loadmore').style.display='none'; return; }
  renderMore();
}
function renderMore(){
  const feed=$('#feed'), h=PORTADA.vista==='historias';
  const tanda=PORTADA.lista.slice(PORTADA.puestas,PORTADA.puestas+POR_TANDA);
  tanda.forEach((x,i)=>{ const f=h?filaHistoria(x,PORTADA.puestas+i===0):filaTitular(x); if(f) feed.appendChild(f); });
  PORTADA.puestas+=tanda.length;
  const quedan=PORTADA.puestas<PORTADA.lista.length;
  $('#loadmore').style.display=quedan?'':'none';
  if(!quedan&&h){
    const p=el('p','fin-lista','Hasta aquí lo que cuentan dos medios o más. Lo que trae uno solo está en ');
    const b=el('button','enlace','Lo último'); b.type='button'; b.addEventListener('click',()=>verVista('titulares')); p.appendChild(b); p.append('.');
    feed.appendChild(p);
  }
  marcarFila(); traducirFilas();
}
function listaVacia(){
  const d=el('div','empty'), p=el('p'); d.appendChild(p);
  const boton=(t,f)=>{ const b=el('button','btn btn-ghost btn-sm',t); b.type='button'; b.addEventListener('click',f); d.appendChild(b); };
  if(PORTADA.vista==='guardados'){ p.textContent='Todavía no has guardado nada. Abre una noticia y toca «Guardar»: queda aquí para leerla después.'; return d; }
  if(!FEED.length){ p.textContent='No pudimos traer los titulares. Revisa tu conexión y vuelve a intentarlo.'; boton('Volver a intentar',()=>buildFeed()); return d; }
  if(PORTADA.vista==='historias'){
    const n=FEED.filter(matchesFilters).length;
    if(n){ p.textContent='Con esos filtros no hay ninguna historia que cuenten dos medios o más, pero sí '+plural(n,'titular suelto','titulares sueltos')+'.'; boton('Verlos en Lo último',()=>verVista('titulares')); }
    else p.textContent='No hay titulares con esos filtros.';
  } else p.textContent='No hay titulares con esos filtros.';
  if(hayFiltros()) boton('Quitar los filtros',quitarFiltros);
  return d;
}
function verVista(v){ PORTADA.vista=v; pintarLista(); const l=$('#lista'); if(ancho()) l.scrollTop=0; else window.scrollTo(0,0); }
function pintarChipSolo(){
  const c=$('#chipSolo'); if(!c) return;
  const o=PORTADA.solo&&byId[PORTADA.solo]; c.hidden=!o; if(!o) return;
  c.innerHTML=`<span>Solo lo de <b>${esc(o.nombre)}</b></span><button type="button" class="enlace">Ver todos</button>`;
  c.querySelector('button').addEventListener('click',()=>{ PORTADA.solo=null; pintarLista(); });
}
/* antes esto apagaba los otros 220 medios en Ajustes y borraba lo que el lector
   tuviera escogido; ahora es un filtro que se quita con un toque */
function verSolo(id){
  PORTADA.solo=id; ST.cat='todas'; ST.reg='todas'; ST.bias='all'; $('#q').value=''; save(); syncSettingsUI();
  closeModal(); switchTab('portada'); if(!ancho()) cerrarLectura(true); verVista('titulares');
}
function pintarBotonMundo(){
  const b=$('#btnWorld'), q=($('#q').value||'').trim(); if(!b) return;
  b.hidden=q.length<3; if(!b.hidden) b.textContent='Buscar «'+q+'» en otros medios del mundo';
}
function marcarFila(){
  $$('#feed .fila').forEach(f=>{ const si=!!PORTADA.abierta&&f.dataset.id===PORTADA.abierta; f.classList.toggle('aqui',si); const b=f.querySelector('.fila-t button'); if(b){ if(si) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current'); } });
}
function esqueletoLista(){
  const feed=$('#feed'); if(feed.querySelector('.sk')) return;            // la página ya trae el suyo desde el primer instante
  feed.innerHTML='';
  for(let i=0;i<7;i++) feed.appendChild(el('div','sk','<div class="l"></div><div class="l s"></div><div class="l r"></div>'));
}

/* ============================================================
   LA HISTORIA ABIERTA
   ============================================================ */
const botonMedio=o=>`<button type="button" class="medio" data-medio="${o.id}"><i class="r ${biasClass(o)}"></i>${esc(o.nombre)}</button>`;
function botonGuardar(a,texto){
  const si=isSaved(a.link);
  return `<button type="button" class="ico guardar${si?' on':''}" data-guardar="${enlace(a.link)}" aria-pressed="${si}">${ico('guardar')}<span class="${texto?'':'oculto'}">${si?'Guardada':'Guardar'}</span></button>`;
}
/* los titulares de una historia, en columnas por lado: cada quien con sus palabras */
function ladosHtml(items,{falta=[],tope=0}={}){
  const por={izq:[],centro:[],der:[],estatal:[]}, medios=new Map();
  items.forEach(a=>{ const o=byId[a.outlet]; if(!o) return;
    let m=medios.get(o.id); if(!m){ medios.set(o.id,m={o,t:[]}); por[storyBucket(o)].push(m); } m.t.push(a); });
  // primero los que están en el idioma del lector y, entre ellos, lo más reciente
  LADOS.forEach(l=>por[l].sort((x,y)=>otroIdioma(x.t[0])-otroIdioma(y.t[0])||(y.t[0].ts||0)-(x.t[0].ts||0)));
  const titular=a=>`<a href="${enlace(a.link)}" target="_blank" rel="noopener" data-t="${esc(a.title)}" lang="${idiomaMostrado(a)}">${esc(tituloDe(a))}</a>`;
  const ver=({o,t})=>`<article class="ver" data-o="${o.id}"><h4>${titular(t[0])}</h4>${t.length>1?`<ul>${t.slice(1,4).map(a=>`<li>${titular(a)}</li>`).join('')}</ul>`:''}
      <p>${botonMedio(o)}<span class="ver-d">${esc(o.pais)}${t[0].ts?', '+hora(t[0].ts):''}</span>${botonGuardar(t[0])}</p></article>`;
  const col=l=>{
    const m=por[l], f=falta.find(x=>x.lado===l);
    if(!m.length&&l==='estatal') return '';
    const dentro=m.length ? (tope?m.slice(0,tope):m).map(ver).join('')+(tope&&m.length>tope?`<p class="letra">Y ${plural(m.length-tope,'medio más','medios más')} de este lado.</p>`:'')
      : `<p class="hueco">${f?'<b>Nadie de este lado.</b> '+textoFalta(f):'Ningún medio de este lado, por ahora.'}</p>`;
    return `<section class="lado ${l}"><h3><i class="r ${l}"></i>${LADO[l]}<b>${m.length}</b></h3><div class="lado-c">${dentro}</div></section>`;
  };
  return `<div class="lados${por.estatal.length?' con-est':''}">${LADOS.map(col).join('')}</div>`;
}
function abrirHistoria(h,porLector,titular){ pintarAbierta(titular||h.rep,h,porLector); }
function abrirTitular(a,porLector){ pintarAbierta(a,PORTADA.deEnlace.get(a.link)||null,porLector); }
function pintarAbierta(a,h,porLector){
  const o=byId[a.outlet], c=$('#abierta'); if(!o||!c) return;
  const antes={}; $$('.esp.grande .r',c).forEach(r=>{ antes[r.dataset.o]=r.style.left; });   // de dónde salen las rayas
  PORTADA.abierta=a.link; if(porLector) PORTADA.escogida=true;
  c._a=a; c._h=h;
  const ids=h?h.ids:[o.id], items=h?h.items:[a], falta=h?loQueFalta(h):[];
  const resumen=HISTORIAS.resumen(a.desc,a.title), sirve=resumen.length>40&&sinTildes(resumen).slice(0,40)!==sinTildes(a.title).slice(0,40);
  const otros=items.some(otroIdioma);
  let cuenta;
  if(h){
    const u=h.items.reduce((m,x)=>(x.ts||0)>(m.ts||0)?x:m,h.items[0]);
    cuenta=`<b>${cuantos(h)}</b> lo cuentan. El titular más reciente es de ${esc(byId[u.outlet].nombre)}, ${hora(u.ts)}.`+
      (falta.length?` <b>${falta.length>1?'Ni la izquierda ni la derecha lo traen.':'Falta la '+deLado[falta[0].lado]+'.'}</b>`:'');
  } else cuenta=`Por ahora solo lo cuenta <b>${esc(o.nombre)}</b>, entre los ${PORTADA.con.size||1} medios que Prisma leyó.`;
  c.innerHTML=`<div class="ab-n">
      <div class="ab-barra">
        <button type="button" class="ico ab-volver" data-volver>${ico('volver')}<span>Volver</span></button>
        ${otros?`<button type="button" class="ico" data-traducir>${ico('traducir')}<span>Traducir</span></button>`:''}
        ${botonGuardar(a,true)}
        <button type="button" class="ico compartir" data-compartir>${ico('compartir')}<span>Compartir</span></button>
      </div>
      <div class="ab-cab">
        <div class="ab-txt">
          <h2 class="ab-t" data-t="${esc(a.title)}" lang="${idiomaMostrado(a)}">${esc(tituloDe(a))}</h2>
          ${sirve?`<p class="ab-x" lang="${idiomaDe(a)}">${esc(resumen)}</p>`:''}
          <p class="ab-de"><a class="btn btn-claro" href="${enlace(a.link)}" target="_blank" rel="noopener">Leer en ${esc(o.nombre)}</a><span>${esc(o.pais)}${a.ts?', '+hora(a.ts):''}</span></p>
        </div>
        <figure class="ab-foto" hidden><img><figcaption></figcaption></figure>
      </div>
      <div class="ab-esp">${espectroHtml(ids,{paso:1.55,grande:true})}<span class="esp-q" hidden></span></div>
      ${ejeHtml(cuentaLados(ids))}
      <p class="ab-cuenta">${cuenta}</p>
    </div>
    ${h?ladosHtml(items,{falta}):`<div class="ab-ficha"><h3 class="arch-h">Quién lo cuenta</h3></div>`}
    <p class="letra ab-letra">${h?'Los titulares se juntan comparando palabras, y a veces esa cuenta se equivoca. El orden de la portada sale de cuántos medios traen cada historia, de cuántos países y de cuántos lados, con más peso para lo reciente.':'Prisma mira los últimos titulares de cada medio, no todo lo que publica.'}</p>`;
  if(!h) c.querySelector('.ab-ficha').appendChild(channelCard(o,true));
  const fig=c.querySelector('.ab-foto'), fotos=conFoto(a,items);
  if(fotos.length) ponerFoto(fig.querySelector('img'),enChico(fotos.slice(0,8),900),420,x=>{ if(!x){ fig.remove(); return; } fig.hidden=false; fig.querySelector('figcaption').textContent='Foto: '+byId[x.outlet].nombre; });
  else fig.remove();
  moverRayas(c,antes);
  marcarFila();
  c.scrollTop=0;
  if(porLector&&!ancho()) abrirLectura();
  if(ST.auto&&otros) traducirAbierta(true);
}
/* El único movimiento de la portada: al cambiar de historia, cada medio se corre a
   su puesto nuevo y los que llegan crecen. Así se ve quién sigue y quién no. */
function moverRayas(c,antes){
  if(sinMovimiento()||!Element.prototype.animate) return;
  $$('.esp.grande .r',c).forEach((r,i)=>{
    const de=antes[r.dataset.o];
    if(de) r.animate([{left:de},{left:r.style.left}],{duration:460,easing:'cubic-bezier(.2,.75,.2,1)'});
    else r.animate([{transform:'scaleY(0)'},{transform:'scaleY(1)'}],{duration:340,delay:Math.min(i*14,220),easing:'cubic-bezier(.2,.75,.2,1)',fill:'backwards'});
  });
}
/* en el teléfono la historia ocupa la pantalla entera, y el botón de atrás del
   aparato vuelve a la lista en vez de sacar de la app */
function abrirLectura(){
  if(document.body.classList.contains('leyendo')) return;
  PORTADA.volverA=window.scrollY;
  document.body.classList.add('leyendo');
  history.pushState({v:'portada',leyendo:true},'');
  $('#abierta').focus({preventScroll:true});
}
function cerrarLectura(sinHistorial){
  if(!document.body.classList.contains('leyendo')) return;
  document.body.classList.remove('leyendo');
  if(!sinHistorial&&history.state&&history.state.leyendo) history.back();
  window.scrollTo(0,PORTADA.volverA||0);
  const b=$('#feed .fila.aqui .fila-t button'); if(b) b.focus({preventScroll:true});
}
/* pasar por una raya dice de quién es y enciende su titular; tocarla lleva a él */
function senalarRaya(id){
  const c=$('#abierta'), q=c.querySelector('.esp-q');
  $$('.ver.senal',c).forEach(v=>v.classList.remove('senal'));
  $$('.esp.grande .r.senal',c).forEach(r=>r.classList.remove('senal'));
  const r=id&&c.querySelector('.esp.grande .r[data-o="'+id+'"]');
  if(!q) return null;
  if(!r){ q.hidden=true; return null; }
  r.classList.add('senal'); const o=byId[id], x=parseFloat(r.style.left);
  q.hidden=false; q.textContent=o.nombre+', '+o.pais; q.style.left=x+'%'; q.style.transform='translateX(-'+x+'%)';
  const v=c.querySelector('.ver[data-o="'+id+'"]'); if(v) v.classList.add('senal');
  return v;
}
function rayaCerca(e){
  const esp=e.target.closest('.esp.grande'); if(!esp) return null;
  const b=esp.getBoundingClientRect(), x=(e.clientX-b.left)/b.width*100; let m=null, d=6;
  esp.querySelectorAll('.r').forEach(r=>{ const k=Math.abs(parseFloat(r.style.left)-x); if(k<d){ d=k; m=r.dataset.o; } });
  return m;
}

/* ---------- traducir ---------- */
const claveTrad=a=>(ST.lang||'es')+'|'+a.title;
/* las comillas rectas de los titulares, como se imprimen. Solo si vienen en pareja: una
   suelta puede ser la de una medida */
const comillas=t=>(t.match(/"/g)||[]).length%2?t:t.replace(/"([^"]*)"/g,'“$1”');
const tituloDe=a=>comillas(PORTADA.trad.get(claveTrad(a))||a.title);
const idiomaMostrado=a=>PORTADA.trad.has(claveTrad(a))?(ST.lang||'es'):idiomaDe(a);
async function traducirTitular(a){
  const k=claveTrad(a); if(PORTADA.trad.has(k)) return true;
  const t=await translate(a.title,ST.lang); if(!t||t===a.title) return false;
  PORTADA.trad.set(k,t); return true;
}
async function traducirAbierta(callado){
  const c=$('#abierta'), b=c.querySelector('[data-traducir]'), a=c._a, h=c._h; if(!a) return;
  const todos=(h?h.items:[a]).filter(otroIdioma);
  if(b&&b.dataset.hecho){ todos.forEach(x=>PORTADA.trad.delete(claveTrad(x))); pintarAbierta(a,h,false); return; }
  if(b){ b.disabled=true; b.querySelector('span').textContent='Traduciendo'; }
  const r=await mapLimit(todos,4,traducirTitular);
  if(c._a!==a) return;                                     // el lector ya abrió otra
  if(!r.some(Boolean)){ if(b){ b.disabled=false; b.querySelector('span').textContent='Traducir'; } if(!callado) toast('El traductor no contestó. Prueba otra vez en un momento.'); return; }
  const porTitulo=new Map(todos.map(x=>[x.title,x]));
  $$('[data-t]',c).forEach(n=>{ const x=porTitulo.get(n.dataset.t); if(x){ n.textContent=tituloDe(x); n.lang=idiomaMostrado(x); } });
  if(b){ b.disabled=false; b.dataset.hecho='1'; b.querySelector('span').textContent='Ver los originales'; }
}
/* con «traducir solos» encendido, los titulares extranjeros de la lista */
async function traducirFilas(){
  if(!ST.auto) return;
  const filas=$$('#feed .fila').filter(f=>f._a&&otroIdioma(f._a)&&!PORTADA.trad.has(claveTrad(f._a)));
  await mapLimit(filas,4,async f=>{ if(await traducirTitular(f._a)){ const b=f.querySelector('.fila-t button'); if(b){ b.textContent=tituloDe(f._a); b.lang=idiomaMostrado(f._a); } } });
}

/* ---------- guardar ---------- */
function isSaved(link){ return (ST.saved||[]).some(s=>s.link===link); }
function toggleSave(a){
  ST.saved=ST.saved||[];
  const i=ST.saved.findIndex(s=>s.link===a.link), si=i<0;
  if(si) ST.saved.unshift({title:a.title,link:a.link,outlet:a.outlet,ts:a.ts,desc:a.desc||'',img:a.img||''}); else ST.saved.splice(i,1);
  save(); toast(si?'Guardada en este aparato':'Quitada de tus guardadas');
  $$('[data-guardar]').forEach(b=>{ if(b.dataset.guardar!==a.link) return; b.classList.toggle('on',si); b.setAttribute('aria-pressed',si); b.querySelector('span').textContent=si?'Guardada':'Guardar'; });
  if(PORTADA.vista==='guardados') pintarLista();
}

/* ============================================================
   BUSCAR FUERA DE PRISMA (GDELT)
   ============================================================
   GDELT sí deja preguntar desde el navegador, y se le pregunta directo: por un
   puente compartido siempre contestaba «una búsqueda cada 5 segundos», porque
   ese límite es por dirección y la del puente la usa medio mundo. Desde el
   aparato del lector el turno es solo suyo. Tarda: medido el 25-dic-2026, 15 s. */
let gdeltUltima=0;
async function pedirGdelt(consulta,extra){
  const url='https://api.gdeltproject.org/api/v2/doc/doc?query='+enc(consulta)+'&mode=artlist&format=json&sort=datedesc'+(extra||'');
  for(let vez=0;vez<2;vez++){
    const falta=6000-(Date.now()-gdeltUltima); if(falta>0) await new Promise(r=>setTimeout(r,falta));
    gdeltUltima=Date.now();
    const raw=await pedirPorVia('direct',url,30000);
    if(raw!=null){ try{ return (JSON.parse(raw).articles)||[]; }catch(e){ if(!raw.trim()) return []; } }
  }
  if(hasWorker()){ const raw=await pedirPorVia('worker',url,20000); try{ return (JSON.parse(raw||'').articles)||[]; }catch(e){} }
  return null;                                            // null no es «no hay»: es que no se pudo preguntar
}
const dominioDe=g=>(g.domain||'').replace(/^www\./,'');
function filaFuera(g){
  const dom=dominioDe(g), o=byId[DOMAIN_IDX[dom]], ts=parseGdeltDate(g.seendate);
  const f=el('article','fila'); f.style.setProperty('--t','16px');
  f.innerHTML=`<div class="fila-a"><h3 class="fila-t"><a href="${enlace(g.url)}" target="_blank" rel="noopener">${esc((g.title||'').replace(/\s+([,.:;?!])/g,'$1'))}</a></h3></div>
    ${o?espectroHtml([o.id]):''}<p class="fila-m"><span class="fila-o">${esc(o?o.nombre:dom)}</span>${ts?', '+hora(ts):''}${o?'':'. Prisma no tiene clasificado este medio'}</p>`;
  return f;
}
async function worldSearch(){
  const q=($('#q').value||'').trim(); if(!q) return;
  const yo=++feedToken, feed=$('#feed'); loading=false;
  $('#btnWorld').hidden=true; $('#loadmore').style.display='none'; $('#novedad').hidden=true;
  esqueletoLista();
  $('#viewHint').textContent='Preguntando por «'+q+'» a un índice de prensa de todo el mundo. Suele tardar unos 15 segundos.';
  const arts=await pedirGdelt(q,'&maxrecords=60');
  if(yo!==feedToken) return;                              // el lector ya hizo otra cosa
  const volver=()=>{ const b=el('button','enlace','Volver a tus titulares'); b.type='button'; b.addEventListener('click',()=>{ $('#q').value=''; pintarLista(); }); return b; };
  feed.innerHTML='';
  const hint=$('#viewHint');
  hint.textContent= arts==null ? 'No pudimos preguntar por «'+q+'». No es que no haya noticias: el índice no contestó. Espera unos segundos y vuelve a intentarlo. '
    : arts.length ? plural(arts.length,'nota','notas')+' sobre «'+q+'» fuera de Prisma, según GDELT. '
    : 'GDELT no tiene nada reciente sobre «'+q+'». Prueba con otras palabras o en otro idioma. ';
  hint.appendChild(volver());
  (arts||[]).forEach(g=>feed.appendChild(filaFuera(g)));
}

/* ============================================================
   ENCHUFAR
   ============================================================ */
function bindPortada(){
  $('#viewSeg').addEventListener('click',e=>{ const b=e.target.closest('.segbtn'); if(b) verVista(b.dataset.view); });
  let t; $('#q').addEventListener('input',()=>{ clearTimeout(t); pintarBotonMundo(); t=setTimeout(pintarLista,260); });
  $('#q').addEventListener('keydown',e=>{ if(e.key==='Enter'){ clearTimeout(t); pintarLista(); e.target.blur(); } });
  $('#fCat').addEventListener('change',e=>{ ST.cat=e.target.value; save(); pintarLista(); });
  $('#fReg').addEventListener('change',e=>{ ST.reg=e.target.value; save(); pintarLista(); });
  $('#fBias').addEventListener('change',e=>{ ST.bias=e.target.value; save(); pintarLista(); });
  $('#btnMore').addEventListener('click',renderMore);
  $('#btnWorld').addEventListener('click',worldSearch);
  $('#btnRefresh').addEventListener('click',async e=>{
    const b=e.currentTarget; if(b.disabled) return; b.disabled=true; b.classList.add('gira');
    Object.keys(memCache).forEach(k=>delete memCache[k]); robotPedido=0; PORTADA.escogida=false;
    await buildFeed(true);
    b.disabled=false; b.classList.remove('gira');
    toast(ROBOT?'Titulares de '+hace(ROBOT.t):'No pudimos traer titulares nuevos');
  });
  $('#novedad').addEventListener('click',()=>{ $('#novedad').hidden=true; PORTADA.escogida=false; pintarPortada(); const l=$('#lista'); if(ancho()) l.scrollTop=0; else window.scrollTo(0,0); });
  $('#btnFiltros').addEventListener('click',e=>{
    if(!$('#v-portada').classList.contains('on')) switchTab('portada');
    const si=document.body.classList.toggle('con-filtros'); e.currentTarget.setAttribute('aria-expanded',si);
    if(si){ window.scrollTo(0,0); $('#q').focus(); }
  });
  const c=$('#abierta');
  c.addEventListener('click',e=>{
    if(e.target.closest('[data-volver]')){ cerrarLectura(); return; }
    if(e.target.closest('[data-traducir]')){ traducirAbierta(); return; }
    if(e.target.closest('[data-compartir]')){ shareArticle(tituloDe(c._a),c._a.link); return; }
    const r=rayaCerca(e); if(r){ const v=senalarRaya(r); if(v) v.scrollIntoView({block:'nearest',behavior:sinMovimiento()?'auto':'smooth'}); }
  });
  c.addEventListener('pointermove',e=>{ if(e.pointerType==='mouse'&&e.target.closest('.ab-esp')) senalarRaya(rayaCerca(e)); });
  c.addEventListener('pointerleave',()=>senalarRaya(null));
  c.addEventListener('pointerover',e=>{ if(e.pointerType!=='mouse') return; const v=e.target.closest('.ver'); if(v) senalarRaya(v.dataset.o); else if(!e.target.closest('.ab-esp')) senalarRaya(null); });
  // si se agranda la ventana, que el panel de la derecha no se quede vacío
  matchMedia('(min-width:1024px)').addEventListener('change',e=>{ if(e.matches){ cerrarLectura(true); if(!PORTADA.abierta) abrirLaPrimera(); } });
  // «hace 3 min» envejece con la página abierta
  setInterval(()=>$$('[data-ts]').forEach(n=>{ n.textContent=hace(+n.dataset.ts); }),60000);
}
function abrirLaPrimera(){
  const x=PORTADA.lista[0]; if(!x) return;
  if(x.items) abrirHistoria(x,false); else abrirTitular(x,false);
}
/* si casi no hay historias armadas (poca red, casi todos los medios apagados), la
   portada empieza por los titulares sueltos en vez de quedar casi vacía */
function pintarPortada(){
  if(PORTADA.vista==='historias'&&PORTADA.historias.length<3&&FEED.length&&!PORTADA.escogida) PORTADA.vista='titulares';
  pintarLista();
  if(ancho()&&!PORTADA.escogida) abrirLaPrimera();
}
/* ¿el lector está en medio de algo? Entonces la lista no se le mueve debajo */
const ocupado=()=>PORTADA.escogida||document.body.classList.contains('leyendo')||PORTADA.vista!=='historias'||hayFiltros()||
  (ancho()?$('#lista').scrollTop:window.scrollY)>60;
