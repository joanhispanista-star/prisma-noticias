/* ============================================================
   PRISMA · el mapa
   ============================================================
   Cada país lleva encima las rayas del ícono: izquierda, centro y derecha (y una
   más, aparte, si lo nombran medios estatales). La altura de cada una es cuántos
   medios de ese lado lo nombran en sus titulares. Así el mapa contesta algo que
   una lista no puede: de qué lugares habla un lado y el otro no.

   Dos decisiones:

   · EL LUGAR SALE DEL TITULAR, no del medio. Antes, si un titular no nombraba una
     ciudad, la noticia se pintaba en el país del periódico: lo que El País
     escribía de Gaza salía en España. Y buscaba pedazos de palabra, así que «el
     clima» caía en Lima y «calidad» en Cali. Ahora se comparan palabras enteras y
     lo que no nombra ningún lugar no se pinta.

   · EL MAPA ES PROPIO (mundo.json, hecho con herramientas/hacer-mapa.js). El
     fondo lo ponía un servicio de afuera que un día empezó a pedir llave.

   Se carga antes que app.js; usa sus piezas solo dentro de funciones.
   ============================================================ */
"use strict";

const MAPA={ datos:null, vista:'mundo', k:0, x:0, y:0, ancho:0, alto:0, sel:null, lugares:[], marcas:new Map(), anima:0 };

/* ---------- los datos ---------- */
async function cargarMapa(){
  if(MAPA.datos) return MAPA.datos;
  const r=await fetch('mundo.json'); if(!r.ok) throw new Error('mapa'); const d=await r.json();
  const nombres=new Map(), deptos=new Map(), locales=new Map();
  d.paises.forEach(p=>{ p.a.split('|').forEach(a=>{ if(a) nombres.set(a,p.c); }); delete p.a; });
  d.deptos.forEach((x,i)=>{ x.c='D'+i; x.a.split('|').forEach(a=>{ if(a) deptos.set(a,x.c); }); x.s.split('|').forEach(a=>{ if(a) locales.set(a,x.c); }); });
  d.nombres=nombres; d.alias=deptos; d.locales=locales; d.por=new Map(d.paises.concat(d.deptos).map(x=>[x.c,x]));
  return MAPA.datos=d;
}
/* Qué lugares nombra un titular. Se busca la frase más larga primero: «Valle del
   Cauca» no es el Cauca, y «Casa de Nariño» no es Nariño. Hay nombres que solo son
   de aquí si lo dice un medio de aquí: «Armenia», «Córdoba», «Santander». */
function lugaresDe(a){
  if(a._l) return a._l;
  const D=MAPA.datos, o=byId[a.outlet], aqui=o&&o.pais==='Colombia', S=new Set();
  const crudas=a.title.normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean), t=crudas.map(x=>sinTildes(x).replace(/[^a-z0-9]/g,''));
  for(let i=0;i<t.length;){
    let paso=1;
    for(let n=Math.min(4,t.length-i);n>0;n--){
      const f=t.slice(i,i+n).join(' '), mayus=/^\p{Lu}/u.test(crudas[i+n-1]);
      const c=D.alias.get(f)||(aqui&&mayus?D.locales.get(f):undefined)||D.nombres.get(f);
      if(c){ S.add(c); if(c[0]==='D'&&c.length<4) S.add('COL'); paso=n; break; }
    }
    // «US» es Estados Unidos, «us» es «nosotros»; y «EU» solo lo es en la prensa mexicana
    if(paso===1&&o&&((crudas[i]==='US'&&o.lang==='en')||(crudas[i]==='EU'&&o.pais==='México'))) S.add('USA');
    i+=paso;
  }
  return a._l=[...S];
}
/* de cada lugar: quién lo nombra y con qué titulares */
function contarLugares(){
  const L=new Map();
  FEED.forEach(a=>{ const o=byId[a.outlet]; if(!o) return;
    lugaresDe(a).forEach(c=>{ let x=L.get(c); if(!x) L.set(c,x={c,ids:new Set(),items:[]}); x.ids.add(o.id); x.items.push(a); }); });
  MAPA.lugares=[...L.values()].map(x=>Object.assign(x,MAPA.datos.por.get(x.c),{ids:[...x.ids]},{lados:cuentaLados([...x.ids])})).sort((p,q)=>q.ids.length-p.ids.length||p.n.localeCompare(q.n));
}
const esDepto=c=>c[0]==='D'&&c.length<4&&/\d/.test(c);
const enVista=()=>MAPA.lugares.filter(x=>esDepto(x.c)===(MAPA.vista==='colombia'));

/* ---------- dibujar ---------- */
const SVG='http://www.w3.org/2000/svg', nodo=(n,at)=>{ const e=document.createElementNS(SVG,n); for(const k in at) e.setAttribute(k,at[k]); return e; };
const PASO=7, GROSOR=5;                       // las rayas del ícono: 5 de ancho y 2 de aire
function armarMapa(){
  const caja=$('#mapa'), D=MAPA.datos; caja.innerHTML='';
  // para quien no ve el mapa, la lista de abajo dice lo mismo y con botones
  const svg=nodo('svg',{'aria-hidden':'true'}), tierra=nodo('g',{class:'tierra'}), marcas=nodo('g',{class:'marcas'});
  D.paises.forEach(p=>{ if(p.d) tierra.appendChild(nodo('path',{d:p.d,'data-c':p.c})); });
  svg.append(tierra,marcas); caja.appendChild(svg);
  caja.insertAdjacentHTML('beforeend',`<div class="mapa-zoom"><button type="button" data-zoom="1.6" aria-label="Acercar">${ico('acercar')}</button><button type="button" data-zoom="0.625" aria-label="Alejar">${ico('alejar')}</button></div>`);
  Object.assign(MAPA,{svg,tierra,capa:marcas});
  $('#mapaVistas').innerHTML=D.vistas.map(v=>`<button type="button" class="segbtn" data-vista="${v.id}">${esc(v.n)}</button>`).join('');
  $('#mapaVistas').addEventListener('click',e=>{ const b=e.target.closest('[data-vista]'); if(b) irAVista(b.dataset.vista); });
  caja.addEventListener('click',e=>{
    const z=e.target.closest('[data-zoom]'); if(z){ acercar(+z.dataset.zoom); return; }
    if(MAPA.arrastro) return;
    const m=e.target.closest('[data-c]'); if(m) escogerLugar(m.dataset.c);
  });
  moverMapa(caja);
  new ResizeObserver(()=>{ if($('#v-mundo').classList.contains('on')) medirMapa(); }).observe(caja);
}
/* arrastrar con un dedo o con el ratón, y pellizcar con dos. La rueda no acerca:
   debajo del mapa hay lectura, y quitarle la rueda a la página desespera. */
function moverMapa(caja){
  const P=new Map(); let antes=null;
  const medida=()=>{ const p=[...P.values()], b=caja.getBoundingClientRect(); return p.length<2?{x:p[0].x-b.left,y:p[0].y-b.top,d:0}:{x:(p[0].x+p[1].x)/2-b.left,y:(p[0].y+p[1].y)/2-b.top,d:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)}; };
  caja.addEventListener('pointerdown',e=>{ if(e.target.closest('.mapa-zoom')) return; cancelAnimationFrame(MAPA.anima); MAPA.vuela=false; P.set(e.pointerId,{x:e.clientX,y:e.clientY}); antes=medida(); MAPA.arrastro=false; MAPA.recorrido=0; });
  caja.addEventListener('pointermove',e=>{
    if(!P.has(e.pointerId)) return; P.set(e.pointerId,{x:e.clientX,y:e.clientY}); const m=medida(), f=antes.d&&m.d?m.d/antes.d:1;
    MAPA.recorrido+=Math.hypot(m.x-antes.x,m.y-antes.y)+Math.abs(f-1)*50;
    if(MAPA.recorrido>5&&!MAPA.arrastro){ MAPA.arrastro=true; try{ caja.setPointerCapture(e.pointerId); }catch(x){} }
    if(MAPA.arrastro) poner(MAPA.k*f, m.x-(antes.x-MAPA.x)*f, m.y-(antes.y-MAPA.y)*f);
    antes=m;
  });
  const suelta=e=>{ P.delete(e.pointerId); if(P.size) antes=medida(); else setTimeout(()=>{ MAPA.arrastro=false; },0); };
  caja.addEventListener('pointerup',suelta); caja.addEventListener('pointercancel',suelta);
}
/* la escala con la que una vista cabe entera. El mundo en un teléfono quedaría del
   alto de un dedo: ahí se llena el alto y se corre de lado */
function encuadre(id){
  const v=MAPA.datos.vistas.find(x=>x.id===id), [x0,y0,x1,y1]=v.caja, w=MAPA.ancho, h=MAPA.alto, mundo=id==='mundo';
  // las rayas suben y el nombre va debajo: a las regiones se les deja aire para que no salgan cortados
  const arr=mundo?0:altoMax()+4, aba=mundo?0:20, lat=mundo?0:18;
  let k=Math.min((w-2*lat)/(x1-x0),(h-arr-aba)/(y1-y0)); if(mundo&&!ancho()) k=Math.max(k,h/(y1-y0));
  const cx=mundo&&!ancho()?1500:(x0+x1)/2;
  return {k,x:w/2-cx*k,y:arr+(h-arr-aba)/2-(y0+y1)/2*k};
}
function poner(k,x,y){
  const D=MAPA.datos, min=Math.min(MAPA.ancho/D.ancho,MAPA.alto/D.alto); k=Math.max(min,Math.min(k,min*42));
  // quien se aleja de una región vuelve al mundo; de Colombia, además, a contar países
  if(MAPA.vista!=='mundo'&&!MAPA.vuela&&k<encuadre(MAPA.vista).k*.45){ const col=MAPA.vista==='colombia'; MAPA.vista='mundo'; marcarVista(); if(col){ MAPA.sel=null; pintarLugar(); } pintarMarcas(); MAPA.k=0; }
  // que el mapa no se pueda perder de vista
  const tope=(v,t,total)=>total<=t?(t-total)/2:Math.min(0,Math.max(t-total,v));
  x=tope(x,MAPA.ancho,D.ancho*k); y=tope(y,MAPA.alto,D.alto*k);
  const otra=k!==MAPA.k; Object.assign(MAPA,{k,x,y});
  MAPA.tierra.setAttribute('transform',`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(4)})`);
  if(otra) acomodar();
  MAPA.marcas.forEach((m,c)=>{ const l=D.por.get(c), d=m.d||[0,0]; m.g.setAttribute('transform',`translate(${(l.x*k+x+d[0]).toFixed(1)} ${(l.y*k+y+d[1]).toFixed(1)})`); });
}
function volarA(fin,aVista){
  cancelAnimationFrame(MAPA.anima); MAPA.vuela=!!aVista;
  if(sinMovimiento()||!MAPA.k){ poner(fin.k,fin.x,fin.y); MAPA.vuela=false; return; }
  // se interpola el centro y el logaritmo de la escala: así acercar y alejar se sienten parejos
  const w=MAPA.ancho/2, h=MAPA.alto/2, de={k:MAPA.k,cx:(w-MAPA.x)/MAPA.k,cy:(h-MAPA.y)/MAPA.k}, a={k:fin.k,cx:(w-fin.x)/fin.k,cy:(h-fin.y)/fin.k}, t0=performance.now();
  const paso=t=>{
    const p=Math.max(0,Math.min(1,(t-t0)/520)), s=1-Math.pow(1-p,3), k=de.k*Math.pow(a.k/de.k,s);
    const q=Math.abs(a.k/de.k-1)<.001?s:(1/k-1/de.k)/(1/a.k-1/de.k);      // el centro se corre a la par de lo que se agranda: un punto queda quieto, como al acercar una lupa
    poner(k,w-(de.cx+(a.cx-de.cx)*q)*k,h-(de.cy+(a.cy-de.cy)*q)*k);
    if(p<1) MAPA.anima=requestAnimationFrame(paso); else MAPA.vuela=false;
  };
  MAPA.anima=requestAnimationFrame(paso);
}
function acercar(f){ const w=MAPA.ancho/2, h=MAPA.alto/2; volarA({k:MAPA.k*f,x:w-(w-MAPA.x)*f,y:h-(h-MAPA.y)*f}); }
function marcarVista(){ $('#mapa').classList.toggle('solo-col',MAPA.vista==='colombia'); $$('#mapaVistas .segbtn').forEach(b=>{ const si=b.dataset.vista===MAPA.vista; b.classList.toggle('on',si); b.setAttribute('aria-pressed',si);
  // en el teléfono las regiones se corren de lado: que la escogida no quede escondida
  if(si){ const c=b.parentElement; if(b.offsetLeft<c.scrollLeft+16||b.offsetLeft+b.offsetWidth>c.scrollLeft+c.clientWidth-16) c.scrollTo({left:b.offsetLeft-c.clientWidth/2+b.offsetWidth/2,behavior:sinMovimiento()?'auto':'smooth'}); } }); }
function irAVista(id){
  const cambia=(id==='colombia')!==(MAPA.vista==='colombia'); MAPA.vista=id; marcarVista();
  if(cambia){ MAPA.sel=null; pintarLugar(); }
  pintarMarcas(); acomodar();
  volarA(encuadre(id),true);
}
function medirMapa(){
  const b=$('#mapa').getBoundingClientRect(); if(!b.width||!MAPA.svg) return;
  const igual=b.width===MAPA.ancho&&b.height===MAPA.alto; Object.assign(MAPA,{ancho:b.width,alto:b.height});
  const z=$('#mapa .mapa-zoom').getBoundingClientRect(); MAPA.zona=[z.left-b.left-5,z.top-b.top-5,z.right-b.left+5,z.bottom-b.top+5];
  MAPA.svg.setAttribute('viewBox',`0 0 ${b.width} ${b.height}`);
  if(!igual||!MAPA.k){ MAPA.k=0; pintarMarcas(); const e=encuadre(MAPA.vista); poner(e.k,e.x,e.y); }
}

/* ---------- las rayas de cada lugar ---------- */
const altoMax=()=>Math.max(34,Math.min(MAPA.alto*.125,72));
const alturas=(n,tope,alto)=>LADOS.map(l=>n[l]?Math.max(3.5,Math.min(1,n[l]/tope)*alto):0);
function topeDe(L){ return L.reduce((m,x)=>Math.max(m,x.lados.izq,x.lados.centro,x.lados.der,x.lados.estatal),1); }
const vozLugar=x=>`${x.n}: ${plural(x.ids.length,'medio lo nombra','medios lo nombran')}, ${fraseLados(x.lados)}`;
function pintarMarcas(){
  const L=enVista(), [x0,y0,x1,y1]=MAPA.datos.vistas.find(v=>v.id===MAPA.vista).caja, alto=altoMax();
  // la raya más alta es la del lugar más nombrado de los que esta vista enseña
  const tope=Math.max(4,topeDe(L.filter(x=>x.x>=x0&&x.x<=x1&&x.y>=y0&&x.y<=y1))); MAPA.capa.innerHTML=''; MAPA.marcas.clear();
  const letra=document.createElement('canvas').getContext('2d'); letra.font='600 12.5px Archivo, sans-serif';
  L.forEach(x=>{
    const g=nodo('g',{class:'lugar','data-c':x.c}), hs=alturas(x.lados,tope,alto), n=hs[3]?4:3, w=n*PASO-2, h=Math.max(...hs);
    g.appendChild(nodo('title',{})).textContent=vozLugar(x);
    g.appendChild(nodo('rect',{class:'toque',x:-w/2-5,y:-h-6,width:w+10,height:h+22}));
    g.appendChild(nodo('circle',{class:'punto',r:2.6}));
    const dentro=nodo('g',{class:'rayitas'}); dentro.appendChild(nodo('path',{class:'piso',d:`M${-w/2-1} .75H${w/2+1}`}));
    hs.forEach((v,i)=>{ if(v) dentro.appendChild(nodo('path',{class:LADOS[i],d:`M${-w/2+i*PASO} 0v${-(v-GROSOR/2)}a${GROSOR/2} ${GROSOR/2} 0 0 1 ${GROSOR} 0V0z`})); });
    g.appendChild(dentro); const t=nodo('text',{y:14}); t.textContent=x.n; g.appendChild(t);
    MAPA.capa.appendChild(g); MAPA.marcas.set(x.c,{g,x,w,h,wt:letra.measureText(x.n).width*.96});
  });
  // los más nombrados quedan encima
  [...MAPA.marcas.values()].reverse().forEach(m=>MAPA.capa.appendChild(m.g));
  marcarLugar();
}
/* No todos caben a la vez. Pasan primero los más nombrados. Al que choca se le busca
   sitio a unos pocos píxeles; el nombre va debajo o, si no cabe, a un lado; y al que ni
   así, le queda un punto que se abre al acercarse (o nada, si el punto caería encima de
   otra marca: igual está en la lista de abajo). En el mundo entero también van de punto
   los que nombra un solo medio: con cuarenta rayitas de uno no se ve nada. */
const CORRIDAS=[[0,0],[0,-9],[13,0],[-13,0],[0,10],[15,-10],[-15,-10],[22,0],[-22,0]];
function acomodar(){
  // los botones de acercar ocupan su esquina: «Nueva Zelanda» quedaba metida debajo
  const D=MAPA.datos, z=MAPA.zona, puestas=z?[[z[0]-MAPA.x,z[1]-MAPA.y,z[2]-MAPA.x,z[3]-MAPA.y]]:[], choca=r=>puestas.some(q=>r[0]<q[2]&&r[2]>q[0]&&r[1]<q[3]&&r[3]>q[1]);
  MAPA.marcas.forEach(m=>{
    const l=D.por.get(m.x.c), X=l.x*MAPA.k, Y=l.y*MAPA.k, esSel=m.x.c===MAPA.sel, cuerpoEn=([dx,dy])=>[X+dx-m.w/2-3,Y+dy-m.h-3,X+dx+m.w/2+3,Y+dy+3];
    let va=null;
    if(esSel) va=[0,0]; else if(!(MAPA.vista==='mundo'&&m.x.ids.length<2)) va=CORRIDAS.find(c=>!choca(cuerpoEn(c)))||null;
    m.d=va||[0,0]; m.g.classList.toggle('chico',!va);
    const r=[X-4,Y-4,X+4,Y+4], tapado=!va&&choca(r); m.g.classList.toggle('tapado',tapado);
    if(!va){ if(!tapado) puestas.push(r); return; }
    puestas.push(cuerpoEn(va));
    const x=X+va[0], y=Y+va[1], nombres=[
      {r:[x-m.wt/2-3,y+3.5,x+m.wt/2+3,y+19],x:0,y:15,a:'middle'},
      {r:[x+m.w/2+3.5,y-10,x+m.w/2+9+m.wt,y+4],x:m.w/2+6,y:1,a:'start'},
      {r:[x-m.w/2-9-m.wt,y-10,x-m.w/2-3.5,y+4],x:-m.w/2-6,y:1,a:'end'}];
    const n=esSel?nombres[0]:nombres.find(q=>!choca(q.r)); m.g.classList.toggle('mudo',!n);
    if(n){ puestas.push(n.r); const t=m.g.lastChild; t.setAttribute('x',n.x); t.setAttribute('y',n.y); t.setAttribute('text-anchor',n.a); }
  });
}
function marcarLugar(){
  $$('path',MAPA.tierra).forEach(p=>p.classList.toggle('sel',p.dataset.c===MAPA.sel));
  MAPA.marcas.forEach((m,c)=>{ m.g.classList.toggle('sel',c===MAPA.sel); });
}

/* ---------- lo de abajo: la lista, o el lugar escogido ---------- */
/* el ícono de la app, con los números de ese lugar */
function iconoLugar(x,tope){
  const hs=alturas(x.lados,tope,26), n=hs[3]?4:3, x0=20-(n*PASO-2)/2;
  return `<svg class="mini" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="8"/>${hs.map((v,i)=>v?`<path class="${LADOS[i]}" d="M${x0+i*PASO} 33v${-(v-2.5).toFixed(1)}a2.5 2.5 0 0 1 5 0V33z"/>`:'').join('')}</svg>`;
}
function escogerLugar(c){
  const x=MAPA.lugares.find(l=>l.c===c); if(!x){ const p=MAPA.datos.por.get(c); if(p) toast('Ningún titular nombra a '+p.n+' ahora mismo'); return; }
  MAPA.sel=MAPA.sel===c?null:c; marcarLugar(); acomodar(); pintarLugar();
  if(!MAPA.sel) return;
  // que se vea lo que se abrió sin perder de vista el mapa: baja hasta media pantalla, y solo si hace falta
  const caja=$('#mapaLugar'); caja.focus({preventScroll:true});
  if(caja.getBoundingClientRect().top>innerHeight*.5) caja.scrollIntoView({block:'start',behavior:sinMovimiento()?'auto':'smooth'});
}
function pintarLugar(todos){
  const caja=$('#mapaLugar'), x=MAPA.sel&&MAPA.lugares.find(l=>l.c===MAPA.sel), col=MAPA.vista==='colombia';
  if(!x){
    const L=enVista(), tope=topeDe(L), van=todos===true?L:L.slice(0,ancho()?20:12);
    if(!FEED.length){ caja.innerHTML=sinTitulares(); return; }
    if(!L.length){ caja.innerHTML=vacio(col?'Ahora mismo ningún titular de aquí nombra un departamento.':'Todavía no hay titulares que nombren un lugar.'); return; }
    caja.innerHTML=`<h3 class="arch-h">${col?'Los departamentos más nombrados':'Los países más nombrados'}</h3><div class="lugares">${van.map(l=>`<button type="button" data-c="${l.c}" aria-label="${esc(vozLugar(l))}">${iconoLugar(l,tope)}<span><b>${esc(l.n)}</b>${plural(l.ids.length,'medio','medios')}</span></button>`).join('')}</div>${van.length<L.length?`<button type="button" class="btn btn-ghost btn-sm" data-todos>Ver los ${L.length}</button>`:''}`;
    $$('[data-c]',caja).forEach(b=>b.addEventListener('click',()=>escogerLugar(b.dataset.c)));
    const mas=caja.querySelector('[data-todos]'); if(mas) mas.addEventListener('click',()=>pintarLugar(true));
    return;
  }
  /* las historias que de verdad son de ese lugar: lo nombran por lo menos la mitad de
     sus titulares. Una nota de fútbol que menciona a Brasil de paso no es de Brasil */
  const suyos=new Set(x.items.map(a=>a.link)), H=PORTADA.historias.filter(h=>h.items.filter(a=>suyos.has(a.link)).length*2>=h.items.length).slice(0,ancho()?6:4);
  caja.innerHTML=`<div class="lugar-cab"><h3>${esc(x.n)}</h3><button type="button" class="enlace" data-volver-lugares>Ver todos los lugares</button></div>
    <p class="note">Lo ${x.ids.length===1?'nombra':'nombran'} <b>${plural(x.ids.length,'medio','medios')}</b> en ${plural(x.items.length,'titular','titulares')}.</p>${H.length?'<div class="rejilla"></div>':''}
    <h4 class="arch-h">Lo que titula cada lado</h4>${ladosHtml(x.items,{tope:6})}`;
  caja.querySelector('[data-volver-lugares]').addEventListener('click',()=>{ const de=MAPA.sel; MAPA.sel=null; marcarLugar(); acomodar(); pintarLugar(); const b=caja.querySelector(`[data-c="${de}"]`)||caja; b.focus({preventScroll:true}); });
  const r=caja.querySelector('.rejilla');
  if(r) H.forEach(h=>{ const f=filaHistoria(h); f.style.setProperty('--t',H.length>1?'18px':ancho()?'25px':'20px'); f.querySelector('.fila-t button').addEventListener('click',()=>switchTab('portada')); r.appendChild(f); });
}
async function verMapa(){
  try{ await cargarMapa(); }catch(e){ $('#mapa').innerHTML='<p class="mapa-aviso">No se pudo cargar el mapa. Revisa tu conexión y vuelve a abrir esta pestaña.</p>'; return; }
  await document.fonts.ready;                       // los nombres se miden con su letra antes de repartirlos
  if(!MAPA.svg) armarMapa();
  contarLugares();
  if(MAPA.sel&&!MAPA.lugares.some(l=>l.c===MAPA.sel)) MAPA.sel=null;
  if(MAPA.k){ pintarMarcas(); acomodar(); poner(MAPA.k,MAPA.x,MAPA.y); } else medirMapa();    // si el lector ya lo movió, se queda donde lo dejó
  marcarVista(); pintarLugar();
  const con=FEED.filter(a=>lugaresDe(a).length).length;
  $('#mapaDato').textContent=`${FEED.length?`Cuenta los ${con.toLocaleString('es-CO')} titulares, de ${FEED.length.toLocaleString('es-CO')}, que nombran un lugar. `:''}El mapa es de Natural Earth y dibuja quién controla hoy cada territorio, no quién tiene la razón.`;
}
