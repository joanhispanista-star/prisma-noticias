// El robot de titulares.
//
// Por qué existe: el navegador no puede leer casi ningún RSS (CORS), así que
// Prisma dependía de "puentes" públicos ajenos. Se murieron tres veces; la
// última, el 14-nov-2026, los cuatro a la vez, y la portada quedó en 15 medios.
// Un servidor no tiene esa restricción. Este script corre en GitHub, les pregunta
// a los 221 medios por su propia puerta y deja UN archivo con los titulares. La
// app lee ese archivo y ya no depende de ningún puente.
//
// CADA CUÁNTO: se le pide a GitHub cada 20 minutos y GitHub lo corre cuando puede.
// Medido el 25-dic-2026 sobre 100 vueltas: una cada 7 horas de mediana (la mejor,
// a las 3; la peor, a las 26). Por eso ningún texto de la app promete minutos, y
// por eso se anota en «directos» qué medios se dejan leer desde el navegador:
// esos los refresca la propia app al abrirse, sin esperar al robot.
//
// El robot no elige ni reescribe nada: copia el titular, el enlace, el resumen
// y la foto tal como los publica cada medio, con el mismo recorte que hacía la
// app. Quién sale y en qué orden lo sigue decidiendo la app, a la vista.
//
// Uso:   node herramientas/robot-titulares.js [carpeta-de-salida]
// Deja:  <salida>/titulares.json   (por defecto, en herramientas/salida/)
// Sin dependencias a propósito: GitHub lo corre sin instalar nada.
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const { titularLimpio, resumen, letras, fotoDe, fotosDelTexto, ES_INDICE } = require('../historias.js');        // qué es un titular y qué no: la misma regla que la app
const SALIDA = path.resolve(process.argv[2] || path.join(__dirname, 'salida'));

const UA = 'Mozilla/5.0 (compatible; PrismaNoticias/1.0; +https://joanhispanista-star.github.io/prisma-noticias/)';
const ESPERA = 12000;        // ms por dirección
const A_LA_VEZ = 12;         // medios en paralelo
const POR_MEDIO = 10;        // titulares que se guardan de cada medio (con 14 el archivo pesaba 589 KB comprimido)
const MAX_DIAS = 4;          // lo más viejo que eso no es portada

/* ---------- utilidades de texto ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…',
  laquo: '«', raquo: '»', iexcl: '¡', iquest: '¿', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú',
  ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', uuml: 'ü', Uuml: 'Ü',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', euro: '€', copy: '©', reg: '®', deg: '°' };
function desEntidades(s) {
  return String(s || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ''; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(+d); } catch (e) { return ''; } })
    .replace(/&([a-zA-Z]+);/g, (m, n) => (n in ENT ? ENT[n] : m));
}
const sinCdata = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
/* igual que stripHtml() de la app: fuera etiquetas, entidades resueltas, espacios en uno.
   Las entidades se resuelven dos veces porque muchos feeds las mandan dobles (&amp;quot;). */
function texto(s) {
  let t = desEntidades(sinCdata(s));
  t = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ');
  return desEntidades(t).replace(/\s+/g, ' ').trim();
}
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function etiqueta(bloque, nombre) {            // contenido de <nombre ...>…</nombre>
  const m = bloque.match(new RegExp('<' + escRe(nombre) + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + escRe(nombre) + '>', 'i'));
  return m ? m[1] : '';
}
function atributo(etq, nombre) {               // valor de nombre="…" dentro de una etiqueta
  const m = etq.match(new RegExp('\\s' + escRe(nombre) + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')', 'i'));
  return m ? desEntidades(m[2] != null ? m[2] : m[3]) : '';
}
const etiquetas = (bloque, nombre) => bloque.match(new RegExp('<' + escRe(nombre) + '(?:\\s[^>]*)?/?>', 'gi')) || [];

/* ---------- la foto, con el mismo orden de preferencia que pickImg() en la app ---------- */
function foto(bloque, descCruda, enlace) {
  const c = [];
  for (const e of etiquetas(bloque, 'media:content')) {
    const u = atributo(e, 'url'), ty = atributo(e, 'type'), me = atributo(e, 'medium');
    if (me === 'image' || /image/.test(ty) || /\.(jpg|jpeg|png|webp)/i.test(u)) c.push(u);
  }
  for (const e of etiquetas(bloque, 'media:thumbnail')) c.push(atributo(e, 'url'));
  for (const e of etiquetas(bloque, 'enclosure')) if (/image/.test(atributo(e, 'type'))) c.push(atributo(e, 'url'));
  for (const e of etiquetas(bloque, 'itunes:image')) c.push(atributo(e, 'href'));
  c.push(...fotosDelTexto(desEntidades(sinCdata(descCruda || ''))));
  for (const u of c) { const limpia = u && fotoDe(u, enlace); if (limpia) return limpia; }
  return '';
}

const SECCION = /\/(mundo|internacional|world|politic[ao]|economi[ao]|business|money|tecnolog[ií]a|technology|tech|ciencia|science|salud|health|deporte|sport|cultura|culture|entertainment|espectaculos|farandula|gente|opinion)\b/i;

/* ---------- RSS o Atom → titulares con la misma forma que usa la app ---------- */
function leerFeed(xml, medioId) {
  const bloques = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  const salida = [];
  for (const b of bloques) {
    const titulo = texto(etiqueta(b, 'title')); if (!titulo) continue;
    let enlace = texto(etiqueta(b, 'link'));
    if (!enlace) {                                   // Atom: <link rel="alternate" href="…"/>
      for (const l of etiquetas(b, 'link')) {
        const rel = atributo(l, 'rel');
        if (!rel || rel === 'alternate') { enlace = atributo(l, 'href'); if (enlace) break; }
      }
    }
    if (!/^https?:\/\//i.test(enlace)) continue;     // sin enlace de verdad no hay nada que citar
    const descCruda = etiqueta(b, 'description') || etiqueta(b, 'summary') || etiqueta(b, 'content:encoded') || etiqueta(b, 'content');
    const fecha = texto(etiqueta(b, 'pubDate') || etiqueta(b, 'published') || etiqueta(b, 'updated') || etiqueta(b, 'dc:date'));
    let ts = fecha ? Date.parse(fecha) : 0; if (isNaN(ts)) ts = 0;
    // Google News añade " - Medio" al final del titular: se quita, como hace la app
    let t = titulo;
    if (enlace.indexOf('news.google.') > -1) t = titulo.replace(/\s+[-–|]\s+[^-–|]{2,45}$/, '').trim() || titulo;
    const cats = [];
    for (const m of b.matchAll(/<category(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/category>)/gi)) {
      const c = (atributo(m[0], 'term') || texto(m[1] || '')).trim().toLowerCase();
      if (c) cats.push(c);
      if (cats.length >= 6) break;
    }
    const secc = (enlace.match(SECCION) || [])[1]; if (secc) cats.push(secc.toLowerCase());
    salida.push({ title: t, link: enlace, desc: resumen(texto(descCruda), t), ts, img: foto(b, descCruda, enlace), outlet: medioId, cats });
  }
  return salida;
}

/* ---------- los videos: el feed público de cada canal de YouTube ----------
   Video y Shorts pedían estos mismos feeds por puente, canal por canal, desde el
   teléfono de cada lector. Son 49 direcciones fijas: las lee el robot de una vez.
   No se guarda la miniatura: sale del identificador del video
   (i.ytimg.com/vi/<id>/hqdefault.jpg) y así el archivo pesa la mitad. */
const VIDEOS_POR_CANAL = 6, SHORTS_POR_CANAL = 4;
function leerVideos(xml, medioId) {
  const bloques = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  const salida = [];
  for (const b of bloques) {
    const vid = texto(etiqueta(b, 'yt:videoId'));
    if (!/^[\w-]{11}$/.test(vid)) continue;          // un identificador de YouTube mide 11, siempre
    const title = texto(etiqueta(b, 'title')); if (!title) continue;
    salida.push({ vid, title, pub: Date.parse(texto(etiqueta(b, 'published'))) || 0, outlet: medioId });
  }
  return salida;
}
/* El 14-nov-2026 YouTube contestaba 404 a TODOS los feeds de canal (por id, por
   usuario y por lista, con cualquier identificación), mientras la página normal
   del canal respondía bien. Cuando eso pasa no tiene sentido preguntar canal por
   canal en cada vuelta: tras 8 errores seguidos se deja de preguntar en esta vuelta.
   En la siguiente se vuelve a probar, así que si el feed regresa, entra solo. */
let erroresSeguidosYT = 0;
const YT_CORTE = 8;
async function canal(o) {
  if (erroresSeguidosYT >= YT_CORTE) return { id: o.id, videos: [], shorts: [], error: 'no se preguntó: YouTube no está entregando feeds' };
  const r = await pedir('https://www.youtube.com/feeds/videos.xml?channel_id=' + o.yt);
  if (r.error) { erroresSeguidosYT++; return { id: o.id, videos: [], shorts: [], error: r.error }; }
  erroresSeguidosYT = 0;
  const videos = leerVideos(r.xml, o.id).sort((a, b) => b.pub - a.pub).slice(0, VIDEOS_POR_CANAL);
  /* Los Shorts de verdad. La pestaña Shorts enseñaba los videos normales
     recortados a lo alto, bajo el letrero «Noticias en 60 segundos». YouTube
     guarda los cortos de cada canal en una lista aparte, cuyo nombre es UUSH más
     el código del canal sin «UC». Canal sin cortos → 404, y no es un error. */
  const s = await pedir('https://www.youtube.com/feeds/videos.xml?playlist_id=UUSH' + o.yt.slice(2));
  const shorts = s.error ? [] : leerVideos(s.xml, o.id).sort((a, b) => b.pub - a.pub).slice(0, SHORTS_POR_CANAL);
  return { id: o.id, videos, shorts, error: videos.length ? null : 'canal sin videos' };
}

/* ---------- los desmentidos: lo último de los verificadores profesionales ----------
   En la app esto eran 10 búsquedas en Google News por puente, desde el teléfono
   de cada lector. La lista es fija, así que las hace el robot.
   OJO: esta lista tiene que ser la misma que FACTCHECK en app.js (la app pone el
   nombre y la bandera; aquí solo hace falta el dominio y el idioma). El
   verificador comprueba que no se desparejen. */
const VERIFICADORES = [
  ['colombiacheck.com', 'es'], ['lasillavacia.com/detector-de-mentiras', 'es'], ['maldita.es', 'es'], ['newtral.es', 'es'],
  ['chequeado.com', 'es'], ['factual.afp.com', 'es'], ['verifica.efe.com', 'es'],
  ['snopes.com', 'en'], ['politifact.com', 'en'], ['fullfact.org', 'en'],
];
const POR_VERIFICADOR = 3;
/* Google mezcla con los chequeos las páginas de ÍNDICE del propio verificador
   («Chequeos: Inchequeable (página 3)», «calabazas Archives») y hasta su buscador: el
   25-dic-2026 las tres de PolitiFact eran la palabra «Search». No son desmentidos y bajo
   ese rótulo engañan. Pasan por la misma regla que los titulares, que mira la forma y
   nunca de qué trata: sigue siendo el verificador quien decide qué chequea. */
function leerGoogle(xml) {                    // un resultado de Google News → {title, link, ts, src}
  const salida = [];
  for (const b of (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [])) {
    const link = texto(etiqueta(b, 'link')); if (!/^https?:\/\//i.test(link)) continue;
    const title = texto(etiqueta(b, 'title')).replace(/\s+[-–|]\s+[^-–|]{2,45}$/, '').trim(); if (!title) continue;
    salida.push({ title, link, ts: Date.parse(texto(etiqueta(b, 'pubDate'))) || 0, src: texto(etiqueta(b, 'source')) });
  }
  return salida;
}
async function verificador([dominio, idioma]) {
  const L = idioma === 'en' ? ['en-US', 'US', 'US:en'] : ['es-419', 'CO', 'CO:es-419'];
  const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent('site:' + dominio + ' when:20d') + '&hl=' + L[0] + '&gl=' + L[1] + '&ceid=' + L[2];
  const r = await pedir(url);
  if (r.error) return [];
  return leerGoogle(r.xml).map(a => Object.assign(a, { title: titularLimpio(a.title, { nombre: dominio.split('.')[0], sitio: dominio, lang: idioma }) }))
    .filter(a => a.title).sort((a, b) => b.ts - a.ts)
    .slice(0, POR_VERIFICADOR).map(a => Object.assign(a, { d: dominio }));
}

/* Las letras. No todos los feeds vienen en UTF-8: Reforma, Folha y Global Times
   mandan ISO-8859-1, y leídos como UTF-8 cada tilde se volvía un rombo («ap�s
   tr�s», en la primera tarjeta de la portada). No basta con creerle a la
   cabecera, porque muchos servidores mienten; pero un texto con tildes en
   ISO-8859-1 casi nunca es UTF-8 válido, así que se prueba UTF-8 estricto y, si
   no cuadra, se usa lo que declara el feed. */
function decodificar(bytes, tipo) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { /* no es UTF-8 */ }
  const inicio = Buffer.from(bytes.slice(0, 300)).toString('latin1');
  const dice = [(String(tipo || '').match(/charset=["']?([^;"'\s]+)/i) || [])[1], (inicio.match(/encoding=["']([^"']+)/i) || [])[1]]
    .find(x => x && !/^utf-?8$/i.test(x));
  try { return new TextDecoder(dice || 'windows-1252').decode(bytes); } catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
}
const ORIGEN = 'https://joanhispanista-star.github.io';      // desde dónde pide la app: para saber quién la deja leer en directo
async function pedir(url, comoLaApp) {
  const c = new AbortController(); const to = setTimeout(() => c.abort(), ESPERA);
  try {
    const cabeceras = { 'User-Agent': UA, 'Accept': 'application/rss+xml,application/atom+xml,application/xml,text/xml,*/*' };
    if (comoLaApp) cabeceras.Origin = ORIGEN;
    const r = await fetch(url, { signal: c.signal, redirect: 'follow', headers: cabeceras });
    if (!r.ok) return { error: 'responde ' + r.status };
    const permiso = r.headers.get('access-control-allow-origin');
    return { xml: decodificar(await r.arrayBuffer(), r.headers.get('content-type')), directo: permiso === '*' || permiso === ORIGEN };
  } catch (e) { return { error: e.name === 'AbortError' ? 'no contesta en ' + ESPERA / 1000 + ' s' : ((e.cause && e.cause.code) || e.message) }; }
  finally { clearTimeout(to); }
}

/* La foto que solo se dejaba pedir grande. El Universo y El Financiero publican la dirección
   vieja de su sistema de fotos (/resizer/<firma>=/…), que contesta 403 si se le pide otro ancho:
   el 26-dic-2026 una sola pesaba 1,2 MB en la portada del teléfono, más que todas las demás
   juntas. Esa dirección manda a la nueva (/resizer/v2/…?auth=…), que sí deja (fotoChica, en
   historias.js). El navegador no puede ver a dónde manda sin bajarla; aquí se pregunta solo por
   la cabecera. Si el medio no contesta, queda la dirección que él publicó. */
const FIRMADA = /^https:\/\/[^/]+\/resizer\/(?!v2\/)[^/]+=\//, NUEVA = /^https:\/\/[^/]+\/resizer\/v2\//;
async function aDondeManda(url, traer = fetch) {
  let u = url;
  for (let salto = 0; salto < 4; salto++) {
    const c = new AbortController(); const to = setTimeout(() => c.abort(), ESPERA);
    try {
      const r = await traer(u, { method: 'HEAD', redirect: 'manual', signal: c.signal, headers: { 'User-Agent': UA } });
      const l = r.headers.get('location'); if (!l) return url;
      u = new URL(l, u).href; if (NUEVA.test(u)) return u;
    } catch (e) { return url; }
    finally { clearTimeout(to); }
  }
  return url;
}
async function seguirFotos(items, traer) {
  const l = items.filter(a => FIRMADA.test(a.img || '')); let i = 0, listas = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (i < l.length) {
    const a = l[i++], u = fotoDe(await aDondeManda(a.img, traer), a.link);
    if (u && u !== a.img) { a.img = u; listas++; }
  } }));
  return { firmadas: l.length, listas };
}

async function medio(o) {
  let ultimo = 'sin RSS en el catálogo';
  for (const url of (o.rss || [])) {
    let r = await pedir(url, true);
    if (r.error) r = await pedir(url);               // hay servidores que rechazan un Origin que no conocen
    if (r.error) { ultimo = r.error; continue; }
    let items = leerFeed(r.xml, o.id);
    if (!items.length) { ultimo = 'feed vacío'; continue; }
    items = items.map(a => Object.assign(a, { title: titularLimpio(a.title, o, a.link), desc: letras(a.desc) })).filter(a => a.title);
    if (!items.length) { ultimo = 'el feed solo trae páginas de sección'; continue; }
    // Sin fecha no se sabe si es de hoy. El único feed que venía así, el 25-dic-2026, era el
    // viejo de CNN: seis anuncios de tarjetas de crédito de 2022 pasando por titulares.
    items = items.filter(a => a.ts);
    if (!items.length) { ultimo = 'el feed no dice de cuándo es cada noticia'; continue; }
    const limite = Date.now() - MAX_DIAS * 864e5;
    items = items.filter(a => a.ts >= limite).sort((a, b) => b.ts - a.ts).slice(0, POR_MEDIO);
    if (!items.length) { ultimo = 'solo noticias de hace más de ' + MAX_DIAS + ' días'; continue; }
    // «directo» solo si es su primera dirección: es la que la app va a pedir
    return { id: o.id, items, via: /news\.google\./.test(url) ? 'google' : 'propio', directo: !!r.directo && url === o.rss[0] };
  }
  return { id: o.id, items: [], error: ultimo };
}

async function main() {
  const CAT = JSON.parse(fs.readFileSync(path.join(DIR, 'catalogo.json'), 'utf8'));
  const t0 = Date.now();
  const res = []; let i = 0;
  await Promise.all(Array.from({ length: A_LA_VEZ }, async () => { while (i < CAT.length) res.push(await medio(CAT[i++])); }));
  const orden = Object.fromEntries(CAT.map((o, n) => [o.id, n]));
  res.sort((a, b) => orden[a.id] - orden[b.id]);

  const con = res.filter(r => r.items.length), sin = res.filter(r => !r.items.length);
  const items = con.flatMap(r => r.items);
  const fotos = await seguirFotos(items);

  // los videos van después y con menos prisa: a YouTube no le gustan las ráfagas
  const conCanal = CAT.filter(o => o.yt), canales = []; let j = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (j < conCanal.length) canales.push(await canal(conCanal[j++])); }));
  canales.sort((a, b) => orden[a.id] - orden[b.id]);
  const shorts = canales.flatMap(c => c.shorts), esCorto = new Set(shorts.map(v => v.vid));
  const videos = canales.flatMap(c => c.videos).filter(v => !esCorto.has(v.vid));      // el feed del canal los trae revueltos

  const desmentidos = (await Promise.all(VERIFICADORES.map(verificador))).flat();
  const doc = {
    v: 1,
    generado: new Date().toISOString(),
    medios: con.map(r => r.id),                                  // quiénes respondieron en esta vuelta
    faltan: Object.fromEntries(sin.map(r => [r.id, r.error])),   // y quiénes no, con su motivo
    directos: con.filter(r => r.directo).map(r => r.id),         // a quiénes puede leer la app sin intermediario
    items,
    videos,                                                      // {vid,title,pub,outlet}: lo último de cada canal
    shorts,                                                      // lo mismo, pero de su lista de Shorts
    desmentidos,                                                 // {title,link,ts,src,d}: lo último de cada verificador
  };
  if (!fs.existsSync(SALIDA)) fs.mkdirSync(SALIDA, { recursive: true });
  const cuerpo = JSON.stringify(doc);
  fs.writeFileSync(path.join(SALIDA, 'titulares.json'), cuerpo);

  const porGoogle = con.filter(r => r.via === 'google').length;
  console.log('Robot de titulares · ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  console.log('  medios con noticias : ' + con.length + ' de ' + CAT.length + '   (' + (con.length - porGoogle) + ' por su RSS, ' + porGoogle + ' por Google News)');
  console.log('  titulares           : ' + items.length);
  console.log('  con foto            : ' + Math.round(items.filter(a => a.img).length / (items.length || 1) * 100) + ' %');
  console.log('  fotos firmadas      : ' + fotos.firmadas + ', y ' + fotos.listas + ' ya se dejan pedir en pequeño');
  console.log('  se leen en directo  : ' + doc.directos.length + ' (la app los refresca al abrirse)');
  console.log('  letras rotas        : ' + items.filter(a => /\uFFFD|ï¿½|[ÃÂ][\u0080-\u00BF]/.test(a.title + a.desc)).length);
  console.log('  shorts              : ' + shorts.length + ' de ' + new Set(shorts.map(v => v.outlet)).size + ' canales');
  console.log('  videos              : ' + videos.length + ' de ' + canales.filter(c => c.videos.length).length + ' canales (de ' + conCanal.length + ')');
  console.log('  desmentidos         : ' + desmentidos.length + ' de ' + new Set(desmentidos.map(x => x.d)).size + ' verificadores (de ' + VERIFICADORES.length + ')');
  console.log('  peso                : ' + Math.round(cuerpo.length / 1024) + ' KB');
  // Si YouTube no le contesta al robot NO se cancela la vuelta: los titulares valen
  // por sí solos, y la app pide por su cuenta los videos que falten.
  const sinVideo = canales.filter(c => !c.videos.length);
  if (sinVideo.length) console.log('  canales sin videos (' + sinVideo.length + '): ' + sinVideo.slice(0, 8).map(c => c.id + ' → ' + c.error).join(' · '));
  if (sin.length) {
    const motivos = {}; sin.forEach(r => { motivos[r.error] = (motivos[r.error] || 0) + 1; });
    console.log('  sin noticias (' + sin.length + '): ' + Object.entries(motivos).sort((a, b) => b[1] - a[1]).map(([m, n]) => n + ' ' + m).join(' · '));
  }
  // Si casi nadie contesta, lo roto es el robot (o la red de GitHub), no el mundo:
  // mejor no publicar y que la app siga con el archivo anterior.
  if (con.length < 60) { console.error('✖ Solo ' + con.length + ' medios: no se publica esta vuelta.'); process.exit(1); }
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { leerFeed, leerVideos, leerGoogle, decodificar, VERIFICADORES, ES_INDICE, texto, foto, seguirFotos };
