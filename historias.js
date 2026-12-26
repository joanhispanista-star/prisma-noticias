/* ============================================================
   PRISMA · qué titulares hablan del mismo hecho
   ============================================================
   De aquí sale la portada, así que aquí es donde alguien podría hacer trampa.
   Por eso son cuentas y nada más: no hay temas favoritos, ni medios que pesen
   más, ni palabras prohibidas. Con los mismos titulares el resultado es siempre
   el mismo, y cualquiera puede repetirlo.

   Cómo se decide que dos titulares cuentan lo mismo:
     1. Se queda uno con las palabras que dicen algo (fuera «el», «the», «dice»).
     2. Una palabra vale más cuanto más rara es hoy: «Munyai» pesa mucho porque
        está en 6 titulares; «presidente», poco, porque está en 90.
     3. Si comparten al menos dos palabras y pesan lo suficiente, van juntos.
     4. Para entrar a un grupo hay que parecerse al grupo ENTERO, no a uno solo:
        así una cadena de parecidos no termina uniendo dos noticias distintas.
     5. Si los dos nombran gente o lugares y no coinciden en ninguno, no van juntos
        aunque usen las mismas palabras: un temblor en Perú no es el de Chile.

   Antes esto miraba solo los 220 titulares más recientes y pedía 3 palabras
   iguales. El 25-dic-2026, con 1.889 titulares, encontraba 8 historias; la que
   más, con 3 medios. Con este, 9 medios de 6 países contando la bendición del
   papa en tres idiomas. Ese mismo día, ya con los 199 medios que contestan, salen
   95 historias, y la mayor la cuentan 23 medios de 15 países en tres idiomas.

   No toca el DOM: lo corren igual la app, el verificador y quien quiera
   comprobarlo con `node`.
   ============================================================ */
const HISTORIAS=(()=>{
"use strict";

/* palabras que no dicen de qué trata un titular, en los idiomas de los medios */
const VACIAS=new Set((
 // español
 'de la el en los las un una unos unas del al y o e u que se su sus por para con sin como mas pero es son fue ser ha han hay lo le les ya no si esta este esto estos estas ese esa eso entre sobre tras desde hasta cuando donde quien quienes cual cuales porque segun tambien muy todo toda todos todas otro otra otros otras sera seran tiene tienen hace hacen dice dicen asi solo ante bajo cada durante mientras aun hoy ayer manana ano anos dia dias mes meses semana vez dos tres cuatro cinco primer primera nuevo nueva nuevos nuevas gran mejor peor podria puede pueden estan estaba era eran nos fueron sido habia esos esas aqui alla cuanto cuantos conozca sepa asegura afirma confirma revela anuncia pide '
 // inglés
 +'the of and to in a for on with is are was were be been has have had his her its their our your my from by at as an it this that these those who what when where why how will would could should can may might not no new more most after before over under into out up down about against between during than then they them he she we you i or but if so just one two three first last says say said get gets got amid via off all some any other also still very back here there tells told make makes made take takes set year years day days week today '
 // francés
 +'les des du une et au aux dans pour par sur avec est sont ont qui ce cette ces son sa ses plus pas ne il elle ils apres avant '
 // portugués
 +'os as um uma dos das na nos nas em com mais nao foi sao ao aos seu sua seus suas pelo pela ate apos diz '
 // alemán
 +'der die das und den von zu mit auf fur ist im dem nicht ein eine einer als auch an werden aus er hat dass sie nach bei uber '
 // italiano y neerlandés
 +'il gli di da che non per della dei delle sono piu come ma het een van op voor met niet zijn naar '
 // oficio: palabras que hablan del formato y no del hecho
 +'video videos foto fotos imagenes vivo directo ultima ultimas hora noticias noticia news live update updates watch opinion editorial exclusive exclusiva exclusivo analysis analisis minuto resultados podcast photos pictures cartoon breaking report reports'
).split(/\s+/).filter(Boolean));

/* El mismo nombre escrito en otro idioma. Es traducción, no selección: sin esto
   «Finlandia» y «Finland» serían dos noticias. Cada renglón es una sola palabra. Los
   que van antes de «papa» son lugares; los demás, palabras corrientes. Las de todos los
   días no van («militar», «amenaza», «deslizamiento»): el 26-dic-2026, puestas aquí, les
   quitaron peso a las que sí distinguen y desarmaron la historia del alud de Perú. */
const IGUAL={}, LUGARES=new Set(), CORRIENTES=new Set();
(`ucrania ukraine ucraina ukrainian ukrainians ucraniano ucranianos ucraniana ukrainien|rusia russia russie russland ruso rusos rusa rusas russian russians russo russa russe russes russische|usa eeuu eua american americans estadounidense estadounidenses americano|china chine cina chino chinos chinese chines|israel israele israeli israelis israelies|gaza gazati gazaties|iran iranian iranians irani iranies iranische iranischen iranien|uk britain british britanico britanicos britanica|alemania germany allemagne deutschland alemanha german germans aleman alemanes|francia france franca frankreich french frances franceses|espana spain espagne espanha spanish espanol espanoles|italia italy italie italian italianos italiano|japon japan japao japanese japones japoneses|india inde indian indians|mexico mexique mexican mexicano mexicanos|brasil brazil bresil brazilian brasileno brasilenos|colombia colombie colombian colombians colombiano colombianos colombiana colombianas|venezuela venezuelan venezuelans venezolano venezolanos|peru peruvian peruano peruanos|chile chili chilean chileno chilenos|argentina argentine argentinos argentino|cuba cuban cubans cubano cubanos|ecuador ecuadorian ecuatoriano ecuatorianos|bolivia bolivian boliviano|paraguay paraguayo paraguayos|uruguay uruguayo|panama panameno|haiti haitian haitiano|siria syria syrie syrian syrians sirio sirios|turquia turkey turquie turkish turco turcos turkiye turkei|egipto egypt egypte egyptian egipcio|corea korea coree korean coreano coreana|taiwan taiwanese taiwanes|polonia poland pologne polen polish polaco|finlandia finland finlande finnish finlandes finnland|suecia sweden suede swedish sueco|noruega norway norvege norwegian noruego|dinamarca denmark danemark danish danes|grecia greece grece greek griego|suiza switzerland suisse swiss suizo schweiz|belgica belgium belgique belgian belga|paises_bajos netherlands holanda dutch|hungria hungary hongrie hungarian hungaro|rumania romania roumanie|serbia serbian serbio|libano lebanon liban lebanese libanes|irak iraq iraqi iraqui|arabia saudi saudita saudi|yemen yemeni|jordania jordan jordanie|catar qatar qatari|afganistan afghanistan afghan afgano|pakistan pakistani|sudan soudan sudanese sudanes|etiopia ethiopia ethiopie|sudafrica southafrica sudafricano sudafricana|nigeria nigerian nigeriano|kenia kenya kenyan|congo congolese|marruecos morocco maroc|argelia algeria algerie|filipinas philippines filipino|indonesia indonesian indonesio|tailandia thailand thai|vietnam vietnamese vietnamita|birmania myanmar|australia australian australians australiano|groenlandia greenland groenland|canada canadian canadians canadiense canadienses|europa europe european europeo europea europeos|vaticano vatican|otan nato|onu un nnuu|ue eu|moscu moscow moscou moskau|kiev kyiv|londres london|pekin beijing|tokio tokyo|bagdad baghdad|habana havana havane|ormuz hormuz|nueva_york newyork|ginebra geneva geneve|bruselas brussels bruxelles|papa pope pape pontifice|leon leo|carlos charles|navidad christmas noel natal weihnachten navidena navideno navidenos navidenas|tregua truce treve ceasefire|terremoto earthquake seisme sismo temblor quake|guerra war guerre krieg wars guerras|paz peace paix frieden|muerte muertos muerto muerta muertes dead deaths death killed mortos morts mort fallecidos fallecio fallece mueren muere murio dies died die kills kill matan mata mato morre|presidente president presidential presidencial|elecciones elections election eleicoes eleccion electoral|policia police polizia|incendio fire incendie incendios fires wildfire fogo|tormenta storm storms tempestade tempete temporal|inundaciones floods flood flooding inondations enchentes inundacion crue|huelga strike greve paro|ataque attack attaque ataques attacks atentado attacked angriff angriffe|accidente crash accident acidente crashes|avion plane aircraft aviao aeroplane jet|misil missile misiles missiles|crucero cruise|rey king roi rei konig|reina queen reine rainha|hacker hackers hackeado hackeados hackearon hackeo ciberataque cyberattack hacked hacking|mensaje message mensagem|bendicion blessing benediction bencao|ninos children enfants criancas nino child|mujer woman women femme mulher mujeres|hombre man men homme homem hombres|gobierno government gouvernement governo|tribunal court corte cour|juez judge juge juiz|ley law loi lei|petroleo oil petrole|aranceles tariffs tariff tarifas arancel|banco bank banque bancos banks|economia economy economie|inteligencia_artificial ai ia|vuelo flight vol voo vuelos flights|barco ship boat navire buque navio ships|drone drones dron|bomba bomb bombe bombs bombas|hospital hopital hospitals|escuela school ecole escola schools|frontera border frontiere fronteira|ejercito army armee exercito|rehenes hostages hostage otages|migrantes migrants migrant migrante imigrantes immigrants|acuerdo deal agreement accord acordo|objeto object objet|ultima_cena supper|ganador winner|loteria lottery loterie|viaje travel viajes viajeros travelers travellers voyage|invierno winter invernal hiver inverno|nieve snow neige neve|cancelar canceled cancelled cancelados canceladas cancelan cancela cancelado annules|acusar accuse accuses acusa acusan accusing accusations acusaciones|violar violating violated violations violation violaciones|hallar found hallan hallaron encuentran encontraron|herido injured heridos blesses feridos wounded|detenido arrested detenidos arrestado arrests arrest capturado capturan capturaron captura|explosion blast explosao explosiones|tiroteo shooting shootings balacera fusillade|
milicia militia miliz milice milicias militias|embajada embassy botschaft ambassade embaixada ambasciata|
petrolero tanker tankers petroleros petrolier petroliers|mina mine mines minas|estrecho strait|autobus bus buses autobuses|
alud mudslide mudslides aludes|anciano elderly ancianos ancianas idosos|
avistar spotted avistan avistado avistaron avistamiento|helicoptero helicopter helicoptere hubschrauber helicopters helicopteros|
submarino submarine submarines submarinos|soldado soldier soldiers soldados soldat soldats|
huracan hurricane ouragan|volcan volcano`)
 .split('|').forEach(g=>{ const w=g.trim().split(/\s+/); w.forEach(x=>{ if(!IGUAL[x]) IGUAL[x]=w[0]; });
   (CORRIENTES.size||w[0]==='papa'?CORRIENTES:LUGARES).add(w[0]); });

/* nombres de varias palabras: se juntan antes de partir el titular */
const FRASES=[
 [/\bestados unidos\b|\bee\.? ?uu\b\.?|\bu\.s\.(?!\w)|\bu\.s\.a\b\.?|\bunited states\b|\betats-unis\b|\bvereinigte staaten\b/g,' usa '],
 [/\breino unido\b|\bunited kingdom\b|\bu\.k\.(?!\w)|\bgran bretana\b/g,' uk '],
 [/\balto el fuego\b|\bcease-?fire\b|\bcessez-le-feu\b|\bcessar-fogo\b/g,' tregua '],
 [/\bpaises bajos\b|\bpays-bas\b/g,' paises_bajos '],
 [/\bnueva york\b|\bnew york\b/g,' nueva_york '],
 [/\binteligencia artificial\b|\bartificial intelligence\b|\ba\.i\.(?!\w)/g,' ia '],
 [/\bsouth africa\b|\bsouth african\b/g,' sudafrica '],
 [/\bbuques? de guerra\b|\bwarships?\b|\bnavires? de guerre\b|\bnavios? de guerra\b|\bkriegsschiffe?\b/g,' buque_guerra '],
 [/\bshot down\b|\bshoots down\b|\bdowned\b|\bderribo\b|\bderriba\b|\bderribado\b/g,' derribar ']
];
const plano=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();

/* quita la terminación para que «sancionó», «sancionada» y «sanciona» sean una */
const COLA=/(?:aciones|amiento|imiento|ieron|iendo|aron|ando|adas|ados|idas|idos|ada|ado|ida|ido|ing|ed|es|as|os|an|en|s|a|o|e)$/;
const raices=new Map();
function raiz(w){
  let r=raices.get(w); if(r!==undefined) return r;
  r=IGUAL[w];
  if(!r){ const c=w.replace(COLA,''); r= c.length>=5 ? (IGUAL[c]||c) : w; }
  raices.set(w,r); return r;
}
function palabras(t){
  // «US» en mayúsculas es el país; en minúsculas es «nosotros». Se mira antes de aplanar
  let s=plano(String(t||'').replace(/\bUS\b/g,'usa')); for(const f of FRASES) s=s.replace(f[0],f[1]);
  const out=[];
  for(const w of s.match(/[\p{L}\p{N}_]+/gu)||[]){
    if(VACIAS.has(w)) continue;
    const num=/^\d+$/.test(w);
    if(num ? (w.length<2 || /^20[23]\d$/.test(w)) : (w.length<3 && !IGUAL[w])) continue;   // «7» o «2026» no distinguen nada
    out.push(num?w:raiz(w));
  }
  return out;
}

/* Qué palabras de hoy son nombres propios, sin tener una lista: se mira cómo las
   escriben los mismos titulares. «Iberia» va con mayúscula también en mitad de la
   frase; «temblor» no. Los titulares Que Van Todos Así no sirven para saberlo. */
const FECHAS=new Set('navidad nochebuena nochevieja christmas eve boxing day new year sunday monday tuesday wednesday thursday friday saturday january february march april june july august september october november december'.split(' ').map(raiz));
const MAYUS=/^\p{Lu}/u, ABRE=/(^|[:.!?¿¡|«»"“”‘(–—-])\s*$/;
function nombresDeHoy(titulos){
  const si=new Map(), no=new Map(), mas=(m,k)=>m.set(k,(m.get(k)||0)+1);
  for(const t of titulos){
    const w=[...t.matchAll(/[\p{L}\p{N}]+/gu)], largas=w.filter(x=>x[0].length>3);
    if(largas.length<3||largas.filter(x=>MAYUS.test(x[0])).length>largas.length/2) continue;
    for(const x of w){ if(x[0].length<3) continue;
      if(!MAYUS.test(x[0])) mas(no,raiz(plano(x[0]))); else if(!ABRE.test(t.slice(0,x.index))) mas(si,raiz(plano(x[0]))); }
  }
  return w=>LUGARES.has(w)||(!CORRIENTES.has(w)&&!FECHAS.has(w)&&!/^\d/.test(w)&&(si.get(w)||0)>=Math.max(1,2*(no.get(w)||0)));
}
/* «Colombia» nombra un lugar; «un banco colombiano», no del todo */
const conMayuscula=t=>new Set((t.match(/[\p{L}\p{N}]+/gu)||[]).filter(x=>MAYUS.test(x)).map(x=>raiz(plano(x))).concat(['usa','uk','sudafrica','nueva_york','paises_bajos']));
const HORAS=40;            // más viejo que esto ya no es portada
const PESO_RESUMEN=.35;    // el resumen ayuda, pero manda el titular
const U_PAR=.32;           // parecido mínimo para que dos titulares se junten
const U_GRUPO=.19;         // y el promedio con TODO el grupo al que entran
const U_UNION=.315;        // para unir dos grupos ya hechos (casi siempre, dos idiomas); escogido mirando casos reales
const COMUN=.05;           // una palabra que está en más del 5 % de los titulares no une nada

/* → [{items:[titular…]}], solo grupos con dos medios o más. El titular más
   parecido a los demás queda de primero: es el que mejor representa a todos. */
function agrupar(feed,ahora){
  const limite=(ahora||Date.now())-HORAS*36e5;
  const A=feed.filter(a=>a&&a.title&&a.title.length>18&&(!a.ts||a.ts>=limite)), N=A.length;
  if(N<2) return [];
  const T=A.map(a=>{
    const m=new Map();
    for(const w of palabras(a.title)) m.set(w,1);
    for(const w of palabras((a.desc||'').slice(0,160))) if(!m.has(w)) m.set(w,PESO_RESUMEN);
    return m;
  });
  const df=new Map(); T.forEach(m=>m.forEach((_,w)=>df.set(w,(df.get(w)||0)+1)));
  const V=T.map(m=>{
    let n=0; const v=[];
    m.forEach((p,w)=>{ const x=p*Math.log(N/df.get(w)); if(x>0){ v.push([w,x]); n+=x*x; } });
    n=Math.sqrt(n)||1; for(const e of v) e[1]/=n; return v;
  });
  const tope=Math.max(12,N*COMUN), donde=new Map();
  /* Dos grupos que nombran gente o lugares, y ninguno en común, no cuentan lo mismo por
     mucho que se parezcan: el 25-dic-2026 los temblores de Perú, Colombia, Chile e
     Indonesia salían como una sola historia de ocho medios. */
  const esNombre=nombresDeHoy(A.map(a=>a.title));
  const nombra=A.map(a=>{ const todos=new Set(palabras(a.title).filter(esNombre)), M=conMayuscula(a.title); return {todos,propios:new Set([...todos].filter(w=>df.get(w)<=tope&&M.has(w)))}; });
  const chocan=(x,y)=>x.propios.size>0&&y.propios.size>0&&![...x.todos].some(w=>y.todos.has(w));
  const sumar=(x,y)=>{ y.todos.forEach(w=>x.todos.add(w)); y.propios.forEach(w=>x.propios.add(w)); };
  V.forEach((v,i)=>{ for(const [w,x] of v){ const d=df.get(w); if(d>1&&d<=tope){ let L=donde.get(w); if(!L) donde.set(w,L=[]); L.push(i,x); } } });
  // parecido de cada titular con los que van después; del mismo medio no se comparan
  const suma=new Float64Array(N), comunes=new Uint8Array(N), S=new Map(), pares=[];
  for(let i=0;i<N;i++){
    const tocados=[];
    for(const [w,x] of V[i]){ const L=donde.get(w); if(!L) continue;
      for(let k=0;k<L.length;k+=2){ const j=L[k]; if(j<=i||A[j].outlet===A[i].outlet) continue; if(!comunes[j]) tocados.push(j); comunes[j]++; suma[j]+=x*L[k+1]; } }
    for(const j of tocados){ if(comunes[j]>=2&&suma[j]>=U_GRUPO*.6){ S.set(i*N+j,suma[j]); if(suma[j]>=U_PAR) pares.push([suma[j],i,j]); } suma[j]=0; comunes[j]=0; }
  }
  const sim=(i,j)=>S.get(i<j?i*N+j:j*N+i)||0;
  pares.sort((x,y)=>y[0]-x[0]||x[1]-y[1]||x[2]-y[2]);
  const g=A.map((_,i)=>[i]), de=A.map((_,i)=>i);
  for(const [,i,j] of pares){
    const a=de[i], b=de[j]; if(a===b||chocan(nombra[a],nombra[b])) continue;
    let t=0; for(const p of g[a]) for(const q of g[b]) t+=sim(p,q);
    if(t/(g[a].length*g[b].length)<U_GRUPO) continue;
    for(const q of g[b]) de[q]=a; g[a]=g[a].concat(g[b]); g[b]=[]; sumar(nombra[a],nombra[b]);
  }
  /* Segunda vuelta: el mismo hecho contado en dos idiomas suele quedar en dos
     grupos. Se compara el centro de cada grupo, que ya no depende de cómo lo
     dijo cada quien sino de las palabras en que todos coinciden. */
  const quedan=g.map((_,i)=>i).filter(i=>g[i].length>1), G=quedan.map(i=>g[i]), NG=quedan.map(i=>nombra[i]);
  const centro=x=>{ const m=new Map(); for(const i of x) for(const [w,p] of V[i]) m.set(w,(m.get(w)||0)+p); let n=0; m.forEach(v=>n+=v*v); n=Math.sqrt(n)||1; m.forEach((v,w)=>m.set(w,v/n)); return m; };
  const C=G.map(centro), vivo=G.map(()=>true);
  const lista=new Map(); C.forEach((m,i)=>m.forEach((p,w)=>{ if(p>.12&&df.get(w)<=tope){ let L=lista.get(w); if(!L) lista.set(w,L=[]); L.push(i); } }));
  const cand=new Map(); lista.forEach(L=>{ for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++){ const k=L[i]*G.length+L[j]; cand.set(k,(cand.get(k)||0)+1); } });
  const uniones=[]; cand.forEach((n,k)=>{ if(n<2) return; const i=Math.floor(k/G.length), j=k%G.length; let s=0; C[i].forEach((p,w)=>{ const q=C[j].get(w); if(q) s+=p*q; }); if(s>=U_UNION) uniones.push([s,i,j]); });
  uniones.sort((x,y)=>y[0]-x[0]||x[1]-y[1]||x[2]-y[2]);
  const a=G.map((_,i)=>i), raizG=i=>{ while(a[i]!==i) i=a[i]; return i; };
  for(const [,i,j] of uniones){ const x=raizG(i), y=raizG(j); if(x===y||chocan(NG[x],NG[y])) continue; sumar(NG[x],NG[y]); G[x]=G[x].concat(G[y]); vivo[y]=false; a[y]=x; }
  return G.filter((_,i)=>vivo[i]).map(x=>{
    const c=centro(x);
    const cerca=i=>{ let s=0; for(const [w,p] of V[i]) s+=p*(c.get(w)||0); return s; };
    const con=x.map(i=>[cerca(i),i]).sort((p,q)=>q[0]-p[0]||(A[p[1]].outlet<A[q[1]].outlet?-1:1));
    return {items:con.map(p=>A[p[1]])};
  }).filter(h=>new Set(h.items.map(t=>t.outlet)).size>1);
}

/* ¿Esto es un titular? Los feeds mezclan páginas de sección («Directorio de
   secciones», «Latest news»), listados por autor o etiqueta, y titulares vacíos
   donde solo quedó el nombre del medio: el 25-dic-2026, nueve veces «- El Pilón».
   La regla mira la FORMA y nunca el tema: quitar noticias por lo que dicen sería
   escoger. Devuelve el titular sin la coletilla del propio medio, o '' si no lo es.
   La usan igual el robot y la app, para que no se desparejen. */
const ES_INDICE=new RegExp([
  '^(directorio de|latest news\\b|article list\\b|posts tagged\\b|sitemap\\b|(art[ií]culos|entradas|noticias) etiquetad[oa]s\\b)',
  '^(author|autor|autora|tag|etiqueta|category|categor[ií]a)\\s*:|\\b(autor|autora) en\\b',
  '^(últimas noticias|latest)\\s*[|:]|^lo m[aá]s (reciente|nuevo|le[ií]do|visto)$|^latest .{3,30} news$|\\bnews & stats\\b',
  '\\(p[aá]gina\\s*\\d+\\)|[–-]\\s*(page|p[aá]gina)\\s*\\d+|\\barchives?\\s*$|\\btranscripts?$',
  '^(buscador|b[uú]squeda|resultados de (la )?b[uú]squeda|search( results)?)( \\p{L}+)?\\s*[:–-]',
  '^(condiciones|t[eé]rminos|pol[ií]tica)( y condiciones)? de (uso|servicio|privacidad|cookies|datos)',
  '^portada( impresa)?( del?)?( \\p{L}+)? \\d{1,2} de '
].join('|'),'iu');
const SOLO_NOMBRE=/^\p{Lu}\p{Ll}+(\s+(de |del |la )?\p{Lu}\p{Ll}+){2,4}$/u;
const FIN_ARCHIVOS=/\sArchivos?\s*$/;                  // con mayúscula: «Biomig Archivos» es una etiqueta; «hallan miles de archivos», una noticia
/* un dibujito no es una palabra que el medio haya escrito: en una lista de titulares solo estorba */
const DIBUJITOS=/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{23E9}-\u{23FA}\u{FE0F}\u{200B}\u{200D}\u{20E3}]/gu;
const sinDibujitos=t=>String(t||'').replace(DIBUJITOS,' ').replace(/\s+/g,' ').trim();
/* Letras leídas dos veces mal: Q'hubo Medellín manda «DurÃ¡n» por «Durán» y RTVE
   «pelï¿½culas» por «películas». Lo primero se deshace, porque los dos signos raros
   son los dos bytes de la tilde. Lo segundo no: la letra se perdió en el medio, queda
   el rombo «�» y titularLimpio descarta ese titular, que no se puede citar bien. */
const W1252='\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';
const PARTIDA=new RegExp('(?:[\u00c2-\u00df]|[\u00e0-\u00ef][\u0080-\u00bf'+W1252+']|[\u00f0-\u00f4][\u0080-\u00bf'+W1252+']{2})[\u0080-\u00bf'+W1252+']','g');
function letras(t){
  return String(t||'').replace(PARTIDA,m=>{
    const b=[...m].map(c=>{ const i=W1252.indexOf(c); return i<0?c.charCodeAt(0):128+i; });
    try{ return new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(b)); }catch(e){ return m; }
  })
    /* la segunda mitad de una «í» rota es un guion invisible, y Google Noticias lo bota: queda
       «Diomedes DÃaz». En ninguna lengua va una Ã mayúscula antes de una minúscula */
    .replace(/(\p{L})Ã(?=\p{Ll})/gu,'$1í').replace(/\b(as|aqu|all|ah|s|m)Ã(?=\s)/gi,'$1í')
    .replace(/[\u{1D400}-\u{1D7FF}]+/gu,m=>m.normalize('NFKC'));      // las cursivas de adorno, que ni el buscador ni un lector de pantalla entienden
}
/* En qué idioma está un titular. El catálogo dice el del medio, y no siempre acierta:
   AFP figura en español y casi todo lo que llega de ella viene en inglés, así que una
   historia salía en la portada en inglés habiendo cinco medios que la contaban en
   español. Se corrige solo donde no hay duda: entre español e inglés, que no comparten
   palabras de enlace, y cuando un medio ruso o israelí manda un titular en letra latina
   (sus ediciones internacionales). Con francés, portugués o italiano no se intenta: se
   parecen tanto al español que la cuenta se equivoca. */
const DE_ES=new Set('el la los las del de y en que con por para una un su al se más tras según es son sin sobre entre desde hasta cómo qué lo este esta fue sus ya hay'.split(' '));
const DE_EN=new Set('the of and to in for on with after from is are as at by over says will his her their how why what who its be has have was were into amid it that this new'.split(' '));
const OTRA_LETRA=/[\p{Script=Cyrillic}\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Greek}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
function idioma(titulo,delMedio){
  const t=String(titulo||'');
  if(/^(ru|he|ar|zh|el|ja|ko)$/.test(delMedio)) return OTRA_LETRA.test(t)?delMedio:'en';
  if(delMedio!=='es'&&delMedio!=='en') return delMedio;
  const w=t.toLowerCase().match(/\p{L}+/gu)||[], cuenta=c=>w.filter(x=>c.has(x)).length;
  const es=cuenta(DE_ES)+(/[¿¡ñ]/i.test(t)?2:0), en=cuenta(DE_EN);
  if(delMedio==='en') return es>=en+3?'es':'en';
  // un titular corto puede no traer palabras de enlace: en español casi ninguna acaba en t, k, y, w…
  const raras=w.filter(x=>x.length>2&&/[bcfghjkmpqtvwy]$/.test(x)).length;
  return (en>=2&&en>=es+2)||(!es&&en+raras>=2)?'en':'es';
}
/* El resumen de la nota. Llega cortado a 220 letras: el 25-dic-2026, de los 510 largos,
   501 terminaban a mitad de frase y muchos a mitad de palabra; y unos 35 traían al final
   la coletilla de la plantilla del medio («The post … appeared first on…»). Se deja hasta
   la última frase entera. Si con eso queda muy poco, hasta la última palabra que diga
   algo, con sus puntos suspensivos. Lo que ya estaba entero no se toca. */
const TOPE=220, FIN_FRASE=/[.!?…。！？]["'”’»)\]]*$/;
const ABREVIA=new Set('sr sra srta dr dra gral cnel prof ing lic arq dept depto av cra art núm num no vs etc aprox pág mr mrs ms st jr sen rep gov gen lt col capt sgt inc corp ltd co jan feb mar apr jun jul aug sep sept oct nov dec'.split(' '));
// las que no pueden quedar de últimas antes de los puntos suspensivos
const COLGANTES=new Set([...DE_ES,...DE_EN,...'a o u e ni como pero cuando donde mientras or but which who than an da do das dos em no na os as le les des du et une pour dans sur und der die den dem mit von zu il di che per'.split(' ')]);
function resumen(texto,titulo){
  let r=letras(texto).replace(/\s+/g,' ').replace(/ ([,.])(?=\s|$)/g,'$1').trim(), cortado=r.length>=TOPE-6&&!FIN_FRASE.test(r);
  /* algunos medios mandan la ficha entera de la nota: titular, autor, fecha, la ruta de la
     foto, y el texto al final (El Nuevo Día, La Patria, La Opinión, Middle East Eye) */
  r=r.replace(/^.*\b(?:lun|mar|mié|jue|vie|sáb|dom|mon|tue|wed|thu|fri|sat|sun), \d{1,2}\/\d{1,2}\/\d{4} - \d{1,2}:\d{2}(?:\s+|$)/i,'')
    .replace(/^\S{3,24} Image .{0,60}?\b(?:lunes|martes|miércoles|jueves|viernes|sábado|domingo),? \d{1,2} de \p{L}+ de \d{4}\s*/iu,'')
    .replace(/^Image\s+(?:\/sites\/\S*\s*)?/,'').replace(/^Fotos?\s*\|[^|]{2,50}\|\s*(?:\p{Lu}{2,}\s+)+/u,'');
  // la plantilla del blog, también cuando el corte la dejó a medias
  const m=r.match(/^(.*?)\s*\b(?:The post|La entrada|El artículo)(?:\s+(.*))?$/);
  if(m){
    const a=plano(m[2]), b=plano(titulo), n=Math.min(a.length,b.length,14);
    if(!a||a.slice(0,n)===b.slice(0,n)||/appeared first on|first appeared on|se public[oó] primero|apareci[oó] primero/i.test(a)){ r=m[1]; cortado=false; }
  }
  const entero=r.replace(/\s*(?:leer m[aá]s|ver m[aá]s|seguir leyendo|contin[uú]a leyendo|read more|continue reading)[\s.…»>→]*$/i,'').replace(/\s*\[(?:…|\.{3})\]$/,'…');
  if(entero!==r){ r=entero; cortado=false; }
  if(!r||(r.length<=TOPE&&!cortado)) return r;
  r=r.slice(0,TOPE);
  let fin=0;
  for(const p of r.matchAll(/[.!?…]["'”’»)\]]*(?=\s+["'“‘«¿¡(]*\p{Lu})|[。！？]/gu)){
    const w=(r.slice(0,p.index).match(/[\p{L}\p{N}]+$/u)||[''])[0];
    // «EE. UU.», «J. Pérez» y «Dr. Gómez» no terminan ninguna frase
    if(p[0].startsWith('.')&&w&&(ABREVIA.has(w.toLowerCase())||/^\p{Lu}{1,3}$/u.test(w))) continue;
    fin=p.index+p[0].length;
  }
  if(fin>=100) return r.slice(0,fin);
  r=r.replace(/\s\S{0,30}$/,'');                      // el chino y el japonés no separan las palabras: ahí no quita nada
  for(let w; (w=r.match(/\s([\p{L}']+)$/u))&&COLGANTES.has(w[1].toLowerCase());) r=r.slice(0,w.index);
  r=r.replace(/[\s,;:.–—\-(“"«¿¡]+$/,'');
  return r.length<30?'':r+'…';
}
/* Lo que un medio cobra por publicar no es una noticia, aunque venga en su RSS: el
   25-dic-2026 entraban como titulares los clasificados de La Patria («VENTA CASA») y un
   artículo pagado del National Post. Se reconocen por la carpeta de su dirección. */
const AVISO=/\/(?:clasificados?|sponsored(?:-content)?|publirreportajes?|patrocinad[oa]s?|contenido-patrocinado|branded(?:-content)?|brand-?studio|partner-content|paid-content|advertorials?)\//i;
const soloLetras=s=>plano(s).replace(/[^\p{L}\p{N}]/gu,'');
function titularLimpio(titulo,medio,enlace){
  if(AVISO.test(enlace||'')) return '';
  let t=sinDibujitos(letras(titulo));
  if(t.includes('\ufffd')) return '';
  if(medio) for(const corte of [/^(.*?)\s*[-–—|]\s*([^-–—|]{2,45})$/,/^(.*?)\s*\|\s*([^|]{2,45})$/]){      // la segunda, por «… | NHK WORLD-JAPAN News», que lleva un guion adentro
    const m=t.match(corte); if(!m) continue;
    const cola=soloLetras(m[2]), nombre=soloLetras(medio.nombre||''), dominio=soloLetras(String(medio.sitio||'').replace(/^https?:\/\/(www\.)?/,'').split('/')[0]);
    if(cola.length>2 && [nombre,dominio].some(x=>x&&(x.includes(cola)||cola.includes(x)))){ t=m[1].trim(); break; }
  }
  if(!t||ES_INDICE.test(t)||FIN_ARCHIVOS.test(t)) return '';
  if(medio){
    // la página de un autor («Gustavo Ossa García») o el puro nombre del medio («NHK WORLD-JAPAN News»)
    if(medio.lang==='es'&&SOLO_NOMBRE.test(t)) return '';
    if(medio.nombre&&t.toLowerCase().startsWith(medio.nombre.toLowerCase())&&t.startsWith(medio.nombre.slice(0,3))&&soloLetras(t).length-soloLetras(medio.nombre).length<=10) return '';
    /* Propaganda colgada del buscador de un medio: el 25-dic-2026 Google Noticias daba por
       titulares de RTVE dos avisos de acompañantes en chino, con teléfono. Un medio que se
       escribe con nuestras letras no titula en otras. */
    if(!/^(ru|he|ar|zh|el|ja|ko)$/.test(medio.lang||'')){
      const L=t.match(/\p{L}/gu)||[]; if(L.filter(x=>OTRA_LETRA.test(x)).length>L.length*.25) return '';
    }
  }
  // el chino y el japonés no separan las palabras: ahí se cuentan letras
  const cjk=/[\u3040-\u30ff\u3400-\u9fff]/.test(t);
  if(cjk ? t.length<6 : (t.match(/[\p{L}\p{N}][^\s]*/gu)||[]).length<3) return '';
  return t;
}

/* ---------- la foto de un titular ----------
   Algunos medios meten en su RSS el contador de visitas como si fuera una foto (El Mundo, el de
   Nielsen): pedirla le entrega la dirección del lector a una empresa de medición. Las que llegan
   con http van por https, que es lo único que carga una página segura, y las escritas a medias
   (uploads/foto.jpg) se completan con el sitio de la nota. */
const CONTADOR=/(?:^|\.)(?:imrworldwide|scorecardresearch|doubleclick|google-analytics|googletagmanager|googlesyndication|quantserve|chartbeat|feedburner|feedsportal|facebook|xiti|hotjar|omtrdc|2o7|adnxs)\.(?:com|net)$|^(?:pixel|stats|track(?:ing|er)?|count(?:er)?|contador)\./i;
function fotoDe(direccion,enlace){
  /* Una dirección vacía completada con el enlace de la nota ES el enlace de la nota. El 26-dic-2026
     la mitad de los titulares, los que no traen foto, salieron en vivo con la página de la noticia
     por foto: el teléfono pedía 31 de Google Noticias y de los medios sin que nadie las abriera. */
  const escrita=String(direccion||'').trim(), sitio=/^https?:/i.test(enlace||''); if(!escrita) return '';
  let d; try{ d=new URL(escrita,sitio?enlace:undefined); }catch(e){ return ''; }
  if(!/^https?:$/.test(d.protocol)||CONTADOR.test(d.hostname)) return '';
  d.protocol='https:';
  const pelada=u=>u.replace(/^http:/i,'https:').split(/[?#]/)[0];
  return sitio&&pelada(d.href)===pelada(new URL(enlace).href)?'':d.href;
}
// la primera que sirva de verdad, de las que vienen dentro del texto; un <img> de 1×1 es otro contador
const fotosDelTexto=html=>(String(html||'').match(/<img\b[^>]*>/gi)||[]).filter(e=>!/\b(?:width|height)\s*=\s*["']?[01](?:px)?["'\s/>]/i.test(e)).map(e=>(e.match(/\ssrc\s*=\s*["']([^"']+)["']/i)||['',''])[1]);

/* La misma foto, en el tamaño en que se va a ver. El 25-dic-2026 la portada bajaba fotos de 1.800
   puntos para un cuadrito de 92: una pesaba 1.860 KB y pedida de 400 pesa 23. Estos sistemas de
   fotos dejan escribir el ancho en la dirección (se probaron uno por uno); quien llama guarda la
   original de respaldo, por si alguno cambia sus reglas. */
const pon=(u,k,n)=>{ const r=new RegExp('([?&]'+k+'=)(\\d+)'); return r.test(u)?u.replace(r,(todo,antes,v)=>+v>n?antes+n:todo):u+(u.includes('?')?'&':'?')+k+'='+n; };
const sinFit=u=>u.replace(/([?&])fit=[^&]*&?/,'$1').replace(/[?&]$/,'');
/* Cómo se le pide a cada medio la foto pequeña: [de quién es la dirección, cómo queda].
   Medidas una por una el 26-dic-2026: una sola de Sky News pesaba 3,5 MB para un cuadrito
   de 92 puntos, y bajar la portada hasta el final en un teléfono gastaba 6 MB. */
const CHICAS=[
  [/^https:\/\/static01\.nyt\.com\//,(u,n)=>u.replace(/-mediumSquareAt3X(?:-v\d+)?\.(jpg|png)$/,(n>440?'-articleLarge':'-mediumThreeByTwo440')+'.$1')],
  [/\/resizer\/v2\//,(u,n)=>{ const v=pon(u,'width',n), w=+(u.match(/[?&]width=(\d+)/)||[])[1]; return v===u?u:v.replace(/&height=(\d+)/,(t,h)=>w?'&height='+Math.round(h*n/w):''); }],
  [/\.(?:france24\.com|rfi\.fr)\/media\/display\//,(u,n)=>u.replace(/(\/w:)(\d+)/,(t,a,v)=>+v>n?a+n:t)],
  [/^https:\/\/nypost\.com\/wp-content%2F/i,(u,n)=>pon(decodeURIComponent(u),'w',n)],
  [/^https:\/\/(?:theintercept\.com\/wp-content|nationalpost\.com\/wp-content|www\.rappler\.com\/tachyon|i\d\.wp\.com|img\.semafor\.com)\//,(u,n)=>/[?&]resize=/.test(u)?u:pon(sinFit(u),'w',n)],
  [/\/wp-content\//,(u,n)=>/[?&]w=\d/.test(u)?pon(u,'w',n):u],
  [/\.s-nbcnews\.com\/image\/upload\/t_fit_1500w\//,(u,n)=>u.replace('t_fit_1500w',n>440?'t_fit-860w':'t_fit-400w')],
  [/^https:\/\/media\.(?:wired|newyorker|vanityfair)\.com\/photos\/.+\/master\/pass\//,(u,n)=>u.replace('/master/pass/','/master/w_'+n+',c_limit/')],
  [/^https:\/\/substackcdn\.com\/image\/fetch\//,(u,n)=>/[,/]w_\d/.test(u)?u:u.replace(/(\/image\/fetch\/(?:\$s_![^,/]+!,)?)/,'$1w_'+n+',c_limit,')],
  [/^https:\/\/www\.telegraph\.co\.uk\/content\/dam\//,(u,n)=>pon(u,'imwidth',n>440?960:480)],
  [/^https:\/\/fotografias\.(?:lasexta|antena3)\.com\/clipping\//,(u,n)=>pon(u,'width',n)],
  [/\.365dm\.com\/.+\/\d{3,4}x\d{3,4}\//,(u,n)=>u.replace(/\/(\d{3,4})x\d{3,4}\//,(t,v)=>+v>n?(n>440?'/1096x616/':'/384x216/'):t)],
  [/^https:\/\/images\.ft\.com\//,(u,n)=>u.replace(/([?&]width=)(\d+)/,(t,a,v)=>{ const m=Math.round(n/2); return +v>m?a+m:t; })],
  [/^https:\/\/img\.jakpost\.net\//,(u,n)=>n>440?u:u.replace('._medium.','._small.')],
  [/\.thgim\.com\/.+\/LANDSCAPE_1200\//,(u,n)=>n>440?u:u.replace('/LANDSCAPE_1200/','/LANDSCAPE_615/')],
  [/^https:\/\/a57\.foxnews\.com\//,(u,n)=>u.replace(/\/(\d{3,4})\/(\d{3,4})\//,(t,a,b)=>+a>n?'/'+n+'/'+Math.round(n*b/a)+'/':t)]
];
function fotoChica(u,ancho){
  const c=CHICAS.find(x=>x[0].test(u||'')); if(!c) return u;
  try{ return c[1](u,ancho); }catch(e){ return u; }
}

return {agrupar,palabras,titularLimpio,resumen,fotoDe,fotosDelTexto,fotoChica,sinDibujitos,letras,idioma,HORAS,ES_INDICE};
})();
if(typeof module!=='undefined'&&module.exports) module.exports=HISTORIAS;
