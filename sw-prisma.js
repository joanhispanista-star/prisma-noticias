/* Prisma · Noticias del mundo — service worker
   Hace la app INSTALABLE en el escritorio y que funcione SIN internet una vez abierta.
   Archivo propio de Prisma (NO es el sw.js de MATRIX). Caché con nombre propio.
   Diseño seguro: solo toca peticiones del MISMO origen (el cascarón HTML);
   los puentes, letras, traductores, radio, archivo y YouTube (todos de otro
   origen) pasan DIRECTOS a la red sin que el SW los intercepte ni los cachee. */
/* El número de la versión va aquí y en las direcciones de noticias.html y privacidad.html
   (app.js?v=5). GitHub Pages deja que el navegador guarde 10 minutos cada archivo: sin el
   número, quien acababa de entrar recibía la página nueva con el código viejo. Al publicar
   un cambio se sube en los tres sitios; el verificador avisa si se olvida. */
const V=5, CACHE='prisma-shell-v'+V;
/* Si aquí falta un archivo de los que carga noticias.html, la app no abre sin internet.
   El verificador compara las dos listas. */
const SHELL=['./','./index.html','./noticias.html','./privacidad.html','./catalogo.json','./envivo.json',
             './mundo.json','./manifest.webmanifest','./icono-512.png',
             ...['estilos.css','historias.js','portada.js','mapa.js','app.js'].map(f=>'./'+f+'?v='+V)];

self.addEventListener('install',e=>{
  e.waitUntil(
    // «no-cache» pregunta si cada archivo cambió: la copia no sale de algo viejo que el navegador
    // tuviera guardado, y lo que acaba de bajar la página no se baja otra vez
    caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'no-cache'})))).catch(()=>{}).then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',e=>{
  e.waitUntil(
    caches.keys()
      .then(ks=>Promise.all(ks.map(k=>k===CACHE?null:caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});

// kill-switch / actualización forzada desde la página si hiciera falta
self.addEventListener('message',e=>{ if(e.data==='skipWaiting') self.skipWaiting(); });

const PLAZO=3500;
const guardar=(req,res)=>{ if(res&&res.ok){ const cp=res.clone(); caches.open(CACHE).then(c=>c.put(req,cp)); } return res; };
const copia=req=>caches.match(req).then(r=>r||caches.match(req,{ignoreSearch:true})).then(r=>r||(req.mode==='navigate'?caches.match('./noticias.html'):undefined));

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET') return;
  let url; try{ url=new URL(req.url); }catch(_){ return; }
  // Otro origen (proxies/fuentes/APIs/YouTube/archive…) → red directa, el SW no se mete
  if(url.origin!==location.origin) return;

  /* El diseño y el código llevan el número de la versión (app.js?v=5): salen de la copia, sin
     esperar a la señal, y por detrás se pregunta si cambiaron. Así una copia que hubiera quedado
     mala se arregla sola a la siguiente visita. Si el código de esta versión no está ni llega, se
     devuelve un error y la página lo dice: con el de otra versión salía la portada vacía. En
     «localhost», donde se trabaja, no aplica: un cambio sin número nuevo no se vería. */
  if(url.searchParams.has('v')&&location.hostname!=='localhost'){
    const nueva=fetch(req,{cache:'no-cache'}).then(res=>guardar(req,res));
    e.respondWith(caches.match(req).then(r=>r||nueva).catch(()=>/\.js$/.test(url.pathname)?Response.error():copia(req)));
    e.waitUntil(nueva.catch(()=>{}));
    return;
  }
  /* Todo lo demás, de la RED: siempre lo último cuando hay señal. «no-cache» porque GitHub
     Pages deja que el navegador guarde 10 minutos lo que ya bajó. Si no hay red, o si en
     tres segundos y medio no contesta, sale la copia, y lo que llegue tarde queda guardado
     para la próxima. */
  const red=fetch(req,{cache:'no-cache'}).then(res=>guardar(req,res));
  const lenta=new Promise(r=>setTimeout(r,PLAZO)).then(()=>copia(req)).then(r=>r||red);
  e.respondWith(Promise.race([red,lenta]).catch(()=>copia(req)));
  e.waitUntil(red.catch(()=>{}));
});
