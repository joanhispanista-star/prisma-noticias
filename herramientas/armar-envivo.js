// Arma envivo.json: la lista de canales de noticias que Prisma ofrece para VER.
// No decide por el título ni por fama: parte de lo MEDIDO por
//   1) comprobar-envivo.js   → quién está en vivo
//   2) comprobar-senales.js  → cuánto lleva al aire (24 h+ = señal permanente)
//   3) resolver-canales.js   → canales de fuera del catálogo, verificados
// y aplica unas pocas decisiones a mano, cada una con su motivo escrito.
// Uso:  node herramientas/armar-envivo.js              → enseña cómo quedaría
//       node herramientas/armar-envivo.js --escribir   → además lo guarda
// Sin --escribir no toca nada: las mediciones guardadas aquí son de agosto de 2026
// y las carátulas (`vid`) de envivo.json son de diciembre. Se escribe después de
// volver a medir, no antes.
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const leer = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const CAT = JSON.parse(fs.readFileSync(path.join(DIR, 'catalogo.json'), 'utf8'));
const byId = Object.fromEntries(CAT.map(o => [o.id, o]));

// --- decisiones a mano, con motivo (lo que la medición sola no puede saber) ---
const FUERA = {
  cgtn:        'su señal permanente no es de noticias, es un canal de viajes por China',
  France24_es: 'el canal se llama Español pero emite en francés: duplica a France 24',
};
// canales que reinician su emisión cada día, así que nunca llegan a 24 h seguidas
// aunque son señales continuas. Se incluyen habiéndolos visto en vivo.
const DENTRO_IGUAL = { ABCNews: 'reinicia la emisión cada día; se vio en vivo' };
// a qué medio del catálogo pertenece cada canal de fuera (para heredar su sesgo:
// es el MISMO emisor en otro idioma, no una atribución inventada)
const MEDIO = { cnnee:'cnn', dwespanol:'dw', aljazeera:'aljazeeraar', africanews:'africanews', ABCNews:'abcnews', citytv:'eltiempo' };
const IDIOMA = { cnnee:'es', dwespanol:'es', aljazeera:'ar', africanews:'fr', NoticiasCaracol:'es', ntn24:'es', ABCNews:'en',
                 nhk:'en', euronews:'es', aljz:'en', bloomberg:'en', dw:'en', rtve:'es', france24:'en', cnn:'en',
                 trt:'en', milenio:'es', eltiempo:'es', citytv:'es', rcnnoticiasrcn:'es' };
// CityTv va por su identificador: hasta diciembre estaba puesto en el catálogo como si
// fuera el canal de El Tiempo, y es otro canal del mismo dueño
const CITYTV = 'UCv5Oy_TJFvGKXjeNzzJE_PQ';
const NOMBRE = { [CITYTV]:'CityTv, de El Tiempo', euronews:'Euronews en español', rcnnoticiasrcn:'Noticias RCN', rtve:'Canal 24 Horas, de RTVE',
                 cnn:'CNN', aljazeera:'Al Jazeera (árabe)', dwespanol:'DW Español', cnnee:'CNN en Español', africanews:'Africanews' };
// los que no están en el catálogo no heredan país: se les pone a mano
const PAIS = { NoticiasCaracol:'Colombia', ntn24:'Colombia' };

const salida = [];
const fuera = [];

// 1) los del catálogo
for (const r of leer('senales-resultado.json')) {
  if (!r.senal) continue;
  if (FUERA[r.id]) { fuera.push([r.nombre, FUERA[r.id]]); continue; }
  const o = byId[r.id];
  salida.push({ canal: r.yt, nombre: NOMBRE[r.yt] || NOMBRE[r.id] || r.nombre, medio: r.id,
                pais: o ? o.pais : '', region: o ? o.region : '', lang: IDIOMA[r.id] || '',
                vid: r.vid, horas: r.horasAlAire || 0 });
}
// 2) los resueltos por arroba
for (const r of leer('canales-resueltos.json')) {
  if (r.error || !r.canal) continue;
  if (FUERA[r.arroba]) { fuera.push([r.nombre, FUERA[r.arroba]]); continue; }
  if (!r.senal && !DENTRO_IGUAL[r.arroba]) continue;
  if (salida.some(x => x.canal === r.canal)) continue;
  const m = MEDIO[r.arroba] || null, o = m ? byId[m] : null;
  salida.push({ canal: r.canal, nombre: NOMBRE[r.canal] || NOMBRE[r.arroba] || r.nombre, medio: m,
                pais: o ? o.pais : PAIS[r.arroba] || '', region: o ? o.region : '', lang: IDIOMA[r.arroba] || '',
                vid: r.vid, horas: r.horasAlAire || 0 });
}

// el español primero (es la audiencia de Prisma), luego por antigüedad de la señal
const peso = l => (l === 'es' ? 0 : l === 'en' ? 1 : 2);
salida.sort((a, b) => peso(a.lang) - peso(b.lang) || b.horas - a.horas);

for (const c of salida) console.log('  ' + (c.lang || '--') + '  ' + c.nombre.padEnd(26) + (c.medio ? ('lado de ' + c.medio) : 'sin clasificar').padEnd(22) + (c.horas ? Math.round(c.horas / 24) + ' días al aire cuando se midió' : ''));
if (fuera.length) { console.log('\nDejados fuera a propósito:'); fuera.forEach(([n, m]) => console.log('  ✖ ' + n.padEnd(24) + m)); }

/* Las horas sirven para escoger y para ordenar, y no van en el archivo: son la medida
   de un día. Con ellas adentro, la app siguió diciendo «293 días al aire» de agosto a
   diciembre de 2026. */
const MINIMO = 10;
if (salida.length < MINIMO) {
  console.log('\nSolo salieron ' + salida.length + ' canales y lo normal son 19: la medición falló (YouTube no contestó, o cambió su página). No se escribe nada.');
  process.exit(1);
}
if (!process.argv.includes('--escribir')) { console.log('\n' + salida.length + ' canales. No se guardó nada: para guardarlo, --escribir.'); process.exit(0); }
fs.writeFileSync(path.join(DIR, 'envivo.json'), JSON.stringify(salida.map(({ horas, ...c }) => c), null, 1));
console.log('\nenvivo.json: ' + salida.length + ' canales guardados');
