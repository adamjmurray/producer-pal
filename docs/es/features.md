---
title: Funciones
description:
  Lista completa de funciones de Producer Pal, el servidor MCP para Ableton que
  lleva la IA a Ableton Live, con 22 herramientas para pistas, clips MIDI/de
  audio, dispositivos y arreglos.
sourceHash: "0a2ef071c08a3bbd"
---

# Funciones {#features}

Producer Pal es un servidor MCP para Ableton que permite a cualquier IA leer,
crear y modificar tu Live Set. Dile a la IA lo que quieres y usará más de 20
herramientas para trabajar con pistas, clips, dispositivos y el arreglo.

Funciona con prácticamente cualquier IA, incluida su
[interfaz de chat integrada](/guide/chat-ui), apps de escritorio como
[Claude Desktop](/installation/claude-desktop) y
[ChatGPT](/installation/chatgpt-app), herramientas de línea de comandos y apps
web. Los agentes de programación pueden usar la [Agent Skill](/guide/skills)
portátil en lugar de MCP, y la [API REST](/guide/rest-api) ofrece las mismas
herramientas por HTTP simple, sin ninguna IA de por medio.

[Empieza aquí →](/installation)

## Qué puede hacer {#what-it-can-do}

- **Pistas y mezcla**: añade pistas MIDI, de audio y de retorno; ajusta
  ganancia, panorama, envíos, ruteo, monitorización, mute/solo/arm, nombres y
  colores. [Herramientas de pistas →](/features/tools#track-tools)
- **Clips MIDI**: escribe y edita notas en una
  [notación de texto](#custom-music-notation) pensada para modelos de lenguaje,
  con rangos de velocity, probabilidad y ritmos complejos, y luego dales otra
  forma con [transformaciones](#transforms).
  [Herramientas de clips →](/features/tools#clip-tools)
- **Clips de audio**: coloca samples, ajusta ganancia, transposición y opciones
  de warp, cambia la región y organízalos en la línea de tiempo. Producer Pal
  gestiona el audio pero no puede escucharlo; consulta
  [Limitaciones](/features/limitations). Puede
  [enviar el archivo de origen de un clip](/features/tools#sample-audio) a una
  IA que sí pueda, y con un [PPal Analyzer](#ppal-analyzer) en una pista puede
  [medir el sonido](/features/tools#ppal-read-track) para darte consejos de
  mezcla. [Herramientas de clips →](/features/tools#clip-tools)
- **Arreglo**: coloca, mueve, divide y duplica clips a lo largo de la línea de
  tiempo, añade localizadores y apila versiones alternativas en
  [carriles de toma](#take-lanes).
  [Herramientas de clips →](/features/tools#clip-tools)
- **Automatización**: dibuja envolventes en los clips para parámetros del
  mezclador y de dispositivos, con rampas, saltos y curvas. En los clips de la
  vista Arrangement escribe la automatización de la pista sobre el clip, con
  limitaciones. Necesita el [Remote Script](/guide/remote-script); consulta
  [Automatización de clips](/guide/automation) y
  [Limitaciones](/features/limitations).
- **Vista Session**: crea escenas, captura lo que está sonando en una nueva y
  dale a una escena su propio tempo y compás.
  [Herramientas de escenas →](/features/tools#scene-tools)
- **Dispositivos e instrumentos**: añade y controla instrumentos y efectos
  nativos de Live, crea Drum Racks e instrumentos Simpler a partir de samples,
  mete dispositivos en racks y controla variaciones de macros. Los plug-ins
  VST/AU de terceros se pueden añadir con [control total](/guide/plugins) para
  que todos sus parámetros sean controlables (Remote Script y Live 12.4+); uno
  que Live ya tenga cargado necesita un paso de mapeo, consulta
  [Limitaciones](/features/limitations).
  [Herramientas de dispositivos →](/features/tools#device-tools)
- **Librería**: busca en el navegador de Live por nombre o etiqueta, explora su
  taxonomía de categorías, ordena samples por similitud con un sample de
  referencia y lista los plug-ins instalados (Live 12.4+). También se buscan las
  carpetas que añadas a Places en el navegador de Live.
  [Librería →](/features/tools#ppal-library)
- **Reproducción**: inicia y detén la reproducción en Session o Arrangement,
  lanza clips y escenas, define puntos de loop y salta a localizadores.
  [Reproducción →](/features/tools#ppal-playback)
- **Ajustes y vista general del proyecto**: lee todas las pistas y escenas en
  una sola llamada, con el número de clips de cada pista; cambia el tempo, el
  compás y la escala.
  [Herramientas del Live Set →](/features/tools#live-set-tools)
- **Contexto y memoria**: notas del proyecto, preferencias globales y la memoria
  que la IA va creando mientras trabajas. [Contexto y memoria →](/guide/context)

Todas las herramientas, con su lista completa de parámetros:
**[Referencia de herramientas →](/features/tools)**

Lo que no puede hacer (reconocer o generar audio, ver cambios de compás, agrupar
pistas): **[Limitaciones →](/features/limitations)**

### PPal Analyzer {#ppal-analyzer}

Un efecto de audio complementario que mide una pista mientras Live reproduce:
nivel, anchura estéreo, fase y balance de frecuencias. La IA usa los números
para darte consejos de mezcla y pregunta antes de añadir uno. Por defecto se
mantiene como último dispositivo de la pista, así que mide todos los demás.
[Read Track →](/features/tools#ppal-read-track)

## Notación MIDI {#custom-music-notation}

Producer Pal le da a la IA una notación musical en texto para componer, en lugar
de datos MIDI de notas en bruto, así puede convertir "compás 3, tiempo 2" en la
posición correcta dentro de un clip o en la línea de tiempo del arreglo. La usan
[Create Clip](/features/tools#ppal-create-clip),
[Update Clip](/features/tools#ppal-update-clip) y
[Read Clip](/features/tools#ppal-read-clip).

Hay tres notaciones disponibles. El ajuste del dispositivo elige la
predeterminada, y un cliente puede
[cambiarla en cada petición](/guide/rest-api#per-request-notation):

- **[`bar|beat`](/features/midi-notation#bar-beat)**: la predeterminada.
  Compacta y expresiva: las alturas son nombres (`C3`, `F#4`), el tiempo es
  `bar|beat` (`1|1`, `2|3`), las duraciones son valores de nota (`n/4`, `n/8`),
  y además hay rangos de velocity, probabilidad y copia de compases.
- **[MIDI JSON](/features/midi-notation#midi-json)**: las notas como un array
  JSON compacto. La más exacta, y la más fácil de generar y analizar para los
  agentes de programación.
- **[Stark](/features/midi-notation#stark)**: una notación literal que se puede
  leer y volver a escribir sin pérdidas, con símbolos de acordes y líneas de
  batería basadas en eventos, adecuada para modelos pequeños y locales.

[Lee la guía completa de notación →](/features/midi-notation)

## Transformaciones {#transforms}

Aplica cambios complejos a los clips con expresiones matemáticas mediante
[Create Clip](/features/tools#ppal-create-clip),
[Update Clip](/features/tools#ppal-update-clip) y
[Duplicate](/features/tools#ppal-duplicate). Las transformaciones funcionan
igual en todas las notaciones. Al actualizar o duplicar varios clips a la vez,
una sola cadena de transformación se aplica a todos los clips/copias. Usa
aritmética con `clip.index` o `clipseq()` dentro de la cadena para variar cada
clip:

- **Transformar notas MIDI**: velocity, altura, timing, duración, probabilidad
- **Transformar clips de audio**: ganancia, transposición
- **Formas**: ondas de LFO (`sin`, `cos`, `tri`, `saw`, `square`), rampas,
  curvas, aleatorización con rangos arbitrarios, elección entre conjuntos de
  valores (p. ej., notas de un acorde)
- **Variables de contexto**: accede al orden de las notas (`note.index`) y a los
  metadatos del clip (`clip.duration`, `clip.index`, `clip.position`) en las
  expresiones
- **Selectores**: apunta a rangos de alturas concretos (p. ej., `C3:`, `C3-C5:`)
  o a rangos de tiempo (p. ej., `1|1-2|4:`), o a ambos en cualquier orden (p.
  ej., `C3 1|1-2|4:` o `1|1-2|4 C3:`)

[Lee la guía completa de transformaciones →](/features/midi-notation#transforms)

## Rutas {#paths}

Todo lo que hay en tu Live Set tiene una dirección corta, contando desde 0: `t2`
es la tercera pista, `t2/s3` un slot de clip, `s3` una escena, `rt0` la primera
pista de retorno, `mt` la pista principal, `t1/d0` un dispositivo y `t1/d0/pC1`
un pad de un Drum Rack. Las lecturas indican una ruta junto a cada id y las
herramientas de escritura aceptan una, así que la IA puede actuar sobre lo que
acaba de leer sin tener que buscarlo otra vez.

Un clip del arreglo se identifica por una posición en la línea de tiempo:
`t0[5|1]` es el clip que suena en el compás 5 de la pista 0, aunque haya
empezado antes, y `t0/l1[5|1]` el que está en su segundo
[carril de toma](#take-lanes). Una posición puede nombrar un localizador en
lugar de contar compases, `t0[loc:Chorus]`, y sigue apuntando al sitio correcto
después de mover esa sección.

Un `+` nombra un lugar que aún no existe, para crear o mover: `t+` añade una
pista al final, `s+` una escena, `rt+` una pista de retorno, y más adentro de
una ruta `t0/d+` un dispositivo, `t0/d0/c+` una cadena de rack y `t0/l+` un
carril de toma.

Un dispositivo también se puede nombrar por su tipo: `t0/inst` es el instrumento
de la pista esté donde esté, y `t0/afx0` / `t0/mfx0` su primer efecto de audio /
efecto MIDI.

## Carriles de toma {#take-lanes}

Los carriles de toma (take lanes) de Live apilan versiones alternativas de un
clip del arreglo en la misma posición, y solo suena la toma activa, así puedes
probar variaciones sin llenar la línea de tiempo.

- Un carril forma parte de la ruta: `t2/l0` es el primer carril de toma de la
  tercera pista. `t2` a secas es el carril principal. La IA puede crear clips en
  los carriles, apilar copias y mover clips entre carriles y pistas.
- Limitaciones: hasta 10 carriles de toma por pista desde Producer Pal, y la API
  de Live no puede eliminar clips de los carriles de toma. Despliega la flecha
  de carriles de toma en la cabecera de una pista en Live para verlos.

Tienes todos los detalles en la
[referencia de herramientas](/features/tools#take-lanes).

## Control por red {#network-control}

Controla Ableton Live desde otro ordenador de tu red local activando
[un ajuste del dispositivo](/installation/remote-access#local-networks). Para un
control totalmente remoto, usa
[túneles web](/installation/remote-access#web-tunnels).

## Modo para modelos pequeños {#small-model-mode}

Adapta Producer Pal a modelos de IA menos capaces devolviendo [skills](#skills)
simplificadas y quitando parámetros y herramientas avanzados de los esquemas de
las herramientas (por ejemplo [Manage](/features/tools#ppal-manage)). Es un
trabajo de I+D en curso que busca que los
[modelos locales](/installation/choose-local) sean viables para un uso
totalmente offline, gratuito y privado. Actívalo en la
[pestaña Setup del dispositivo](/guide/device#behavior) (lo predeterminado que
usan los clientes MCP), en los ajustes de la [interfaz de chat](/guide/chat-ui)
o para un solo cliente MCP con el
[flag `--small-model-mode`](/guide/npx-cli#flags). Una sola petición también
puede [cambiarlo](/guide/rest-api#per-request-small-model-mode). Además, es lo
que más reduce el coste de una conversación; consulta
[Optimización](/guide/optimizing#small-model-mode) para ver lo que se gana y lo
que se pierde.

## Elegir un conjunto de herramientas {#toolset}

No tienes por qué usar todas las herramientas. Al quitar una se elimina su
esquema _y_ la parte de las [skills](#skills) que la explica, así que un
conjunto más reducido abarata cada conversación: solo `read-only` recorta los
esquemas y las skills en torno a un 65%. Merece la pena si solo usas una parte
de Producer Pal o si utilizas un
[modelo pequeño/local](/installation/choose-local) que funciona mejor con una
lista corta de herramientas. Consulta [Optimización](/guide/optimizing) para ver
las cifras y las demás opciones.

::: info Cuántas herramientas hay

Producer Pal tiene **22 herramientas** activadas por defecto. Hay otras dos
experimentales y desactivadas por defecto:
[Direct Live API](/features/tools#ppal-live-api) y [Subagent](#subagents). La
interfaz de chat cuenta las 24, por eso muestra `22/24`. Las demás apps de IA
solo ven las herramientas activadas: 22, o 23 con Direct Live API activada.
Subagent solo está en la interfaz de chat.

:::

Dónde se configura depende del cliente:

- **[Interfaz de chat](/guide/chat-ui#tools)**: la pestaña Tools, para cada
  conversación y cada [preset](/guide/chat-ui#presets).
- **Clientes MCP mediante [`npx producer-pal`](/guide/npx-cli#toolset)**: los
  flags `--tools` y `--disable-tools`. Ejecuta
  `npx producer-pal@latest --list-tools` para ver los nombres de los grupos y
  las herramientas que ofrece tu dispositivo ahora mismo.
- **[Claude Desktop](/installation/claude-desktop)**: los ajustes **Tools** y
  **Disable tools** de la extensión.
- **[API REST](/guide/rest-api#per-request-toolset)**: la cabecera
  `x-producer-pal-disabled-tools`, en cada petición. Es también lo que envía el
  flag `--disable-tools` de la [Agent Skill](/guide/skills).

Todas estas opciones son por cliente, así que reducir las herramientas de un
cliente no afecta a la interfaz de chat ni a nada más, igual que las
[cabeceras de notación y de modo para modelos pequeños](/guide/rest-api#per-request-settings)
que viajan con ella. Todos los clientes anteriores mantienen `ppal-connect`,
porque es la forma en que la IA se conecta y recibe las skills. Solo la cabecera
directa te permite quitarla.

## Subagentes {#subagents}

En la [interfaz de chat](/guide/chat-ui#subagents), la IA puede pasar una tarea
independiente a un asistente anidado que trabaja en el mismo Live Set:
planificar el arreglo de un tema, luego delegar cada parte y revisar los
resultados. Las tareas independientes se ejecutan en paralelo, y a un subagente
se le puede dar más trabajo en lugar de sustituirlo por uno nuevo.

Lo importante es tanto el coste y el contexto como la velocidad: la
transcripción de un subagente nunca entra en la conversación principal, solo su
respuesta final, y cada uno puede usar un modelo más barato con menos
herramientas que el asistente que lo dirige. Para esa combinación sirven los
[presets](/guide/chat-ui#presets): un conjunto con nombre de proveedor, modelo,
herramientas y notación, con uno designado como el que usan los subagentes. Es
experimental y está desactivado por defecto.

[Configura los subagentes →](/guide/chat-ui#subagents)

## Skills {#skills}

La [herramienta Connect](/features/tools#ppal-connect) devuelve un conjunto de
skills que enseña a la IA a usar la [notación](/features/midi-notation), las
[transformaciones](/features/midi-notation#transforms), las rutas de
dispositivos y otras convenciones de Producer Pal. Se envía a los clientes MCP
externos en el resultado de `ppal-connect` y la
[interfaz de chat](/guide/chat-ui) integrada lo usa en cada conversación.

El texto exacto depende de la [notación](/features/midi-notation) activa, del
[modo para modelos pequeños](#small-model-mode), de qué [herramientas](#toolset)
están activadas y de si el [Remote Script](/guide/remote-script) está en marcha
y [sample audio](/features/tools#sample-audio) está activado, así que en lugar
de reproducirlo aquí:

- **Léelas** en la [pestaña Skills](/guide/context#skills) de la interfaz de
  chat → **Preview**, que monta el documento completo para cualquier notación y
  tamaño de modelo, con tus propios cambios aplicados. Una ★ marca la
  combinación que usan tus ajustes actuales, y un indicador de tamaño muestra lo
  que te cuesta en cada conversación.
- **Cámbialas**: cada fragmento se puede sustituir o quitar. Consulta
  [Personalizar las skills](/guide/customizing-skills).
- **Consulta el código fuente** en
  [`src/skills/`](https://github.com/adamjmurray/producer-pal/tree/main/src/skills)
  en GitHub.

### Agent Skill (para agentes de programación) {#agent-skill}

No hay que confundirla con las skills anteriores: una
**[Agent Skill](/guide/skills)** es la convención portátil `SKILL.md` que
comparten Claude Code, Codex CLI y Antigravity CLI. Producer Pal incluye una:
una carpeta lista para usar que maneja la [API REST](/guide/rest-api), así un
agente de programación puede controlar Ableton Live sin ningún cliente MCP.

Se queda en un arranque mínimo en lugar de copiar las instrucciones: le dice al
agente que llame primero a [`ppal-connect`](/features/tools#ppal-connect), que
devuelve el mismo conjunto de skills descrito arriba. Las nuevas herramientas y
las actualizaciones de las skills llegan en esa respuesta automáticamente, así
que el `SKILL.md` nunca tiene que cambiar.

[Configura la Agent Skill →](/guide/skills)
