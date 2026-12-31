---
title: "El puente: JSON por cables de patch"
description:
  Cómo Producer Pal conecta su servidor MCP de Node.js con el motor de la Live
  API dentro de un dispositivo Max for Live, enviando JSON por cables de patch.
sourceHash: "7ecbe750b8bb46ab"
---

# El puente: JSON por cables de patch {#the-bridge-json-over-patch-cables}

[Cómo se ejecuta dentro de Ableton Live](/how-it-works/running-inside-live)
explica _por qué_ Producer Pal une un servidor Node.js y la API completa de Live
en un solo dispositivo Max for Live. Aquí verás cómo se comunican realmente: dos
entornos de ejecución de JavaScript separados que se envían **JSON por cables de
patch de Max**.

## Dos entornos de ejecución en un dispositivo {#two-runtimes-in-one-device}

Dentro del dispositivo Producer Pal hay dos objetos de JavaScript conectados
entre sí en el patch de Max:

- **`node.script`** ejecuta `mcp-server.mjs`, el servidor MCP completo de
  **Node.js**. Aquí es donde se conecta la IA y donde están los paquetes de npm
  y la red, pero **no** tiene acceso a la Live API.
- **`v8`** ejecuta `live-api-adapter.js`, un motor de JavaScript con **acceso
  directo a la Live API**, pero sin Node.js, sin npm y sin red.

Ninguno de los dos puede llamar al otro directamente. Lo único que los conecta
es el propio patch de Max: **cables de patch** que llevan mensajes de Max de un
lado a otro. Así que cada petición y cada respuesta es un mensaje de Max enviado
por un cable de un entorno al otro.

Un mensaje de Max es una lista de "átomos" (símbolos y números). Para pasar una
llamada a una herramienta por ese cable, Producer Pal serializa todo en
**cadenas JSON** y las envía como átomos.

Este es el patch principal real:

![El patch de Max principal de Producer Pal, con los objetos node.script y v8 conectados entre sí](/img/main-max-patch.png)

`node.script ./mcp-server.mjs` y `v8 ./live-api-adapter.js` están cerca del
centro, con cables de patch entre ellos. El resto es la fontanería del propio
dispositivo: los objetos **`s ---…`** (send) y **`r ---…`** (receive) son
conexiones inalámbricas con las otras pestañas del dispositivo (**Context** y
**Setup**) y con el indicador de estado del servidor (el subpatcher
`p node-status`, mostrado como bpatcher). El puente en sí es solo el par
`node.script` ↔ `v8`.

## Un viaje de ida y vuelta {#a-round-trip}

Cuando la IA llama a una herramienta, este es el camino que siguen los datos:

1. **Node → V8 (petición).** El servidor MCP emite un mensaje de Max:

   ```
   mcp_request  <requestId>  <toolName>  <argsJSON>  <contextJSON>
   ```

   El `requestId` es un UUID que sirve para emparejar la respuesta, cuando
   llegue, con la promesa que la espera. El patch dirige este mensaje al
   manejador `mcp_request()` del objeto `v8`.

2. **V8 hace el trabajo.** Analiza el JSON, ejecuta la herramienta contra la
   Live API (lanzar clips, escribir notas, leer pistas, lo que se haya pedido) y
   construye un objeto de resultado.

3. **V8 → Node (respuesta).** Serializa el resultado de nuevo a JSON y lo envía
   de vuelta como un mensaje `mcp_response`, que el servidor empareja con el
   `requestId` original y entrega a la IA.

Sencillo en teoría. Dos cosas lo hacen más difícil de lo que parece.

## Problema 1: los mensajes tienen una longitud máxima {#problem-1-messages-have-a-maximum-length}

Un solo átomo de un mensaje de Max no puede ser tan largo como quiera. Hay un
límite estricto de unos **32.767 bytes** de UTF-8 (un carácter japonés ocupa 3,
un emoji 4). La mayoría de las respuestas se quedan muy por debajo: el
[formato `compact`](/guide/optimizing#keep-responses-compact) predeterminado
está optimizado en tokens, y las herramientas de lectura solo devuelven la lista
`include` que se les pidió. Pero una lectura lo bastante grande sigue llegando
al límite, como un clip con miles de notas. Si eso se envía como un solo átomo,
Max lo trunca sin avisar y corrompe el mensaje.

Por eso el lado de V8 **trocea** la cadena JSON antes de enviarla, en partes lo
bastante pequeñas para sobrevivir al cable:

```
MAX_CHUNK_SIZE = 10000   // UTF-16 units: at most 30,000 bytes, whatever the text
MAX_CHUNKS     = 300     // up to ~3 MB per response
```

`planChunks()` corta el JSON de izquierda a derecha en trozos (sin partir nunca
un emoji por la mitad) y los envía como **varios átomos en un solo mensaje**. El
receptor los vuelve a unir con un simple `join("")`. Esto se apoya en una
garantía que nos da Max: los átomos de un mismo mensaje llegan **en el orden en
que se enviaron**, así que no hacen falta números de secuencia por trozo.

Si una respuesta llegara a necesitar más de 300 trozos (~3 MB), Producer Pal se
niega a enviar un bloque corrupto. En su lugar, sustituye el contenido por un
error claro de "respuesta demasiado grande". (Puedes encontrar la lógica de
troceado en
[`mcp-responses.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/shared/mcp-responses.ts).)

## Problema 2: llevar los avisos a la respuesta correcta {#problem-2-getting-warnings-onto-the-right-response}

El segundo problema es más sutil. Mientras se ejecuta una herramienta, el código
de V8 puede querer avisar a la IA de algo, como un parámetro obsoleto que aun
así aceptó. Un aviso no hace fallar la llamada, así que tiene que llegar a la IA
como parte de la respuesta.

Pero hay una trampa: **la salida de registro y de errores de un entorno de
ejecución no viaja por los cables de patch.** Cuando el objeto `v8` imprime en
la consola de Max, ese texto va a la ventana de Max. No forma parte de ningún
mensaje que salga del objeto, así que los avisos se tienen que recoger a
propósito y **coser en el mensaje de respuesta** antes de que vuelva a Node.

Lo complicado es _qué_ respuesta. Una llamada a una herramienta no es lo único
que se está ejecutando: las llamadas en paralelo son habituales, y parte de la
gestión interna de Producer Pal se ejecuta cuando una respuesta ya ha salido. Un
aviso que se añade a la primera respuesta que salga es peor que ningún aviso: le
cuenta a una petición un error que cometió otra.

Por eso `emitWarning()` entrega cada aviso a la petición en curso, que lo guarda
y lo añade a **su propia** respuesta (consulta
[`v8-warning-capture.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/shared/max/v8-warning-capture.ts)).
V8 tiene un solo hilo, así que mantener eso apuntando a la petición correcta se
reduce a unas pocas reglas: una petición se vuelve a declarar actual después de
cada `await` que hace, cualquier espera que deje ejecutarse a otra petición (un
viaje de ida y vuelta a Node o una pausa corta) sale de la petición y vuelve a
entrar al reanudarse, y una petición que ya ha respondido nunca vuelve a ser la
actual. Cuando no hay nada en curso, no hay ninguna respuesta a la que añadirlo,
así que el aviso va a la consola de Max: un público real, y no se contamina el
resultado de la herramienta de nadie.

Los avisos cruzan **dentro del JSON de la respuesta**, en su propia lista
`warnings`, así que se trocean junto con todo lo demás. Después del último
trozo, V8 añade un marcador que indica que el mensaje está completo:

```
$$___END_OF_CHUNKS___$$
```

Así que el mensaje de respuesta completo que llega de vuelta al servidor Node
tiene este aspecto:

```
mcp_response  <requestId>  <chunk1> <chunk2> … <chunkN>   $$___END_OF_CHUNKS___$$
└─ message ─┘ └─ id ─────┘ └─ JSON, warnings included ──┘ └──── end marker ─────┘
```

El lado de Node lo desmonta:

- Todo lo que va **antes** del marcador son trozos de JSON → se vuelven a unir y
  se pasan a `JSON.parse()`.
- La **lista `warnings`** sale del JSON analizado → cada aviso se añade a la
  respuesta como un bloque de texto `WARNING:`, y los repetidos se agrupan con
  un contador `(xN)`.

Así, los avisos emitidos al hablar con la Live API terminan como texto que la IA
lee, no como mensajes perdidos en la consola de Max. El marcador también sirve
de comprobación de integridad: si falta, el receptor lanza un error claro en
lugar de analizar un mensaje mal formado.

Es más maquinaria de la que necesitaría un solo proceso, y es lo que permite que
[un solo dispositivo](/how-it-works/running-inside-live) ofrezca un servidor
Node.js y control de Live en tiempo real a la vez.
