// Verificador de la app Prisma · Noticias (portátil: lee de la carpeta padre).
// Uso:  node herramientas/verificar.js   (desde la carpeta Noticias, o desde donde sea)
// Comprueba que los datos sean válidos, que los cuatro scripts carguen juntos y arranquen,
// que el cascarón y el modo sin internet los nombren a todos, y que no vuelva nada de lo que
// ya falló una vez: cada caso de abajo con nombre propio salió mal de verdad.
const fs=require('fs'), vm=require('vm'), path=require('path');
const DIR=path.join(__dirname,'..');
const rd=f=>fs.readFileSync(path.join(DIR,f),'utf8');
let pass=0,fail=0; const ck=(n,c,x='')=>{ (c?pass++:fail++); console.log((c?'  ✅ ':'  ❌ ')+n+(x?'  '+x:'')); };

const appSrcRaw=rd('app.js'), catJson=rd('catalogo.json'), shell=rd('noticias.html');
// los scripts, en el orden en que los carga la página: comparten el ámbito, y un nombre repetido la rompe entera
const SCRIPTS=[...shell.matchAll(/<script src="([^"?]+)/g)].map(m=>m[1]);

console.log('[1] catalogo.json válido');
let CAT; try{ CAT=JSON.parse(catJson); }catch(e){ ck('parsea como JSON',false,e.message); }
if(CAT){ const ids=CAT.map(o=>o.id);
  ck('es array de medios', Array.isArray(CAT)&&CAT.length>=200, 'len='+CAT.length);
  ck('sin ids duplicados', ids.filter((x,i)=>ids.indexOf(x)!==i).length===0);
  ck('sesgo_num en [-3,3]', CAT.every(o=>typeof o.sesgo_num!=='number'||(o.sesgo_num>=-3&&o.sesgo_num<=3)));
  ck('todos con id+nombre', CAT.every(o=>o.id&&o.nombre));
  const mal=f=>CAT.filter(f).map(o=>o.id).join(', ');
  ck('todos los sitios con https', !mal(o=>!/^https:\/\//.test(o.sitio||'')), mal(o=>!/^https:\/\//.test(o.sitio||'')));
  ck('todos dicen quién es el dueño, en 70 letras o menos', !mal(o=>!o.dueno||o.dueno.length>70), mal(o=>!o.dueno||o.dueno.length>70));
  const paises=[...new Set(CAT.map(o=>o.pais))], llano=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  ck('ningún país escrito de dos formas', new Set(paises.map(llano)).size===paises.length && !paises.some(p=>/^(EE\.? ?UU|USA|UK|Inglaterra|Holanda|Qatar)/.test(p)), paises.length+' países');
  const notas=/\bNOTA:|\bTODO\b(?! )|no encontré|no pude|s\.d\.|no verificad|sin verificar/;
  ck('sin notas internas en las fichas', !mal(o=>['dueno','propietario','grupo','financ','interes'].some(k=>notas.test(o[k]||''))), mal(o=>['dueno','propietario','grupo','financ','interes'].some(k=>notas.test(o[k]||''))));
}

console.log('[2] los scripts cargan juntos y arrancan (boot carga el catálogo)');
const appTest=appSrcRaw.replace('let CATALOGO = []','var CATALOGO = []').replace('let byId = {}, DOMAIN_IDX = {};','var byId = {}, DOMAIN_IDX = {};');
const makeEl=()=>{let _t='';return{set innerHTML(v){_t=String(v).replace(/<[^>]*>/g,'');},get textContent(){return _t;},set textContent(v){_t=v;},style:{},classList:{add(){},remove(){},toggle(){},contains(){return false;}},appendChild(){},addEventListener(){},setAttribute(){},getAttribute(){return null;},querySelector(){return null;},querySelectorAll(){return [];}};};
const doc={addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];},getElementById(){return null;},createElement:()=>makeEl(),head:{appendChild(){}},body:{appendChild(){}},documentElement:{style:{}}};
let MOCK=async()=>({ok:false});
const ctx={fetch:(...a)=>MOCK(...a),AbortController,Blob,setTimeout,clearTimeout,setInterval:()=>0,clearInterval,Promise,TextDecoder,Uint8Array,Float64Array,Intl,WeakMap,Date,Math,JSON,Set,Map,Array,Object,String,Number,Boolean,RegExp,URL,isNaN,parseInt,parseFloat,encodeURIComponent,decodeURIComponent,console,
  document:doc,navigator:{onLine:true,userAgent:'node',language:'es',serviceWorker:{register(){return Promise.resolve();}}},
  location:{href:'https://x/noticias.html',origin:'https://x',reload(){}},localStorage:{getItem:()=>null,setItem(){},removeItem(){}},
  DOMParser:function(){this.parseFromString=()=>({getElementsByTagName:()=>[]});},speechSynthesis:{getVoices:()=>[],addEventListener(){},removeEventListener(){},cancel(){},speak(){}},matchMedia:()=>({matches:false,addEventListener(){}}),caches:undefined,
  history:{state:null,pushState(){},replaceState(){},back(){}},addEventListener(){},scrollTo(){},scrollY:0,requestAnimationFrame:()=>0,cancelAnimationFrame(){},ResizeObserver:function(){this.observe=()=>{};}};
ctx.window=ctx;ctx.self=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
ck('la página carga los cuatro scripts en su orden', SCRIPTS.join(' ')==='historias.js portada.js mapa.js app.js', SCRIPTS.join(' '));
let ok=true; for(const f of SCRIPTS){ try{ new vm.Script(f==='app.js'?appTest:rd(f),{filename:f}).runInContext(ctx); }catch(e){ ok=false; ck(f+' compila y corre',false,e.message); break; } }
const E=x=>vm.runInContext(x,ctx);          // lo que un script declara con const no cuelga del objeto global: se pide por su nombre
if(ok){ ck('los cuatro compilan y corren en el mismo ámbito',true);
  ctx.init=()=>{ctx.__init=true;};
  (async()=>{
    MOCK=async(u)=>String(u).includes('catalogo.json')?{ok:true,json:async()=>JSON.parse(catJson)}:{ok:false};
    ctx.__init=false; await ctx.boot();
    ck('boot carga los 221 medios', ctx.CATALOGO.length===221, 'len='+ctx.CATALOGO.length);
    ck('byId + DOMAIN_IDX poblados', Object.keys(ctx.byId).length===ctx.CATALOGO.length && Object.keys(ctx.DOMAIN_IDX).length>150);
    ck('boot llama a init()', ctx.__init===true);
    MOCK=async()=>{throw new Error('offline');}; ctx.__init=false; let threw=false; try{ await ctx.boot(); }catch(e){ threw=true; }
    ck('offline: boot no lanza y arranca igual', !threw && ctx.__init===true);

    console.log('[3] cascarón noticias.html');
    ck('enlaza estilos.css', shell.includes('href="estilos.css?v='));
    ck('sin <style> ni catálogo embebidos', !shell.includes('<style>') && !shell.includes('__CATALOGO__'));
    ck('registra el SW', appSrcRaw.includes("navigator.serviceWorker.register('sw-prisma.js')"));
    {
      // si el modo sin internet olvida uno de estos archivos, la app no abre sin señal
      const sw=rd('sw-prisma.js'), S={self:{addEventListener(){}}};
      vm.createContext(S); vm.runInContext(sw+';self.lista=SHELL;self.version=V;',S);
      const guarda=S.self.lista, V=S.self.version, pagina=shell+rd('privacidad.html');
      const locales=[...new Set([...[...pagina.matchAll(/(?:href|src)="([^":#?]+\.(?:css|js|html|webmanifest|png|json)(?:\?v=\d+)?)"/g)].map(m=>m[1]),
        ...[...(appSrcRaw+rd('mapa.js')+rd('portada.js')).matchAll(/fetch\('([^':]+\.json)'/g)].map(m=>m[1])])];
      const faltan=locales.filter(f=>!guarda.includes('./'+f));
      ck('el modo sin internet guarda todo lo que la página pide de aquí', locales.length>8&&!faltan.length, faltan.join(', ')||locales.length+' archivos');
      ck('y todo lo que guarda existe', guarda.every(f=>fs.existsSync(path.join(DIR,f.slice(2).split('?')[0]))));
      const sinNumero=[...pagina.matchAll(/(?:href|src)="([^":?]+\.(?:css|js)[^"]*)"/g)].map(m=>m[1]).filter(f=>!f.endsWith('?v='+V));
      ck('el diseño y el código se piden con el número de la versión', V>0&&!sinNumero.length, sinNumero.join(', ')||'v='+V);
      // si cambió algo de lo publicado y el número es el mismo, quien entró hace poco ve la página nueva con el código viejo
      const git=a=>{ try{ return require('child_process').execFileSync('git',a,{cwd:DIR,encoding:'utf8',stdio:['ignore','pipe','ignore']}); }catch(e){ return null; } };
      const publicado=git(['show','origin/main:sw-prisma.js']), de=publicado&&publicado.match(/const V=(\d+)|prisma-shell-v(\d+)/);
      if(de){
        const antes=+(de[1]||de[2]), cambio=(git(['diff','--name-only','origin/main','--','sw-prisma.js',...guarda.map(f=>f.slice(2).split('?')[0]).filter(Boolean)])||'').split('\n').filter(Boolean);
        ck('si cambió algo de lo publicado, la versión subió', !cambio.length||V>antes, cambio.length?'publicada v='+antes+', aquí v='+V+', '+cambio.length+' archivos distintos':'todo igual a lo publicado');
      }
      /* Con mala señal. El 25-dic-2026 quien entraba por primera vez con 0,4 Mbps veía 7 segundos de
         página vacía, y el archivo del robot se cortaba a los 7 aunque estuviera llegando bien. */
      const pide=k=>(shell.match(new RegExp(k+":fetch\\('([^']+)'"))||[])[1];
      ck('la página pide los datos desde su primera línea, antes del diseño', shell.indexOf('var PRONTO=')>0&&shell.indexOf('var PRONTO=')<shell.indexOf('estilos.css')&&pide('catalogo')==='catalogo.json'&&pide('robot')===E('ROBOT_URL'));
      ck('y trae ya puestas las barras de espera', /<div id="feed"><div class="sk">/.test(shell));
      ck('si falta un pedazo del código, lo dice', SCRIPTS.every(f=>shell.includes('<script src="'+f+'?v='+V+'" onerror="sinCodigo()">')));
      const espera=(ms,x)=>new Promise(r=>setTimeout(()=>r(x),ms)), trozos='{"items":[1,2,3]}'.match(/.{1,3}/g).map(t=>new TextEncoder().encode(t));
      const goteo=(cada,hasta)=>{ let i=0; return {ok:true,body:{getReader:()=>({read:()=>i>=hasta?new Promise(()=>{}):espera(cada,i<trozos.length?{done:false,value:trozos[i++]}:{done:true}),cancel:async()=>{}})}}; };
      const lento=await ctx.traerJson(Promise.resolve(goteo(25,99)),80).catch(e=>e.message), mudo=await ctx.traerJson(Promise.resolve(goteo(5,3)),80).catch(e=>e.message);
      ck('lo que llega despacio no se corta, y lo que deja de llegar sí', lento&&lento.items&&lento.items.length===3&&mudo==='dejó de llegar', JSON.stringify(lento)+' / '+mudo);

      // el modo sin internet, con una red que contesta, otra que nunca contesta y otra caída
      const nunca=()=>new Promise(()=>{}), caida=async()=>{ throw new TypeError('sin red'); }, llega=async()=>({ok:true,de:'red',clone(){return this;}});
      const pedir=async(dir,red,guardado,modo)=>{
        const oye={}, W={URL,Promise,setTimeout,Request:function(u){this.url=u;},Response:{error:()=>({de:'error'})},location:{origin:'https://p.io',hostname:'p.io'},self:{addEventListener:(k,f)=>{oye[k]=f;}},fetch:red,
          caches:{open:async()=>({put(){}}),match:async(r,o)=>{ const u=(r.url||r).replace('https://p.io/','').replace('./',''), sin=x=>x.split('?')[0]; return guardado.some(g=>o&&o.ignoreSearch?sin(g)===sin(u):g===u)?{de:'copia'}:undefined; }}};
        vm.createContext(W); vm.runInContext(sw.replace('PLAZO=3500','PLAZO=30'),W);
        let r; oye.fetch({request:{method:'GET',url:'https://p.io/'+dir,mode:modo||'no-cors'},respondWith(p){r=p;},waitUntil(){}});
        return ((await Promise.race([r,espera(400,{de:'nada'})]))||{de:'nada'}).de;
      };
      const casos=[['app.js?v=9',nunca,['app.js?v=9'],'copia'],['app.js?v=9',llega,[],'red'],['app.js?v=9',caida,['app.js?v=8'],'error'],['estilos.css?v=9',caida,['estilos.css?v=8'],'copia'],
        ['catalogo.json',llega,['catalogo.json'],'red'],['catalogo.json',nunca,['catalogo.json'],'copia'],['catalogo.json',caida,['catalogo.json'],'copia'],['?desde=inicio',caida,['noticias.html'],'copia','navigate']], salio=[];
      for(const [dir,red,g,debe,modo] of casos){ const de=await pedir(dir,red,g,modo); if(de!==debe) salio.push(dir+': '+de+' y era '+debe); }
      ck('con red lenta o caída sale la copia, y nunca el código de otra versión', !salio.length, salio.join(', ')||casos.length+' casos');

      const ids=[...shell.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
      ck('ningún id repetido en la página', new Set(ids).size===ids.length, ids.filter((x,i)=>ids.indexOf(x)!==i).join(', '));
      const pedidos=[...new Set([...(appSrcRaw+rd('portada.js')+rd('mapa.js')).matchAll(/\$\('#([\w-]+)'\)/g)].map(m=>m[1]))];
      const armados=appSrcRaw+rd('portada.js')+rd('mapa.js'), sueltos=pedidos.filter(x=>!ids.includes(x)&&!armados.includes('id="'+x+'"')&&!armados.includes(".id='"+x+"'"));
      ck('todo lo que el código busca por su id está en la página', !sueltos.length, sueltos.join(', ')||pedidos.length+' ids');
      const dibujos=[...new Set([...(armados+shell).matchAll(/ico\('([\w-]+)'\)|href="#i-([\w-]+)"/g)].map(m=>m[1]||m[2]))], sin=dibujos.filter(x=>!shell.includes('id="i-'+x+'"'));
      ck('todos los dibujos de los botones existen', dibujos.length>5&&!sin.length, sin.join(', ')||dibujos.length+' dibujos');
    }

    console.log('[4] En vivo (televisión)');
    let LIVE=null; try{ LIVE=JSON.parse(rd('envivo.json')); }catch(e){ ck('envivo.json parsea', false, e.message); }
    if(LIVE){
      const ids=LIVE.map(c=>c.canal);
      ck('es una lista de canales', Array.isArray(LIVE)&&LIVE.length>0, 'len='+LIVE.length);
      ck('todos con canal de YouTube válido', LIVE.every(c=>/^UC[\w-]{22}$/.test(c.canal||'')));
      ck('todos con nombre', LIVE.every(c=>c.nombre));
      ck('sin canales repetidos', ids.filter((x,i)=>ids.indexOf(x)!==i).length===0);
      ck('el medio que citan existe en el catálogo', LIVE.every(c=>!c.medio||CAT.some(o=>o.id===c.medio)),
         LIVE.filter(c=>c.medio&&!CAT.some(o=>o.id===c.medio)).map(c=>c.medio).join(',')||'');
      ck('hay canales en español', LIVE.filter(c=>c.lang==='es').length>0, LIVE.filter(c=>c.lang==='es').length+' en español');
      ck('la pestaña existe en el cascarón', shell.includes('data-v="envivo"') && shell.includes('id="v-envivo"'));
      ck('la pestaña está cableada en app.js', appSrcRaw.includes("v==='envivo'") && appSrcRaw.includes('function buildEnVivo'));
      ck('se abre por canal, no por video fijo', appSrcRaw.includes('embed/live_stream?channel='));
      ck('todos con la carátula de su transmisión', LIVE.every(c=>/^[\w-]{11}$/.test(c.vid||'')), LIVE.filter(c=>!c.vid).map(c=>c.nombre).join(', '));
      // «293 días al aire» se midió en agosto, quedó escrito y en diciembre era mentira
      ck('sin números que caducan', !LIVE.some(c=>Object.keys(c).some(k=>/dias|desde|horas|estable/i.test(k))));
    }

    console.log('[5] Cortacircuito de puentes');
    {
      const v=ctx.puenteVivo, f=ctx.puenteFallo, ok=ctx.puenteOk, t=ctx.puenteTumbar;
      ck('existe', [v,f,ok,t].every(x=>typeof x==='function'));
      if(typeof v==='function'){
        ck('un puente nuevo se da por vivo', v('pruebaA')===true);
        f('pruebaA'); f('pruebaA');
        ck('dos fallos seguidos todavía no lo tumban', v('pruebaA')===true);
        f('pruebaA');
        ck('al tercero se le deja de preguntar', v('pruebaA')===false);
        f('pruebaB'); f('pruebaB'); ok('pruebaB'); f('pruebaB'); f('pruebaB');
        ck('un acierto en medio borra la cuenta', v('pruebaB')===true);
        for(let i=0;i<9;i++) f('direct');
        ck("'directo' nunca se da por caído (ahí falla el medio, no un puente)", v('direct')===true);
        t('pruebaC');
        ck('el sondeo de arranque tumba de una vez', v('pruebaC')===false);
        ok('pruebaC');
        ck('si revive, vuelve a entrar', v('pruebaC')===true);
        ck('rss2json también pasa por el cortacircuito', appSrcRaw.includes("puenteVivo('rss2json')"));
      }
    }

    console.log('[6] Robot de titulares');
    {
      let R=null; try{ R=require(path.join(DIR,'herramientas','robot-titulares.js')); }catch(e){ ck('el robot carga', false, e.message); }
      if(R){
        const rss='<rss><channel><item><title><![CDATA[Sube el d&oacute;lar &amp;quot;m&aacute;s de lo previsto&amp;quot;]]></title>'
          +'<link>https://medio.test/economia/dolar</link><description>&lt;p&gt;El &lt;b&gt;peso&lt;/b&gt; cae.&lt;/p&gt;&lt;img src="https://medio.test/f.jpg"&gt;</description>'
          +'<pubDate>Sat, 14 Nov 2026 10:00:00 GMT</pubDate><category>Economía</category></item>'
          +'<item><title>Sin enlace</title><description>x</description></item>'
          +'<item><title>Lluvias en Bogotá - El Diario</title><link>https://news.google.com/rss/articles/abc</link></item></channel></rss>';
        const a=R.leerFeed(rss,'m1');
        ck('RSS: lee los titulares que tienen enlace', a.length===2, 'len='+a.length);
        ck('RSS: CDATA y entidades dobles quedan limpias', a[0]&&a[0].title==='Sube el dólar "más de lo previsto"', a[0]&&a[0].title);
        ck('RSS: el resumen sale sin etiquetas', a[0]&&a[0].desc==='El peso cae.', a[0]&&a[0].desc);
        ck('RSS: saca la foto del resumen', a[0]&&a[0].img==='https://medio.test/f.jpg');
        const conPixel=R.leerFeed('<rss><channel><item><title>Lluvias en Bogotá esta tarde</title><link>https://medio.test/a/nota</link><description>&lt;img src="http://secure-uk.imrworldwide.com/cgi-bin/m?cid=x"&gt;&lt;img src="https://medio.test/p.gif" width="1" height="1"&gt;&lt;img src="fotos/f.jpg" width="100"&gt;</description></item></channel></rss>','m1');
        ck('RSS: un contador de visitas no es una foto', conPixel[0]&&conPixel[0].img==='https://medio.test/a/fotos/f.jpg', conPixel[0]&&conPixel[0].img);
        ck('RSS: fecha, medio y sección', a[0]&&a[0].ts===Date.parse('Sat, 14 Nov 2026 10:00:00 GMT')&&a[0].outlet==='m1'&&a[0].cats.includes('economía')&&a[0].cats.includes('economia'));
        ck('Google News: quita la coletilla " - Medio"', a[1]&&a[1].title==='Lluvias en Bogotá', a[1]&&a[1].title);
        const atom='<feed><entry><title type="html">Acuerdo &amp;amp; paz</title><link rel="self" href="https://x.test/self"/>'
          +'<link rel="alternate" href="https://x.test/mundo/nota"/><summary>Resumen</summary><updated>2026-11-14T09:00:00Z</updated>'
          +'<media:thumbnail url="https://x.test/t.png"/><category term="Mundo"/></entry></feed>';
        const b=R.leerFeed(atom,'m2');
        ck('Atom: enlace alternate, no el self', b.length===1&&b[0].link==='https://x.test/mundo/nota', b[0]&&b[0].link);
        ck('Atom: título, miniatura y fecha', b[0]&&b[0].title==='Acuerdo & paz'&&b[0].img==='https://x.test/t.png'&&b[0].ts===Date.parse('2026-11-14T09:00:00Z'));
        const yt='<feed><entry><yt:videoId>dQw4w9WgXcQ</yt:videoId><title>Resumen &amp;amp; an&aacute;lisis</title>'
          +'<published>2026-11-14T12:00:00+00:00</published><media:group><media:title>otro titulo</media:title></media:group></entry>'
          +'<entry><yt:videoId>corto</yt:videoId><title>id roto</title></entry></feed>';
        const v=R.leerVideos(yt,'m4');
        ck('YouTube: lee el video y descarta el id roto', v.length===1&&v[0].vid==='dQw4w9WgXcQ', 'len='+v.length);
        ck('YouTube: el título es el del video, no el de media:group', v[0]&&v[0].title==='Resumen & análisis', v[0]&&v[0].title);
        ck('YouTube: fecha y medio', v[0]&&v[0].pub===Date.parse('2026-11-14T12:00:00+00:00')&&v[0].outlet==='m4');
        const gn='<rss><channel><item><title>Es falso que el agua con lim&amp;oacute;n cure el dengue - Colombiacheck</title>'
          +'<link>https://news.google.com/rss/articles/xyz</link><pubDate>Fri, 13 Nov 2026 15:00:00 GMT</pubDate>'
          +'<source url="https://colombiacheck.com">Colombiacheck</source></item><item><title>sin enlace</title></item></channel></rss>';
        const g=R.leerGoogle(gn);
        ck('Desmentidos: lee el chequeo y quita la coletilla del medio', g.length===1&&g[0].title==='Es falso que el agua con limón cure el dengue', g[0]&&g[0].title);
        ck('Desmentidos: fuente y fecha', g[0]&&g[0].src==='Colombiacheck'&&g[0].ts===Date.parse('Fri, 13 Nov 2026 15:00:00 GMT'));
        const enApp=[...appSrcRaw.matchAll(/\{n:'[^']+',d:'([^']+)',loc:'(es|en)'/g)].map(m=>m[1]+'|'+m[2]).sort().join(',');
        const enRobot=R.VERIFICADORES.map(v=>v[0]+'|'+v[1]).sort().join(',');
        ck('la lista de verificadores es la misma en la app y en el robot', enApp===enRobot && R.VERIFICADORES.length===10, enApp===enRobot?'':'app: '+enApp+' / robot: '+enRobot);
        ck('La Silla apunta a su Detector, no a todo el medio', R.VERIFICADORES.some(v=>v[0]==='lasillavacia.com/detector-de-mentiras'));
        ck('las páginas de índice no pasan por desmentidos', ['Chequeos: Inchequeable (página 3)','calabazas Archives','Article List – Page 3'].every(t=>R.ES_INDICE.test(t)) && !R.ES_INDICE.test('Es falso que el agua con limón cure el dengue') && !R.ES_INDICE.test('Did Texas have more registered voters than adult citizens?'));
        // un medio de mentira: a la 1 se llega en dos saltos; la 2 da vueltas; la 3 manda a un contador; la 4 no contesta; las demás no se preguntan
        const manda={'https://u.co/resizer/A=/1.jpg':'https://www.u.co/resizer/A=/1.jpg','https://www.u.co/resizer/A=/1.jpg':'https://n.co/resizer/v2/1.jpg?auth=9','https://u.co/resizer/B=/2.jpg':'/resizer/B=/2.jpg','https://u.co/resizer/C=/3.jpg':'https://b.scorecardresearch.com/p'}, vistas=[];
        const fs5=['https://u.co/resizer/A=/1.jpg','https://u.co/resizer/B=/2.jpg','https://u.co/resizer/C=/3.jpg','https://caido.co/resizer/D=/4.jpg','https://a.co/f.jpg','https://n.co/resizer/v2/6.jpg?auth=1',''].map(img=>({img,link:'https://u.co/nota'})), antes=fs5.map(x=>x.img);
        const cta=await R.seguirFotos(fs5,async(u,o)=>{ vistas.push(o.method+' '+o.redirect+' '+new URL(u).host); if(/caido/.test(u)) throw new TypeError('sin red'); return {headers:{get:()=>manda[u]||null}}; });
        ck('la foto firmada queda con la dirección que se deja pedir en pequeño', fs5[0].img==='https://n.co/resizer/v2/1.jpg?auth=9'&&require(path.join(DIR,'historias.js')).fotoChica(fs5[0].img,400)==='https://n.co/resizer/v2/1.jpg?auth=9&width=400'&&cta.firmadas===4&&cta.listas===1, fs5[0].img+' '+JSON.stringify(cta));
        ck('si el medio no contesta, da vueltas o manda a otra parte, queda la suya', fs5.slice(1).every((x,i)=>x.img===antes[i+1]), fs5.slice(1).map(x=>x.img).join(', '));
        ck('y se pregunta sin bajar ninguna foto, solo por las firmadas', vistas.length>0&&vistas.every(v=>/^HEAD manual /.test(v)&&!/ (a|n)\.co$/.test(v)), [...new Set(vistas)].join(', '));
        ck('basura no lo tumba', R.leerFeed('<html>no soy un feed</html>','m3').length===0 && R.leerFeed('','m3').length===0);
      }
      ck('la app lee el archivo del robot', appSrcRaw.includes('raw.githubusercontent.com/joanhispanista-star/prisma-noticias/datos/titulares.json'));
      ck('los últimos desmentidos salen del robot', appSrcRaw.includes('ROBOT.desmentidos'));
      ck('si no se pudo preguntar, no se afirma que "no hay chequeos"', appSrcRaw.includes('arts.sinPuente') && appSrcRaw.includes('NO significa que no haya chequeos'));
      ck('Video y Shorts salen del robot antes que de un puente', appSrcRaw.includes('ROBOT.videos[outlet.id]') && appSrcRaw.includes('robotTraeVideos()'));
      ck('el robot también trae los videos', rd('herramientas/robot-titulares.js').includes('feeds/videos.xml?channel_id='));
      ck('si el robot está parado, la app no le cree a solas', appSrcRaw.includes('robotFresco()') && appSrcRaw.includes('ROBOT_FRESCO_MS'));
      ck('"Borrar mis datos" también se lleva la copia del robot', appSrcRaw.includes('k===RK'));
      let wf=''; try{ wf=rd('.github/workflows/titulares.yml'); }catch(e){}
      ck('el flujo de GitHub existe y corre con reloj', /cron:/.test(wf) && wf.includes('robot-titulares.js'));
      ck('el flujo publica en la rama datos, no en main', /push[^\n]*--force[^\n]* datos/.test(wf) && !/push[^\n]* main/.test(wf));
      ck('la privacidad cuenta lo del robot', rd('privacidad.html').includes('robot de Prisma'));
    }

    console.log('[7] Qué es un titular y de qué lado se cuenta');
    {
      const H=E('HISTORIAS'), T=H.titularLimpio, m=(id)=>CAT.find(o=>o.id===id), rtve=m('rtve'), pilon=CAT.find(o=>/pil[oó]n/i.test(o.nombre));
      const no=(t,o,q,url)=>ck('no es un titular: '+q, T(t,o,url)==='', T(t,o,url));
      no('Search',null,'la palabra «Search» de un buscador');
      no('Search results: tarifas',null,'los resultados de un buscador');
      no('Artículos etiquetados con cuota de autónomos',null,'la página de una etiqueta');
      no('Chequeos: Inchequeable (página 3)',null,'la página 3 de un archivo');
      no('- '+(pilon||{nombre:'El Pilón'}).nombre,pilon,'solo el nombre del medio');
      no('Gustavo Ossa García',m('eltiempo'),'la página de un autor');
      no('\u53f0\u5317\u5916\u9001\u8336 \u52a0\u8cf4 \u5b89\u5168\u53ef\u9760 \u670d\u52d9',rtve,'un aviso en chino colgado de un medio español');
      no('Las pel\ufffdculas que llegan este viernes a los cines',rtve,'letras perdidas (\ufffd)');
      ck('sí lo es: «Es falso que el agua con limón cure el dengue»', T('Es falso que el agua con limón cure el dengue',null)!=='');
      ck('sí lo es: «Hallan miles de archivos de la dictadura»', T('Hallan miles de archivos de la dictadura',m('eltiempo'))!=='');
      ck('quita la firma del medio', T('Sube el dólar y baja el café | El Tiempo',m('eltiempo'))==='Sube el dólar y baja el café');
      ck('arregla letras leídas dos veces («DurÃ¡n»)', H.letras('Diomedes DurÃ¡n')==='Diomedes Durán' && H.letras('Bogotá, año nuevo')==='Bogotá, año nuevo');
      no('VENTA CASA en Manizales, tres alcobas',m('lapatria'),'un clasificado','https://www.lapatria.com/clasificados/venta-casa-106');
      no('The future of AI innovation depends on improving lives',m('nationalpost'),'un artículo pagado','https://nationalpost.com/sponsored/the-future-of-ai');
      ck('sí lo es: los archivos desclasificados', T('Los 10 archivos más enigmáticos sobre ovnis',m('rt'),'https://actualidad-rt.com/viral/644615-ovnis-desclasificados')!=='');
      ck('repara también la «í» que llega sin su mitad', H.letras('Wuilker FarÃÃ±ez prefiriÃ³ asÃ la loterÃa de Diomedes DÃaz')==='Wuilker Faríñez prefirió así la lotería de Diomedes Díaz'&&H.letras('SÃO PAULO NÃO PARA')==='SÃO PAULO NÃO PARA', H.letras('Wuilker FarÃÃ±ez prefiriÃ³ asÃ la loterÃa de Diomedes DÃaz'));
      ck('las fotos van por https, y lo que no es una dirección no entra', H.fotoDe('http://images.euronews.com/f.jpg?17')==='https://images.euronews.com/f.jpg?17' && ['javascript:alert(1)','data:image/gif;base64,R0','uploads/f.jpg','','https://b.scorecardresearch.com/p?c1=2'].every(u=>H.fotoDe(u)===''));
      const chica=[['https://static01.nyt.com/a/b-mediumSquareAt3X-v2.jpg','https://static01.nyt.com/a/b-mediumThreeByTwo440.jpg'],['https://x.co/resizer/v2/A.jpg?auth=1&smart=true&width=1920&height=1080','https://x.co/resizer/v2/A.jpg?auth=1&smart=true&width=400&height=225'],['https://x.co/resizer/v2/A.jpg?auth=1','https://x.co/resizer/v2/A.jpg?auth=1&width=400'],
        ['https://s.france24.com/media/display/1/w:1024/p:16x9/f.png','https://s.france24.com/media/display/1/w:400/p:16x9/f.png'],['https://thehill.com/wp-content/uploads/f.jpeg?w=900','https://thehill.com/wp-content/uploads/f.jpeg?w=400'],
        ['https://x.co/resizer/v2/A.jpg?auth=1&width=300&height=200',''],['https://a.co/f.jpg?width=1920',''],
        ['https://nypost.com/wp-content%2Fuploads%2F2026%2F12%2Ff.jpg?quality%3D90%26strip%3Dall','https://nypost.com/wp-content/uploads/2026/12/f.jpg?quality=90&strip=all&w=400'],['https://theintercept.com/wp-content/uploads/f.jpg?fit=7317%2C3660','https://theintercept.com/wp-content/uploads/f.jpg?w=400'],
        ['https://i0.wp.com/a.co/wp-content/f.jpg?fit=1024%2C768&ssl=1','https://i0.wp.com/a.co/wp-content/f.jpg?ssl=1&w=400'],['https://a.co/wp-content/uploads/f.jpg',''],['https://img.semafor.com/f-6000x4000.jpg','https://img.semafor.com/f-6000x4000.jpg?w=400'],
        ['https://media-cldnry.s-nbcnews.com/image/upload/t_fit_1500w/rockcms/f.jpg','https://media-cldnry.s-nbcnews.com/image/upload/t_fit-400w/rockcms/f.jpg'],['https://media.wired.com/photos/6b/master/pass/f.jpg','https://media.wired.com/photos/6b/master/w_400,c_limit/f.jpg'],
        ['https://substackcdn.com/image/fetch/$s_!9vXP!,f_auto,q_auto:good/https%3A%2F%2Fs3%2Ff.png','https://substackcdn.com/image/fetch/$s_!9vXP!,w_400,c_limit,f_auto,q_auto:good/https%3A%2F%2Fs3%2Ff.png'],['https://e3.365dm.com/26/12/1920x1080/f_7.png?2026','https://e3.365dm.com/26/12/384x216/f_7.png?2026'],
        ['https://images.ft.com/v3/image/raw/x.jpg?dpr=2&width=580&fit=scale-down','https://images.ft.com/v3/image/raw/x.jpg?dpr=2&width=200&fit=scale-down'],['https://a57.foxnews.com/static/2026/12/1200/675/f.jpg?ve=1','https://a57.foxnews.com/static/2026/12/400/225/f.jpg?ve=1']].filter(([u,v])=>H.fotoChica(u,400)!==(v||u)).map(x=>H.fotoChica(x[0],400));
      ck('las fotos se piden del tamaño en que se ven', !chica.length, chica.join(', '));
      const nota='https://www.cbsnews.com/news/kiev/?utm=rss';
      ck('un titular sin foto se queda sin foto, no con la página de la noticia', ['',null,undefined,'  ',nota,'http://www.cbsnews.com/news/kiev/','#','?a=1'].every(u=>H.fotoDe(u,nota)==='')&&H.fotoDe('/img/a.jpg',nota)==='https://www.cbsnews.com/img/a.jpg');
      const armado=ctx.robotArmar({v:1,generado:new Date().toISOString(),medios:1,items:[{title:'Explosiones en Kiev tras el fin de la tregua',link:nota,desc:'',ts:Date.now(),outlet:'cbsnews'},{title:'Finlandia derriba un objeto cerca de la frontera',link:nota+'2',desc:'',ts:Date.now(),img:'https://a.co/f.jpg',outlet:'cbsnews'}]});
      ck('y así queda al abrir el archivo del robot', !!armado&&armado.porMedio.cbsnews.map(a=>a.img).join('|')==='|https://a.co/f.jpg', armado?JSON.stringify(armado.porMedio.cbsnews.map(a=>a.img)):'no armó');
      const R=H.resumen, largo='El presidente de EE. UU. dijo que firmará la ley. '+'La medida entra en vigor en enero y cambia las reglas de exportación para todos los países aliados. ', corte=(largo+'Los fabricantes de chips advirtieron que el efecto sobre las ventas va a ser inmediato y duradero').slice(0,220);
      ck('un resumen cortado termina en su última frase entera', R(corte,'')===largo.trim(), R(corte,'').slice(-60));
      const sinFrase=('Los fabricantes de chips advirtieron al gobierno de EE. UU. que el efecto de la nueva ley sobre las ventas a los países aliados va a ser inmediato y duradero, y que las fábricas de tres continentes tendrán que parar la producción de invierno').slice(0,220);
      ck('y si no hay frase entera, en una palabra con puntos suspensivos', /tendrán que parar…$|tendrán…$/.test(R(sinFrase,'')), R(sinFrase,'').slice(-60));
      ck('sin la coletilla de la plantilla', R('Un incendio afectó la planta. The post Un incendio afec','Un incendio afectó la planta de agua')==='Un incendio afectó la planta.' && R('The post Diez años después appeared first on ProPublica .','Diez años después')==='');
      ck('sin la ficha del medio', R('Titular de la nota jferreira Vie, 25/12/2026 - 10:56 Fecha nodo Vie, 25/12/2026 - 10:56 Image /sites/default/files/a-b.jpg El texto de la nota empieza aquí.','Titular de la nota')==='El texto de la nota empieza aquí.', R('Titular de la nota jferreira Vie, 25/12/2026 - 10:56 Fecha nodo Vie, 25/12/2026 - 10:56 Image /sites/default/files/a-b.jpg El texto de la nota empieza aquí.','Titular de la nota'));
      ck('el resumen que ya venía entero no se toca', R('La alcaldía abrió la vía a las 6 a. m.','')==='La alcaldía abrió la vía a las 6 a. m.' && R(R(sinFrase,''),'')===R(sinFrase,''));
      ck('conoce el idioma aunque el catálogo diga otro', H.idioma('Russia says it will respond to the attack on its oil ports','es')==='en' && H.idioma('Los mineros de Marmato piden que los escuchen','es')==='es' && H.idioma('Haaretz: Israeli army enters the village','he')==='en');
      const ya=Date.now(), a=(t,o,i)=>({title:t,outlet:o,link:'https://x.test/'+i,ts:ya-i*6e4});
      const ruido='Sube el precio del café en Manizales|Obras en la vía a Quibdó avanzan lentamente|Nuevo museo abre sus puertas en Lisboa|Tenista japonesa gana torneo juvenil|Concierto benéfico reúne a miles en Cali|Startup lanza buscador para abogados|Volcán islandés vuelve a despertar|Receta de buñuelos sin gluten'.split('|');
      const feed=[a('Terremoto de magnitud 7 sacude Chile y activa alerta de tsunami','eltiempo',1),a('Magnitude 7 earthquake hits Chile, tsunami alert issued','bbc',2),a('Un terremoto de magnitud 7 golpea a Chile: hay alerta de tsunami','elpais',3),...ruido.map((t,i)=>a(t,CAT[i+20].id,i+4))];
      const g=H.agrupar(feed,ya);
      ck('junta el mismo hecho contado en dos idiomas', g.length===1&&g[0].items.length===3, 'historias='+g.length+(g[0]?', titulares='+g[0].items.length:''));
      ck('el mismo medio dos veces no es una historia', H.agrupar([a('Terremoto de magnitud 7 sacude Chile','eltiempo',1),a('Terremoto de magnitud 7 sacude Chile esta noche','eltiempo',2),...ruido.map((t,i)=>a(t,CAT[i+20].id,i+4))],ya).length===0);
      // cuatro temblores de cuatro países salieron en la portada como una sola historia de ocho medios
      const relleno=Array.from({length:600},(_,i)=>a(`Asunto${i} llega a zona${i} con tema${i} y cosa${i}`,CAT[i%200].id,i+20)), MED=['eltiempo','elpais','elmundo','bbc'];
      const junta=t=>H.agrupar(t.split('|').map((x,i)=>a(x,MED[i],i)).concat(relleno),ya).map(g=>g.items.length).join('+')||'0';
      const tem=junta('Temblor en Perú hoy: epicentro y magnitud del último sismo de este viernes|Temblor en Colombia hoy: conozca el epicentro, la magnitud y más detalles|Temblor en Chile hoy, viernes: reporte de magnitud y epicentro del sismo|Un terremoto de magnitud 5,5 sacude Indonesia y su epicentro fue en el mar');
      ck('temblores de países distintos no son una historia', tem==='0', tem);
      const inc=junta('Incendio forestal en Sopó está controlado, pero se mantiene alerta por altas temperaturas|Bucaramanga pasó a alerta roja por incendios forestales|Decretan alerta roja en Renca por incendio forestal cercano a sectores poblados|Balance por incendios forestales en Sopó: uno detrás de unas cabañas');
      ck('ni incendios de lugares distintos; los de Sopó sí', inc==='2', inc);
      const chi=junta('China amenaza con represalias si EE.UU. promulga una ley de control de exportaciones|Advierte China represalias a EE.UU. por control de exportaciones|Trump to sign bill tightening chip export controls|China vows to retaliate against US chip export controls');
      ck('y la misma noticia con nombres distintos sigue junta', chi==='4', chi);
      // el 26-dic-2026 la portada traía el mismo buque dos veces, una en cada idioma
      const dos=['Avistan un buque de guerra estadounidense frente a la costa de Cuba|US warship spotted off Cuba as fears of military strike mount','Tragedia en Perú: alud sepulta autobuses y deja 73 muertos|Death toll in Peru rises to 73 after mudslide triggered by heavy rains',
        'Un tercer petrolero se incendia tras chocar con una mina en el estrecho de Ormuz|Iran says more tankers caught fire after hitting mines in Hormuz Strait','Iran-backed Iraqi militia warns residents to move away from U.S. embassy in Baghdad|Pro-iranische Miliz droht mit Angriff auf US-Botschaft in Bagdad'].map(junta);
      ck('el buque, el alud, los petroleros y la milicia salen una sola vez', dos.join()==='2,2,2,2', dos.join());
      const otra=['Tragedia en Perú: alud sepulta autobuses y deja 73 muertos|Rescuers search for survivors after deadly Ecuador landslides','Avistan un buque de guerra estadounidense frente a la costa de Cuba|China desafió las amenazas de Trump y exigió frenar las presiones contra Cuba'].map(junta);
      ck('y lo que solo se parece sigue aparte', otra.join()==='0,0', otra.join());
      const x=ctx.repartir([1,1,1,40,40,99],2,1,83);
      ck('las rayas no se montan, no se salen y no cambian de orden', x.every((v,i)=>v>=1-1e-9&&v<=83+1e-9&&(!i||v-x[i-1]>=2-1e-9)), x.map(v=>v.toFixed(1)).join(' '));
      const izq=CAT.filter(o=>ctx.storyBucket(o)==='izq'&&o.pais==='Colombia').slice(0,4), der=CAT.filter(o=>ctx.storyBucket(o)==='der'&&o.pais==='Colombia');
      const P=E('PORTADA'), h={ids:izq.concat(CAT.filter(o=>ctx.storyBucket(o)==='centro'&&o.pais==='Colombia').slice(0,2)).map(o=>o.id),lados:new Set(['izq','centro']),paises:new Set(['Colombia'])};
      P.con=new Set(h.ids); ck('no acusa a un lado que no miró', ctx.loQueFalta(h).length===0);
      P.con=new Set(h.ids.concat(der.slice(0,3).map(o=>o.id))); ck('sí dice que falta, cuando miró a tres de ese lado', ctx.loQueFalta(h).map(f=>f.lado).join()==='der');
    }

    console.log('[8] De dónde sale el lado de cada medio');
    {
      const af=CAT.filter(o=>ctx.clasificadoPor(o).length).length, nu=CAT.length-af, quien=id=>{ const o=CAT.find(x=>x.id===id); return o?ctx.clasificadoPor(o).join('+'):'?'; };
      ck('reparte los medios entre evaluados afuera y estimados aquí', af>80&&nu>80, af+' y '+nu);
      ck('The Australian: lo evalúa MBFC, aunque AllSides no', /Media Bias/.test(quien('theaustralian'))&&!/AllSides/.test(quien('theaustralian')), quien('theaustralian'));
      // el README y la ficha de la tienda escriben el número: tiene que ser el de hoy
      for(const f of ['README.md','FICHA-GOOGLE-PLAY.md']) ck(f+' dice esos mismos números', rd(f).includes('A '+af+' ') && rd(f).includes('otros '+nu));
      ck('ningún texto dice que a todos los clasifican de afuera', !/no son un juicio de prisma|clasificaciones de sesgo son de terceros/i.test(shell+rd('README.md')+rd('FICHA-GOOGLE-PLAY.md')+rd('privacidad.html')));
      const de=f=>E('desdeCuando')({fundado:f});
      ck('la ficha no pone un año que no hay («desde sin dato»)', de('sin dato')==='' && de('1960-06-15')===', desde 1960' && de('c. 2006')===', desde cerca de 2006');
    }

    console.log('[9] El mapa');
    {
      const mundo=JSON.parse(rd('mundo.json')); MOCK=async(u)=>String(u).includes('mundo.json')?{ok:true,json:async()=>JSON.parse(rd('mundo.json'))}:{ok:false};
      await ctx.cargarMapa();
      const L=(t,id)=>ctx.lugaresDe({title:t,outlet:id||'elpais'});
      ck('trae los países y los departamentos', mundo.paises.length>170&&mundo.deptos.length===33, mundo.paises.length+' y '+mundo.deptos.length);
      ck('«el clima» no es Lima y «la calidad» no es Cali', L('El clima mejora la calidad del aire').length===0, L('El clima mejora la calidad del aire').join());
      ck('el lugar sale del titular, no del medio', L('Gaza amanece sin luz').join()!=='ESP' && L('Gaza amanece sin luz').length===1, L('Gaza amanece sin luz').join());
      ck('«us» no es Estados Unidos y «US» sí', !L('They told us to wait','bbc').includes('USA') && L('US sends aid','bbc').includes('USA'));
      ck('«Valle del Cauca» no es el Cauca', L('Lluvias en el Valle del Cauca','eltiempo').filter(c=>c!=='COL').length===1, L('Lluvias en el Valle del Cauca','eltiempo').join());
    }

    console.log('[10] Archivo, eventos y textos');
    {
      const e=ctx.emisionDe('Despierta America! : KDTV : October 12, 2010 7:00am-10:00am PDT')||{};
      ck('la televisión de antes: programa, canal y día', e.programa==='Despierta America!'&&e.canal==='Univision'&&/2010/.test(e.cuando||''), [e.programa,e.canal,e.cuando].join(' / '));
      const EV=E('EVENTOS'), malos=EV.filter(x=>isNaN(ctx.finDe(x))||ctx.finDe(x)<Date.parse(x.iso));
      ck('todos los eventos con fecha que se entiende', EV.length>0&&!malos.length, malos.map(x=>x.nombre).join(', ')||EV.length+' eventos');
      const vivos=EV.filter(x=>ctx.finDe(x)>Date.now()).length;
      ck('quedan eventos por venir', vivos>=3, vivos+(vivos<6?': toca buscar más':''));
      const docs=E('FEATURED_DOCS'); ck('documentales sin repetir', docs.length>=10&&new Set(docs.map(d=>d.id)).size===docs.length, docs.length+' documentales');
      // el robot se pide cada 20 minutos y GitHub lo corre cada 7 horas: ningún texto puede prometer minutos
      const visible=(shell+rd('privacidad.html')+rd('FICHA-GOOGLE-PLAY.md')).replace(/<!--[\s\S]*?-->/g,'');
      ck('ningún texto promete titulares cada tantos minutos', !/cada \d+ minutos/i.test(visible));
      ck('los botones que aún no sirven arrancan escondidos', ['btnVocesIA','btnDocFeat','btnFcRecent'].every(id=>new RegExp('<button[^>]*id="'+id+'"[^>]*\\bhidden\\b').test(shell)));
      // dos cosas sonando a la vez no se entienden: todo lo que suena calla antes lo demás
      const cuerpo=n=>(appSrcRaw.match(new RegExp('^(?:async )?function '+n+'\\([\\s\\S]*?\\n}','m'))||[''])[0];
      const suena={openLive:'callarRadio',openVideo:'callarRadio',openArchive:'callarRadio',arrancarCanal:'callarRadio',speakText:'callarRadio',playRadio:'callarPantallas'}, gritan=Object.entries(suena).filter(([f,c])=>!cuerpo(f).includes(c+'(')).map(x=>x[0]);
      ck('lo que suena calla lo demás', !gritan.length, gritan.join(', ')||Object.keys(suena).length+' que suenan');
      // el catálogo lo lee el lector: el 25-dic-2026 una ficha decía «corregido (antes IL con extranjero=true, incoherente)»
      const notas=CAT.filter(o=>['dueno','propietario','grupo','financ','interes','duenoPaisNota','fuenteProp'].some(k=>/=true|=false|incoheren|versiones anteriores|confianza baja|por verificar|jul-2026|->/.test(o[k]||''))).map(o=>o.id);
      ck('ninguna ficha enseña una nota de trabajo', !notas.length, notas.join(', '));
      const priv=rd('privacidad.html'), HOSTS={'archive.org':'Internet Archive','ytimg.com':'YouTube','youtube':'YouTube','googleapis.com':'Google','gstatic.com':'Google','anthropic.com':'Anthropic','allorigins':'AllOrigins','raw.githubusercontent':'GitHub','news.google':'Google Noticias','corsproxy':'corsproxy.io','cors.eu.org':'cors.eu.org','rss2json':'rss2json','mymemory':'MyMemory','gdeltproject':'GDELT','codetabs':'CodeTabs','radio-browser':'radio-browser'};
      const olvidados=Object.entries(HOSTS).filter(([h,n])=>(appSrcRaw+rd('portada.js')+rd('mapa.js')+shell).includes(h)&&!priv.includes(n)).map(x=>x[0]);
      ck('la privacidad nombra a todos los que reciben algo', !olvidados.length, olvidados.join(', ')||Object.keys(HOSTS).length+' destinos');
      ck('la privacidad no usa clases de la app que la deforman', !/class="[^"]*\bdocs?\b/.test(priv));
      const larga=(rd('FICHA-GOOGLE-PLAY.md').split('## 3.')[1]||'').match(/```\r?\n([\s\S]*?)\r?\n```/);
      ck('la descripción de la tienda cabe en 4.000 letras', !!larga&&larga[1].length<=4000, larga?larga[1].length+' letras':'no la encontré');
    }

    console.log('\n================ '+pass+' OK · '+fail+' FALLOS ================');
    process.exit(fail?1:0);
  })();
}
