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
    // «reload»: la copia para abrir sin internet no puede salir de lo que el navegador tenía guardado
    caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).catch(()=>{}).then(()=>self.skipWaiting())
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

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET') return;
  let url; try{ url=new URL(req.url); }catch(_){ return; }
  // Otro origen (proxies/fuentes/APIs/YouTube/archive…) → red directa, el SW no se mete
  if(url.origin!==location.origin) return;

  // Mismo origen (todo lo de SHELL): RED PRIMERO —
  // siempre lo último cuando hay señal; si no hay red, la copia cacheada → la app abre offline.
  // «no-cache» pregunta cada vez si el archivo cambió. GitHub Pages deja que el navegador
  // guarde 10 minutos lo que ya bajó, y recién publicado eso mezclaba la página nueva con
  // el código viejo.
  e.respondWith(
    fetch(req,{cache:'no-cache'})
      .then(res=>{ if(res&&res.ok){ const cp=res.clone(); caches.open(CACHE).then(c=>c.put(req,cp)); } return res; })
      .catch(()=>caches.match(req).then(r=> r || caches.match(req,{ignoreSearch:true})).then(r=> r || (req.mode==='navigate' ? caches.match('./noticias.html') : undefined)))
  );
});
