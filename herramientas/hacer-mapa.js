/* ============================================================
   PRISMA · hacer-mapa
   ============================================================
   Arma mundo.json, el mapa que Prisma lleva adentro.

     node herramientas/hacer-mapa.js <ne_10m_admin_0_countries.geojson>

   Por qué existe: hasta diciembre de 2026 el fondo del mapa lo ponía CARTO, un
   servicio de afuera. Un día empezó a exigir una llave y el mapa se llenó de
   letreros de «API KEY REQUIRED» sin que nadie en Prisma hubiera tocado nada. Las
   costas no cambian: se guardan una vez y no se le vuelven a pedir a nadie.

   La fuente es Natural Earth (dominio público). Las fronteras son las suyas, que
   dibujan quién controla hoy cada territorio; la app lo dice debajo del mapa.

   La proyección es Equal Earth: cada país sale con su tamaño real frente a los
   demás. Con la de siempre (Mercator) Groenlandia se ve del tamaño de África, y
   África es catorce veces más grande.
   ============================================================ */
'use strict';
const fs=require('fs'), path=require('path');
const FUENTE=process.argv[2];
if(!FUENTE){ console.error('Falta la ruta del geojson de Natural Earth.'); process.exit(2); }

/* ---------- proyección ---------- */
const A1=1.340264,A2=-0.081106,A3=0.000893,A4=0.003796,M=Math.sqrt(3)/2, CENTRO=10, ANCHO=4000;
function crudo(lon,lat){
  const l=lon*Math.PI/180, t=Math.asin(M*Math.sin(lat*Math.PI/180)), t2=t*t, t6=t2*t2*t2;
  return [l*Math.cos(t)/(M*(A1+3*A2*t2+t6*(7*A3+9*A4*t2))), t*(A1+A2*t2+t6*(A3+A4*t2))];
}
const ESCALA=ANCHO/(2*crudo(180,0)[0]), ARRIBA=crudo(0,83.7)[1], ABAJO=crudo(0,-56)[1], ALTO=Math.round((ARRIBA-ABAJO)*ESCALA);
const vuelta=lon=>{ let l=lon-CENTRO; if(l<-180) l+=360; if(l>180) l-=360; return l; };
const punto=(lon,lat)=>{ const [x,y]=crudo(vuelta(lon),lat); return [x*ESCALA+ANCHO/2,(ARRIBA-y)*ESCALA]; };

/* ---------- qué territorio se pinta con cuál ---------- */
const FUERA=new Set(['ATA','ATF','HMD','SGS','BRT','KAS','SPI','CSI','PGA','CLP','ATC','BJN','SER','SCR','IOA','IOT','UMI','NFK','PCN']);
const CON={SOL:'SOM',CYN:'CYP',CNM:'CYP',ESB:'CYP',WSB:'CYP',KAB:'KAZ',USG:'CUB',BRI:'BRA',ALD:'FIN',GGY:'GBR',JEY:'GBR',IMN:'GBR',GIB:'GBR',MAF:'SXM'};

/* ---------- nombres ---------- */
const NOMBRE={TWN:'Taiwán',CZE:'Chequia',SWZ:'Esuatini',VAT:'Vaticano',ARE:'Emiratos Árabes',COD:'R. D. del Congo',COG:'Congo',CAF:'Rep. Centroafricana',DOM:'Rep. Dominicana',BIH:'Bosnia',MKD:'Macedonia del N.',GNQ:'Guinea Ecuatorial',PSX:'Palestina',USA:'Estados Unidos',PRK:'Corea del Norte',KOR:'Corea del Sur',BGD:'Bangladés'};
/* Cómo se nombra un país en un titular: su nombre en seis idiomas (sale de Natural
   Earth) y esto, que son gentilicios, ciudades y sitios que lo señalan sin duda.
   No van personas: «Trump» no es un lugar. */
const ALIAS={
  USA:'eeuu|ee uu|eua|usa|u s|estadounidense|estadounidenses|norteamericano|norteamericana|american|americans|washington|nueva york|new york|los angeles|california|california\'s|texas|florida|miami|chicago|casa blanca|white house|pentagono|pentagon|wall street|hawaii|hawai|alaska|boston|las vegas|san francisco|minnesota|minneapolis|ohio|michigan|arizona|nueva jersey|new jersey|massachusetts|pensilvania|pennsylvania|luisiana|louisiana|nueva orleans|new orleans|filadelfia|philadelphia|houston|dallas|seattle|atlanta|detroit|denver|capitol hill|congreso de eeuu|oklahoma|tennessee|kentucky|wisconsin|iowa|illinois|oregon|utah|maryland|carolina del norte|north carolina|south carolina|brooklyn|manhattan',
  GBR:'britanico|britanica|britanicos|british|britain|uk|u k|inglaterra|england|escocia|scotland|gales|wales|londres|london|downing street|manchester|liverpool|birmingham|belfast|northern ireland|irlanda del norte|edinburgh|glasgow|buckingham|gran bretana|scottish|welsh',
  ESP:'espanol|espanola|espanoles|spanish|madrid|barcelona|cataluna|catalunya|andalucia|sevilla|bilbao|pais vasco|euskadi|galicia|malaga|zaragoza|murcia|moncloa|canarias|mallorca|baleares|asturias|navarra|aragon|extremadura|castilla y leon|castilla la mancha|valladolid|alicante|la zarzuela',
  RUS:'ruso|rusa|rusos|rusas|russian|russians|moscu|moscow|kremlin|san petersburgo|petersburg|siberia|chechenia',
  UKR:'ucraniano|ucraniana|ucranianos|ucranianas|ukrainian|ukrainians|kiev|kyiv|jarkov|kharkiv|odesa|odessa|donetsk|donbas|zaporiyia|crimea|leopolis|lviv',
  ISR:'israeli|israelies|israelis|tel aviv|jerusalen|jerusalem|netanyahu s israel',
  PSX:'palestino|palestina|palestinos|palestinas|palestinian|palestinians|palestine|gaza|cisjordania|west bank|rafah|franja de gaza|bethlehem|ramala|ramallah',
  CHN:'chino|chinos|chinas|chinese|pekin|beijing|shanghai|xinjiang|tibet|shenzhen',
  IRN:'irani|iranies|iranian|iranians|teheran|tehran',IRQ:'iraqi|iraqui|iraquies|bagdad|baghdad|iraq|kurdistan',
  SYR:'sirio|siria|sirios|syrian|syrians|damasco|damascus|alepo|aleppo',LBN:'libanes|libaneses|lebanese|beirut|hezbollah|hizbula',
  YEM:'yemeni|yemenies|huties|houthis|houthi|sana a',SAU:'saudi|saudies|saudita|sauditas|riad|riyadh|la meca|mecca',
  QAT:'catari|qatari|qatar|doha',ARE:'emiratos|uae|dubai|abu dabi|abu dhabi',TUR:'turco|turcos|turkish|turkiye|ankara|estambul|istanbul|erdogan s turkey',
  EGY:'egipcio|egipcios|egyptian|el cairo|cairo',JOR:'jordano|jordania|aman jordania',KWT:'kuwaiti',
  FRA:'frances|francesa|franceses|francesas|french|paris|marsella|marseille|lyon|eliseo|elysee|normandia|corcega|niza',
  DEU:'aleman|alemana|alemanes|german|germans|berlin|munich|hamburgo|hamburg|frankfurt|bundestag|baviera|colonia alemania|deutsche',
  ITA:'italiano|italiana|italianos|italian|italians|roma|rome|milan|milano|napoles|naples|venecia|venice|sicilia|sicily|turin|cerdena',
  VAT:'vaticano|vatican|santa sede|holy see|san pedro del vaticano',PRT:'portugues|portugueses|portuguese|lisboa|lisbon|oporto',
  BEL:'belga|belgas|belgian|bruselas|brussels|amberes',NLD:'holanda|holland|holandes|neerlandes|dutch|amsterdam|la haya|the hague|rotterdam|netherlands',
  CHE:'suizo|suiza|swiss|ginebra|geneva|zurich|davos|berna',AUT:'austriaco|austriaca|austrian|viena|vienna',POL:'polaco|polaca|polacos|polish|varsovia|warsaw',
  GRC:'griego|griega|griegos|greek|atenas|athens',SWE:'sueco|sueca|swedish|estocolmo|stockholm',NOR:'noruego|noruega|norwegian|oslo',FIN:'finlandes|finlandesa|finnish|helsinki',
  DNK:'danes|danesa|danish|copenhague|copenhagen',GRL:'groenlandes|nuuk|greenland',IRL:'irlandes|irlandesa|irish|dublin',HUN:'hungaro|hungara|hungarian|budapest',
  CZE:'republica checa|czech|praga|prague|chequia|czechia',ROU:'rumano|rumana|romanian|bucarest|bucharest',BGR:'bulgaro|bulgara|bulgarian|sofia bulgaria',SRB:'serbio|serbia|serbian|belgrado|belgrade',
  BLR:'bielorruso|belarus|belarusian|minsk',EST:'estonio|estonian|tallin',LTU:'lituano|lithuanian|vilna|vilnius',LVA:'leton|latvian',HRV:'croata|croatas|croatian|zagreb',KOS:'kosovar',MDA:'moldavo|moldovan|moldova',ISL:'islandes|icelandic|reikiavik',
  IND:'hindu nacionalista|nueva delhi|new delhi|delhi|bombay|mumbai|indian|indians|cachemira|kashmir|calcuta|bengaluru|bangalore|indio modi',PAK:'pakistani|pakistanies|pakistanis|islamabad|karachi|lahore',BGD:'bangladesi|bangladeshi|dhaka|daca',AFG:'afgano|afgana|afganos|afghan|kabul|taliban|talibanes',NPL:'nepali|katmandu|kathmandu|everest',LKA:'colombo sri lanka',
  JPN:'japones|japonesa|japoneses|japanese|tokio|tokyo|osaka|kioto|hiroshima|fukushima',KOR:'surcoreano|surcoreana|surcoreanos|south korean|seul|seoul',PRK:'norcoreano|norcoreana|north korean|pyongyang',TWN:'taiwanes|taiwanese|taipei|taiwan',HKG:'hongkones',
  VNM:'vietnamita|vietnamese|hanoi',THA:'tailandes|tailandesa|thai|bangkok',IDN:'indonesio|indonesia|indonesian|yakarta|jakarta|bali|sumatra',MYS:'malasio|malaysian|kuala lumpur',PHL:'filipino|filipina|filipinos|philippine|manila|mindanao',MMR:'myanmar|birmano|rohingya|rohinya|yangon',KHM:'camboyano|cambodian|phnom penh',SGP:'singapurense|singaporean',
  AUS:'australiano|australiana|australian|australians|sidney|sydney|melbourne|canberra|queensland|brisbane|perth|bondi',NZL:'neozelandes|new zealander|wellington nueva zelanda|auckland',PNG:'papua',
  ZAF:'sudafricano|sudafricana|sudafricanos|south african|johannesburgo|johannesburg|pretoria|ciudad del cabo|cape town|durban',NGA:'nigeriano|nigeriana|nigerianos|nigerian|nigerians|abuja|lagos nigeria|boko haram',KEN:'keniano|keniata|kenyan|nairobi',ETH:'etiope|ethiopian|addis abeba|tigray',SDN:'sudanes|sudaneses|sudanese|jartum|khartoum|darfur|el fasher',SDS:'yuba|juba',COD:'congo|congoleno|congolese|kinsasa|kinshasa|m23|rdc|drc',RWA:'ruandes|rwandan|kigali',UGA:'ugandes|ugandan|kampala',SOM:'somali|somalies|mogadiscio|mogadishu|al shabaab|somaliland',
  MAR:'marroqui|marroquies|moroccan|rabat|casablanca|marrakech',DZA:'argelino|algerian|argel',TUN:'tunecino|tunisian',LBY:'libio|libyan|tripoli',GHA:'ghanes|ghanaian|accra',SEN:'senegales|dakar',MLI:'maliense|bamako',CMR:'camerunes|cameroonian',ZWE:'zimbabuense|zimbabwean|harare',MOZ:'mozambiqueno|maputo',AGO:'angoleno|luanda',TZA:'tanzano|tanzanian',
  CAN:'canadiense|canadienses|canadian|canadians|ottawa|toronto|montreal|vancouver|quebec|alberta|ontario',
  MEX:'mexicano|mexicana|mexicanos|mexicanas|mexican|mexicans|cdmx|ciudad de mexico|edomex|jalisco|guadalajara|monterrey|sinaloa|culiacan|nuevo leon|oaxaca|chiapas|veracruz|tijuana|puebla|michoacan|quintana roo|cancun|chihuahua|ciudad juarez|tamaulipas|guanajuato|queretaro|yucatan|coahuila|zacatecas|acapulco',
  GTM:'guatemalteco|guatemalteca|guatemaltecos|chapin',HND:'hondureno|hondurena|hondurenos|tegucigalpa|san pedro sula',SLV:'salvadoreno|salvadorena|salvadorenos|el salvador|cecot',NIC:'nicaraguense|nicaraguenses|managua',CRI:'costarricense|costarricenses|tico|ticos',PAN:'panameno|panamena|panamenos|canal de panama|darien',
  CUB:'cubano|cubana|cubanos|cubanas|cuban|cubans|la habana|havana|guantanamo',DOM:'dominicano|dominicana|dominicanos|dominican republic|santo domingo|punta cana',HTI:'haitiano|haitiana|haitianos|haitian|puerto principe',PRI:'puertorriqueno|puertorriquena|boricua|puerto rico|san juan de puerto rico',JAM:'jamaicano|jamaican|kingston jamaica',TTO:'trinidad y tobago|trinidad and tobago|trinitense',
  COL:'colombiano|colombiana|colombianos|colombianas|colombian|colombians',
  VEN:'venezolano|venezolana|venezolanos|venezolanas|venezuelan|venezuelans|caracas|maracaibo|zulia|tachira|barquisimeto|el helicoide',ECU:'ecuatoriano|ecuatoriana|ecuatorianos|quito|guayaquil|esmeraldas ecuador|manabi|galapagos',
  PER:'peruano|peruana|peruanos|peruanas|peruvian|lima|arequipa|cusco|cuzco|machu picchu|tarapoto|piura|ayacucho|puno|callao',BOL:'boliviano|boliviana|bolivianos|bolivian|la paz bolivia|santa cruz de la sierra|cochabamba',
  CHL:'chileno|chilena|chilenos|chilean|santiago de chile|valparaiso|antofagasta|la araucania|biobio|atacama',ARG:'argentino|argentina|argentinos|argentine|buenos aires|casa rosada|mar del plata|bariloche|santa fe argentina|malvinas',
  URY:'uruguayo|uruguaya|uruguayos|montevideo|punta del este',PRY:'paraguayo|paraguaya|paraguayos|asuncion paraguay',BRA:'brasileno|brasilena|brasilenos|brasileiro|brasileira|brazilian|brazil|brasilia|sao paulo|rio de janeiro|amazonia brasilena|bahia brasil|minas gerais|belem|recife|porto alegre|planalto',GUY:'esequibo|guyana'
};
/* nombres que en un titular casi nunca son el país: un apellido, un ave, un estado de EE. UU., una ciudad de España */
const NUNCA=new Set(['turkey','jordan','georgia','guinea','granada','mauricio','maurice','san martin','santa lucia','dominica','chade','man','guernsey','jersey','samoa','niue','puerto rico s','eire','turquie s','san vicente','anguila','republica de china','repubblica di cina','republik china','taiwan republic','china republic','republic of the congo','jordanien s','tonga s','curacao s']);

/* ---------- Colombia por departamentos ---------- */
/* La mitad larga de los lectores está aquí, y 72 de los 221 medios también: el país
   entero en una sola marca no les dice nada. El punto es la capital. */
const DEPTOS=[
  ['Amazonas',-4.21,-69.94,'','amazonas|leticia'],
  ['Antioquia',6.25,-75.56,'antioquia|medellin|envigado|itagui|uraba|caucasia|valle de aburra|rionegro antioquia','rionegro|la ceja|apartado antioquia'],
  ['Arauca',7.08,-70.76,'arauca|saravena',''],
  ['Atlántico',10.96,-74.80,'barranquilla|departamento del atlantico|malambo','puerto colombia'],
  ['Bogotá',4.65,-74.10,'bogota|transmilenio|casa de narino|bogotano|bogotana|bogotanos','ciudad bolivar|metro de bogota|kennedy bogota'],
  ['Bolívar',10.39,-75.51,'magangue|mompox|sur de bolivar|cartagena de indias','cartagena'],
  ['Boyacá',5.54,-73.36,'boyaca|tunja|duitama|sogamoso|chiquinquira',''],
  ['Caldas',5.07,-75.52,'manizales|chinchina','caldas|la dorada'],
  ['Caquetá',1.61,-75.61,'caqueta|san vicente del caguan','florencia'],
  ['Casanare',5.34,-72.39,'casanare|yopal',''],
  ['Cauca',2.44,-76.61,'popayan|santander de quilichao|toribio|caloto|norte del cauca','cauca|el tambo|corinto'],
  ['Cesar',10.46,-73.25,'valledupar|aguachica|festival vallenato','el cesar|codazzi'],
  ['Chocó',5.69,-76.66,'choco|quibdo|istmina|bajo baudo',''],
  ['Córdoba',8.75,-75.88,'monteria|lorica|tierralta|sahagun','cordoba'],
  ['Cundinamarca',5.15,-73.95,'cundinamarca|soacha|facatativa|zipaquira|fusagasuga|sabana de bogota','girardot|chia|funza|cajica'],
  ['Guainía',3.87,-67.92,'guainia|inirida',''],
  ['Guaviare',2.57,-72.64,'guaviare',''],
  ['Huila',2.93,-75.28,'huila|neiva|pitalito',''],
  ['La Guajira',11.54,-72.91,'guajira|la guajira|riohacha|maicao|uribia',''],
  ['Magdalena',11.24,-74.20,'santa marta|sierra nevada de santa marta|departamento del magdalena','magdalena|cienaga'],
  ['Meta',4.14,-73.63,'villavicencio|departamento del meta|puerto gaitan','el meta'],
  ['Nariño',1.21,-77.28,'tumaco|ipiales|san juan de pasto','narino|pasto'],
  ['Norte de Santander',7.89,-72.50,'norte de santander|cucuta|ocana|catatumbo|tibu',''],
  ['Putumayo',1.15,-76.65,'putumayo|mocoa|puerto asis',''],
  ['Quindío',4.53,-75.68,'quindio|calarca','armenia'],
  ['Risaralda',4.81,-75.69,'risaralda|dosquebradas','pereira'],
  ['San Andrés',12.58,-81.70,'san andres y providencia|archipielago de san andres','san andres'],
  ['Santander',7.12,-73.12,'bucaramanga|barrancabermeja|floridablanca|san gil','santander'],
  ['Sucre',9.30,-75.40,'sincelejo|tolu|corozal','sucre'],
  ['Tolima',4.44,-75.24,'tolima|ibague|el espinal',''],
  ['Valle',3.45,-76.53,'valle del cauca|cali|buenaventura|tulua|jamundi|yumbo','palmira|buga|cartago|valle'],
  ['Vaupés',1.25,-70.23,'vaupes|mitu',''],
  ['Vichada',6.19,-67.49,'vichada|puerto carreno|cumaribo','']
];

/* dónde se apoya la marca, cuando el centro que trae Natural Earth no conviene: el de
   Rusia queda pegado a Ucrania, y son dos países que suelen salir juntos */
const PUNTO={RUS:[96,61],NOR:[9,61.6],FRA:[2.6,46.7],CHL:[-70.8,-33.6],USA:[-98.5,39.4],HRV:[16.2,45.6]};

/* ---------- leer ---------- */
const doc=JSON.parse(fs.readFileSync(FUENTE,'utf8'));
const limpio=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const paises=new Map();                       // código → {props, anillos:[[lon,lat]…]}
for(const f of doc.features){
  const c0=f.properties.ADM0_A3, c=CON[c0]||c0; if(FUERA.has(c0)) continue;
  if(!paises.has(c)) paises.set(c,{p:null,anillos:[]});
  const P=paises.get(c); if(c===c0) P.p=f.properties;
  const polis=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  for(const poli of polis) for(const an of poli) P.anillos.push(an.slice(0,-1));
}

/* ---------- topología: la frontera entre dos países es UNA línea ----------
   Si cada país se adelgaza por su lado, la misma frontera queda distinta de un lado
   y del otro, y se abren rendijas. Aquí los anillos se parten donde se juntan tres
   países, cada tramo se adelgaza una sola vez y los dos vecinos usan el mismo. */
const llave=p=>p[0].toFixed(5)+','+p[1].toFixed(5);
const vecinos=new Map();
for(const P of paises.values()) for(const an of P.anillos) for(let i=0;i<an.length;i++){
  const k=llave(an[i]), a=llave(an[(i-1+an.length)%an.length]), b=llave(an[(i+1)%an.length]);
  let s=vecinos.get(k); if(!s) vecinos.set(k,s=new Set()); s.add(a); s.add(b);
}
const cruce=p=>vecinos.get(llave(p)).size>2;
function area2(a,b,c){ return Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])); }
/* Visvalingam: quita primero el punto que menos se nota */
function adelgazar(pts,umbral,minimo){
  const n=pts.length; if(n<=minimo) return pts;
  const ant=pts.map((_,i)=>i-1), sig=pts.map((_,i)=>i+1), peso=pts.map((p,i)=>i===0||i===n-1?Infinity:area2(pts[i-1],p,pts[i+1])/2);
  let quedan=n; const vivos=new Array(n).fill(true);
  // montículo sencillo
  const h=[]; const sube=i=>{ while(i>0){ const j=(i-1)>>1; if(h[j][0]<=h[i][0]) break; [h[i],h[j]]=[h[j],h[i]]; i=j; } }, baja=i=>{ for(;;){ let m=i; const l=2*i+1, r=l+1; if(l<h.length&&h[l][0]<h[m][0]) m=l; if(r<h.length&&h[r][0]<h[m][0]) m=r; if(m===i) break; [h[i],h[m]]=[h[m],h[i]]; i=m; } };
  const mete=(w,i)=>{ h.push([w,i]); sube(h.length-1); }, saca=()=>{ const t=h[0], u=h.pop(); if(h.length){ h[0]=u; baja(0); } return t; };
  for(let i=1;i<n-1;i++) mete(peso[i],i);
  while(h.length&&quedan>minimo){
    const [w,i]=saca(); if(!vivos[i]||w!==peso[i]) continue; if(w>umbral) break;
    vivos[i]=false; quedan--; const a=ant[i], b=sig[i]; sig[a]=b; ant[b]=a;
    for(const j of [a,b]) if(j>0&&j<n-1){ peso[j]=Math.max(w,area2(pts[ant[j]],pts[j],pts[sig[j]])/2); mete(peso[j],j); }
  }
  return pts.filter((_,i)=>vivos[i]);
}
const tramos=new Map();
function tramo(pts,fino,cerrado){
  const ks=pts.map(llave), ida=ks.join(' '), alReves=ks.slice().reverse().join(' '), k=ida<alReves?ida:alReves;
  let t=tramos.get(k);
  if(!t){ const base=ida<alReves?pts:pts.slice().reverse(); const xy=proyectar(base); t=adelgazar(xy,fino?.6:7,cerrado?4:2); tramos.set(k,t); }
  return ida<alReves?t:t.slice().reverse();
}
let corrido=0;
function proyectar(lonlat){ return lonlat.map(([lon,lat])=>{ let l=lon-CENTRO+corrido; const [x,y]=crudo(l,lat); return [x*ESCALA+ANCHO/2,(ARRIBA-y)*ESCALA]; }); }
const FINOS=new Set(['COL']);                 // Colombia se mira de cerca: se le deja más detalle
const areaAnillo=xy=>{ let s=0; for(let i=0;i<xy.length;i++){ const a=xy[i], b=xy[(i+1)%xy.length]; s+=a[0]*b[1]-b[0]*a[1]; } return Math.abs(s/2); };

const salida=[]; let puntos=0;
for(const [c,P] of paises){
  const fino=FINOS.has(c), partes=[];
  for(const an of P.anillos){
    // las islas del otro lado del meridiano 170 O pasan enteras al otro borde
    const medio=an.reduce((s,p)=>s+p[0],0)/an.length; corrido= medio-CENTRO<-180?360:medio-CENTRO>180?-360:0;
    const bruta=areaAnillo(proyectar(an));
    // un tramo hereda el corrido del primer anillo que lo pide: un anillo y sus vecinos siempre están del mismo lado
    const cortes=[]; an.forEach((p,i)=>{ if(cruce(p)) cortes.push(i); });
    let xy=[];
    if(!cortes.length){ // isla: se empieza siempre por el mismo punto para que dos anillos iguales den el mismo tramo
      let m=0; const ks=an.map(llave); ks.forEach((k,i)=>{ if(k<ks[m]) m=i; });
      const g=an.slice(m).concat(an.slice(0,m)); g.push(g[0]); xy=tramo(g,fino,true).slice(0,-1);
    } else for(let q=0;q<cortes.length;q++){
      const a=cortes[q], b=cortes[(q+1)%cortes.length], pts=[]; let i=a; do{ pts.push(an[i]); i=(i+1)%an.length; }while(i!==b); pts.push(an[b]);
      xy=xy.concat(tramo(pts,fino||pts.length&&FINOS.has(c),false).slice(0,-1));
    }
    partes.push({xy,area:bruta});
  }
  partes.sort((a,b)=>b.area-a.area);
  const quedan=partes.filter((p,i)=>p.xy.length>=3&&(i===0||p.area>(fino?4:22)));
  const d=quedan.map(p=>{ // en enteros y de a diferencias: ocupa la mitad
    let px=0,py=0,s='',n=0; p.xy.forEach(([x,y],i)=>{ const X=Math.round(x*(fino?1:1)), Y=Math.round(y); if(i&&X===px&&Y===py) return; s+= i? (X-px)+','+(Y-py)+' ' : 'M'+X+','+Y+'l'; px=X; py=Y; n++; }); puntos+=n; return n>2?s.trim()+'z':''; }).join('');
  const pr=P.p; if(!pr) continue;
  const [x,y]=punto(...(PUNTO[c]||[pr.LABEL_X,pr.LABEL_Y])), nom=NOMBRE[c]||pr.NAME_ES;
  const nombres=new Set(['NAME_ES','NAME_EN','NAME_PT','NAME_FR','NAME_IT','NAME_DE'].map(k=>limpio(pr[k])).concat((ALIAS[c]||'').split('|').map(limpio)).filter(n=>n.length>1&&!NUNCA.has(n)));
  salida.push({c,n:nom,x:Math.round(x),y:Math.round(y),a:[...nombres].join('|'),d});
}
/* un alias que apunta a dos países no apunta a ninguno */
const dueno=new Map(), chocan=new Set();
salida.forEach(p=>p.a.split('|').forEach(a=>{ if(!a) return; if(dueno.has(a)&&dueno.get(a)!==p.c) chocan.add(a); else dueno.set(a,p.c); }));
if(chocan.size) console.log('Nombres repetidos (se quedan con el primero de la lista de alias a mano):',[...chocan].map(a=>a+'→'+salida.filter(p=>p.a.split('|').includes(a)).map(p=>p.c).join('/')).join(', '));
for(const a of chocan){ const quien=salida.filter(p=>p.a.split('|').includes(a)); const gana=quien.find(p=>(ALIAS[p.c]||'').split('|').map(limpio).includes(a)); quien.forEach(p=>{ if(p!==gana) p.a=p.a.split('|').filter(z=>z!==a).join('|'); }); }

const deptos=DEPTOS.map(([n,lat,lon,a,s])=>{ const [x,y]=punto(lon,lat); return {n,x:+x.toFixed(1),y:+y.toFixed(1),a,s}; });
/* adónde llevan los botones de encima del mapa: [oeste, sur, este, norte] */
const caja=([o,s,e,n])=>{ let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(let i=0;i<=20;i++) for(let j=0;j<=20;j++){ const [x,y]=punto(o+(e-o)*i/20,s+(n-s)*j/20); x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); } return [x0,y0,x1,y1].map(Math.round); };
const vistas=[['mundo','Mundo',null],['colombia','Colombia',[-80,-4.6,-66.4,12.8]],['caribe','México y el Caribe',[-117,6,-59,32.5]],['sur','Suramérica',[-82,-55.5,-34,12.8]],['europa','Europa',[-11,35,42,64]],['oriente','Medio Oriente',[24,12,64,42]],['africa','África',[-18,-35,52,37.5]],['asia','Asia',[62,-11,150,52]]].map(([id,n,b])=>({id,n,caja:b?caja(b):[0,0,ANCHO,ALTO]}));
const fuera={v:1,fuente:'Natural Earth, dominio público',ancho:ANCHO,alto:ALTO,vistas,paises:salida.sort((a,b)=>a.n.localeCompare(b.n)),deptos};
const destino=path.join(__dirname,'..','mundo.json');
fs.writeFileSync(destino,JSON.stringify(fuera));
const zlib=require('zlib'), peso=fs.statSync(destino).size;
console.log(`mundo.json: ${salida.length} países, ${puntos} puntos, ${Math.round(peso/1024)} KB (${Math.round(zlib.gzipSync(fs.readFileSync(destino)).length/1024)} KB en camino), ${ANCHO}×${ALTO}`);
