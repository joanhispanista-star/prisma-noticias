# Prisma · Noticias del mundo

Las noticias del mundo contadas por 221 medios de todos los lados. Cada historia muestra cuántos la cuentan, desde dónde, **de qué lado está cada medio (izquierda–derecha)** y quién es su dueño, para que el lector decida.

- **App en vivo:** https://joanhispanista-star.github.io/prisma-noticias/
- **Instalable:** en escritorio (Chrome/Edge → *Instalar*) y en iPhone (Safari → *Añadir a pantalla de inicio*). Funciona **sin internet** una vez abierta (service worker).
- **Tus datos** (preferencias, guardados, clave de traducción) viven solo en tu dispositivo (localStorage).

## Estructura del código
Sin compilar y sin dependencias. Se sirve por web; **no** se abre por `file://`, porque los datos se cargan con `fetch`.

| Archivo | Qué es |
|---|---|
| `noticias.html` | El cascarón: el HTML de todas las pestañas y los dibujos de la interfaz. Carga los cuatro scripts **en este orden**. |
| `historias.js` | Qué titulares hablan del mismo hecho, qué es un titular y qué no, y en qué idioma está. No toca el DOM: lo usan igual la app, el robot y el verificador. |
| `portada.js` | La portada: el orden de las historias, el espectro, la historia abierta. |
| `mapa.js` + `mundo.json` | El mapa, dibujado por Prisma con datos de Natural Earth (dominio público). |
| `app.js` | Todo lo demás. En `boot()` carga el catálogo y arranca. |
| `estilos.css` | Todo el diseño. La cabecera explica las tres reglas de color y de letra. |
| `catalogo.json` | Los **221 medios** (lado, dueño, país del dueño, RSS…). Una línea por medio. |
| `envivo.json` | Los canales de televisión. No se escribe a mano: lo generan las herramientas. |
| `sw-prisma.js` | Hace la app instalable y que abra sin internet. |
| `privacidad.html` | Qué guarda la app, qué sale de ella y hacia dónde. |
| `cloudflare-worker.js` + `DESPLEGAR-PUENTE.txt` | Puente propio, opcional, para no depender de los públicos. |

Los cuatro scripts comparten el ámbito global: un `const` con el mismo nombre en dos archivos rompe la página entera.

## Qué incluye
- **Portada:** las historias que más medios cuentan. El tamaño del titular sale de cuántos son; nadie las escoge. Abrir una muestra qué titula cada lado.
- **Mapa:** de qué país habla cada titular.
- **Comparar:** un tema, contado por cada lado.
- **En vivo, Canal, Video, Shorts y Radio.** El Canal es un reportero automático que lee en voz alta los titulares, citando al medio.
- **Medios:** los 221, con su lado, su dueño y quién los clasificó.
- **Comunidad:** lo de tu municipio, desmentidos, reportes y eventos.
- **Archivo:** documentales, televisión desde 2009 y portadas de otros días.

## Antes de publicar
```bash
node herramientas/verificar.js             # tiene que terminar en 0 FALLOS
node herramientas/robot-titulares.js       # una vuelta del robot aquí mismo; deja herramientas/salida/titulares.json
node herramientas/servidor.js              # sirve la carpeta en http://localhost:8203
```

**El número de la versión sube en cada publicación** que toque el diseño o el código. Va en
tres sitios y es el mismo: `V` en `sw-prisma.js`, y el `?v=` de `noticias.html` y de
`privacidad.html`. GitHub Pages le dice al navegador que guarde cada archivo 10 minutos; sin
el número nuevo, quien recarga recién publicado recibe la página nueva con el código viejo y
ve la portada vacía (medido el 25-dic-2026). Si se olvida, el verificador lo dice.

**Con mala señal.** La página pide el catálogo y los titulares desde su primera línea (`PRONTO`,
arriba en `noticias.html`), sin esperar a que baje el código, y trae ya puestas las barras de
espera. El archivo del robot se corta cuando deja de llegar, no por ir despacio. Quien vuelve ve
lo de su última visita, con la edad a la vista, mientras baja lo nuevo. Y de cada foto se pide el
tamaño en que se va a ver (`fotoChica`, en `historias.js`), con la original de respaldo. Medido
el 25-dic-2026 con 0,4 Mbps: la primera visita pasa de 23 a 17 segundos, y la del que vuelve al
otro día, de 7,9 a 1,8. Las fotos de la portada, de 1.422 a 665 KB; y bajándola hasta el final en
un teléfono, de 6.057 a 1.036 (26-dic-2026, con las reglas de 16 sistemas de fotos en `CHICAS`).
Hay medios que publican la dirección firmada de la foto grande, que no deja pedir otro tamaño (El
Universo, El Financiero): el robot pregunta a dónde manda, sin bajarla, y guarda la que sí deja
(`seguirFotos`).

## Cómo se decide qué sale en “En vivo”
No por fama ni por el título de la emisión: **por el reloj**. Las herramientas
preguntan a YouTube canal por canal quién está emitiendo y **desde cuándo**. Una
señal continua lleva días o años encendida sin cortarse; una transmisión suelta
—un juicio, una rueda de prensa— unas horas. Solo entran las continuas.

```bash
node herramientas/comprobar-envivo.js      # 1. quién está en vivo ahora
node herramientas/comprobar-senales.js     # 2. cuánto lleva al aire cada uno
node herramientas/resolver-canales.js      # 3. canales de fuera del catálogo
node herramientas/armar-envivo.js          # 4. arma envivo.json
node herramientas/comprobar-incrustable.js # 5. ¿deja YouTube verlo dentro de Prisma?
```

Las dos decisiones a mano están escritas con su motivo en `armar-envivo.js`
(por ejemplo, la señal 24 h de CGTN quedó fuera: es un canal de viajes, no de
noticias). Si un canal deja de emitir, el reproductor lo dice; para refrescar la
lista se vuelven a correr los pasos.

## Sobre el lado de cada medio
A 119 de los 221 los evalúan clasificadores independientes: **AllSides**, **Media Bias/Fact Check** o **Ad Fontes Media**. A los otros 102, casi todos de Colombia y América Latina, no los mira ninguno, y **su lado y su credibilidad los estimó Prisma** por su dueño, su historia y su línea editorial. La ficha de cada medio dice cuál es el caso. Los estatales van aparte, con el gobierno que los paga.

---
Parte de la familia **Joan te presta**.
