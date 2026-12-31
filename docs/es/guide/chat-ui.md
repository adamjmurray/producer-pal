---
description:
  "Guía de la interfaz de chat integrada de Producer Pal: IA para Ableton Live
  en el navegador. Historial, modo de voz, subagentes, presets y configuración."
outline: [2, 3]
sourceHash: "080805c7122ba2b3"
---

# Interfaz de chat {#chat-ui}

La interfaz de chat integrada es un chat en el navegador que viene con Producer
Pal, sin ninguna otra app que instalar.

![Interfaz de chat](/img/producer-pal-chat.png)

## Primeros pasos {#getting-started}

1. Haz clic en "Open Chat UI" en la pestaña Main de la
   [interfaz del dispositivo](/guide/device)
2. Configura tu proveedor de IA en la [configuración](#settings) (se abre
   automáticamente la primera vez). Hasta que lo hagas, el chat muestra un botón
   "Set up chat" que vuelve a abrirla, y no puedes enviar mensajes
3. Haz clic en "Quick Connect" para conectarte a Ableton Live

## Barra superior {#header-bar}

### Izquierda {#left}

<img src="/img/producer-pal-chat-header-left.png" alt="Parte izquierda de la barra superior" width="400"/>

- **Panel de historial** - Muestra u oculta la barra lateral del historial de
  conversaciones
- **Nueva conversación** - Empieza una conversación nueva
- **Estrella de marcador** - Fija la conversación activa
- **Logo, título y versión** - Muestra un enlace "update" cuando hay una versión
  más reciente, y "script update" o "restart Live" cuando hay que actualizar el
  [Remote Script](/guide/remote-script#updating) o hay que reiniciar Live para
  que cargue la versión instalada
- **Estado de la conexión** - Muestra "Ready" cuando está conectado a Ableton

### Derecha {#right}

<img src="/img/producer-pal-chat-header-right.png" alt="Parte derecha de la barra superior" width="450"/>

- **Proveedor y modelo** - Haz clic para abrir la configuración de la conexión
- **Número de herramientas** - Haz clic para abrir la configuración de
  herramientas
- **Tamaño del modelo** - Muestra el modo "large model" o "small model"
- **Ayuda (?)** - Enlace a la documentación. Ocúltalo (aquí y en la
  configuración) con **Show help links** en [Preferences](#preferences)
- **Contexto** - Abre el [editor de contexto](/guide/context) en una vista más
  grande, donde le enseñas a la IA sobre tu proyecto (**Project**) y tus
  preferencias (**Global**), personalizas su prompt de sistema
  (**Instructions**) y sus skills (**Skills**), y revisas lo que recuerda de ti
  (**Memory**). Pulsa el botón de cerrar (✕) para volver al chat
- **Engranaje de configuración** - Abre el diálogo de configuración

## Historial de conversaciones {#conversation-history}

<img src="/img/producer-pal-chat-history-panel.png" alt="Historial de conversaciones" width="400"/>

Muestra u oculta el panel de historial con el icono de panel de la barra
superior. En el móvil ocupa todo el ancho; en pantallas más grandes aparece como
barra lateral.

### Búsqueda {#search}

El cuadro de búsqueda filtra la lista por título, texto de los mensajes y
transcripciones de voz. Bórralo con la ✕ para volver a ver la lista completa.

### Marcadores {#bookmarks}

Marca una conversación con la estrella para fijarla en la sección **Bookmarks**,
al principio de la lista. Las conversaciones marcadas nunca se borran
automáticamente al llegar al límite de almacenamiento. Puedes poner o quitar el
marcador desde el icono de estrella de la barra superior o desde la fila de la
conversación.

### Gestionar conversaciones {#managing-conversations}

Cada conversación de la lista tiene botones de acción que aparecen al pasar el
ratón por encima:

- **Renombrar** - Haz clic en el icono del lápiz para editar el título ahí mismo
  (Enter para guardar, Escape para cancelar)
- **Exportar** - Descarga una sola conversación como archivo JSON
- **Eliminar** - Quita la conversación del historial. Aparece un aviso "Undo"
  que se queda hasta que lo cierras, para que puedas recuperar un borrado que no
  querías hacer (se guardan los diez últimos, el más reciente primero).

Cambiar de conversación o empezar una nueva mientras una respuesta sigue
llegando detiene esa respuesta, así que Producer Pal pregunta antes. En
cualquier caso, la respuesta parcial se guarda en la conversación a la que
pertenece.

Las conversaciones se guardan en la base de datos integrada del navegador
(IndexedDB), y la configuración en el almacenamiento local, con las claves de
API [cifradas](#settings). Esto significa que todos tus datos viven en ese
navegador y ese perfil de usuario concretos, así que no estarán disponibles si
cambias de navegador o de perfil. Usa [Exportar e importar](#export-import) para
mover conversaciones entre navegadores.

Se guardan hasta 200 conversaciones; al llegar al límite, las conversaciones más
antiguas sin marcar se eliminan automáticamente.

### Exportar e importar {#export-import}

La barra de herramientas de la parte superior del panel de historial tiene
botones para:

- **Export all** - Descarga todas las conversaciones en un solo archivo JSON
- **Import** - Carga conversaciones desde un archivo JSON exportado antes. Las
  conversaciones nuevas se añaden y las existentes se actualizan si la versión
  importada es más reciente

Un aviso confirma el resultado de cada operación.

Una conversación importada conserva el prompt de sistema con el que se exportó.
Si ese prompt es distinto del tuyo, la conversación muestra una advertencia con
el prompt completo, ya que el modelo lo seguirá. Importa solo archivos de
confianza.

## Conversaciones {#conversations}

![Conversación](/img/producer-pal-chat-conversation.png)

Durante las conversaciones verás:

- **Tus mensajes** - Lo que escribiste
- **Respuestas de la IA** - Resultados y sugerencias de la IA
- **Uso de herramientas** - Indicadores plegados cuando la IA usa herramientas
  de Producer Pal
- **Razonamiento de la IA** - Secciones desplegables que muestran el proceso de
  razonamiento de la IA (solo aparecen con algunos modelos de IA)

### Pensamientos desplegables {#expandable-thoughts}

Algunos modelos de IA generan "pensamientos". Cuando lo hacen, verás una sección
marcada con 💭 con la primera línea del pensamiento. Haz clic en ella para ver
el proceso de razonamiento de la IA:

![Pensamientos desplegables](/img/producer-pal-chat-expandable-thoughts.png)

### Editar, reintentar y ramas {#editing-retrying-branches}

Puedes revisar una conversación sin perder dónde estaba:

- **Edita** un mensaje que enviaste: pasa el ratón por encima y haz clic en el
  icono del lápiz, cambia el texto y envíalo. Haz clic en la ✕ de una imagen
  adjunta para enviarlo sin ella, por ejemplo, cuando un modelo que no puede
  leer imágenes sigue fallando.
- **Reintenta** una respuesta de la IA: haz clic en el icono ↻ para generar una
  respuesta distinta.

Cualquiera de las dos acciones **ramifica** la conversación: Producer Pal
conserva la original y empieza una versión nueva desde ese punto, así que nunca
pierdes el camino del que venías. Cuando un turno tiene más de una versión,
aparecen **flechas ‹ n/m ›** debajo (por ejemplo, "2 / 2"): bajo el mensaje
editado en una edición, o bajo la respuesta en un reintento. Haz clic en ellas
para moverte entre versiones; la conversación cambia a esa rama y se desplaza
hasta el punto donde se separó.

Todas las ramas de una conversación comparten una **sola entrada** en el
[panel de historial](#conversation-history) (que muestra la versión usada más
recientemente), así que ramificar a menudo no llenará tu historial.

## Entrada de mensajes {#message-input}

### Nivel de razonamiento {#thinking-toggle}

El botón 🧠 junto al área de texto define cuánto piensa la IA antes de
responder. Haz clic en él para elegir un nivel:

- **Default** - Deja que decida la IA
- **Off** - El mínimo razonamiento que permite el modelo
- **Minimal**, **Low**, **Medium**, **High**, **Extra high**, **Max** - Más
  razonamiento, que es más lento y usa más tokens

El menú muestra solo los niveles que admite el modelo actual. Las barras después
del cerebro indican el nivel; ninguna significa Default, y un cerebro gris
significa Off. Si un nivel guardado no es uno que admita el modelo, se usa el
más cercano que sí admita. El botón está oculto en los modelos sin ajuste de
razonamiento. El proveedor Custom (OpenAI-compatible) solo ofrece Default, Low,
Medium y High; cualquier otro nivel guardado cuenta como Default.

El nivel de razonamiento predeterminado para conversaciones nuevas se define en
la [configuración de la conexión](#connection). El menú del área de entrada de
mensajes lo anula en mensajes concretos.

### Área de texto y envío {#text-area-send}

- **Área de texto** - Escribe tu mensaje (Shift+Enter para una línea nueva)
- **Send / Stop** - Envía tu mensaje, o detiene una respuesta en curso
- **📎 Adjuntar imágenes** - Adjunta imágenes PNG, JPEG, GIF o WebP (hasta 10
  por mensaje, 5 MB cada una). Las imágenes grandes se reducen a 1568 px en el
  lado más largo antes de enviarlas. También puedes pegar una imagen o soltarla
  en el área de texto. Las miniaturas aparecen encima de la entrada, cada una
  con una ✕ para quitarla, y puedes enviar una imagen sin nada de texto.

El área de texto es un editor de markdown, así que **Tab** y **Shift+Tab**
aumentan y reducen la sangría en vez de mover el foco. Para salir de ella con el
teclado, pulsa **Escape** y luego **Tab**. Escape le devuelve Tab a la página
durante un par de segundos. **Ctrl+M** lo hace permanente: púlsalo una vez y Tab
siempre mueve el foco; vuelve a pulsarlo para recuperar la sangría. Las mismas
teclas funcionan en los editores de contexto, memoria y skills.

### Cola de mensajes {#message-queue}

No tienes que esperar a que la IA termine. Sigue escribiendo y pulsando **Send**
mientras trabaja y tus mensajes se ponen en cola, como burbujas atenuadas al
final de la conversación. Cada uno tiene una **✕** para quitarlo antes de que se
envíe.

Cuando termina la respuesta actual, los mensajes en cola se envían juntos como
tu siguiente turno, en el orden en que los añadiste. Poner un mensaje en cola
también puede interrumpir una respuesta larga y con muchas herramientas, para
que la IA llegue antes a lo que dijiste después.

Pulsar **Stop** vacía la cola junto con la respuesta en curso. Si una respuesta
falla, tus mensajes en cola se conservan (no se pierden) y salen con tu
siguiente envío.

## Subagentes {#subagents}

La IA puede pasar una subtarea independiente a un asistente anidado que trabaja
en el mismo Live Set. Actívalo con la casilla experimental **Subagent**, en
**Advanced** de la [pestaña Tools](#tools), y elige con qué funcionan los
trabajadores con **Subagent preset** en la [pestaña Presets](#presets).

Cada subagente lleva un número y aparece como su propia tarjeta en la
transcripción. Despliégala para ver el resultado que comunicó, y despliega la
tarjeta que hay dentro para ver su registro de trabajo completo. Cuando la IA
delega varias subtareas independientes a la vez, los subagentes se ejecutan en
paralelo.

![Subagentes en paralelo](/img/producer-pal-chat-subagents.png)

A un subagente se le puede dar más trabajo después en lugar de sustituirlo por
uno nuevo. La IA lo hace por su cuenta cuando tiene sentido. La tarjeta de esa
ejecución se marca como **resumed** y lleva el mismo número de subagente, porque
es el mismo subagente, que continúa con todo lo que ya hizo y sabe. Pedir un
cambio en el trabajo de un subagente ("la línea de bajo del subagente 2 está muy
cargada, simplifícala") suele bastar para que la IA continúe con ese subagente
en vez de empezar de cero.

::: tip Reanudar es la opción barata

Un subagente nuevo tiene que recibir instrucciones desde cero y vuelve a leer el
Live Set antes de poder empezar. Reanudar se salta todo eso, así que el trabajo
posterior sobre el mismo material cuesta mucho menos.

:::

Pulsar **Stop** mientras un subagente trabaja conserva su trabajo. La tarjeta
dice **stopped** y conserva el registro de trabajo hasta donde llegó, y la IA
puede reanudar ese subagente para terminar el trabajo. Puede que tengas que
decir cuál, porque una ejecución detenida antes de comunicar su resultado no le
da a la IA su número.

Si un proveedor limita la frecuencia de un subagente, su tarjeta muestra una
cuenta atrás **rate limited** y el subagente vuelve a intentarlo por su cuenta
en vez de fallar. Los subagentes que se ejecutan en paralelo comparten esa
espera: cuando uno llega a un límite, los demás muestran **waiting** y se pausan
con él, en vez de acumular más peticiones al proveedor.

## Modo de voz {#voice-mode}

Producer Pal incluye un modo de voz experimental de manos libres para hablar con
la IA en voz alta. Está disponible en dos proveedores, y cada uno requiere la
clave de API de ese proveedor:

- **OpenAI**: el modelo **GPT Realtime 2.1 (Voice)**, o el más rápido y barato
  **GPT Realtime 2.1 Mini (Voice)**
- **Google**: el modelo **Gemini 4 Live (Voice)**

Para entrar en el modo de voz, abre la [configuración](#settings), elige el
**Provider** y selecciona el modelo de voz de ese proveedor. El editor del chat
se sustituye por los controles de voz que se describen abajo. Consulta la
[configuración de voz](#voice) para ver las opciones de voz, volumen, detección
de turno y (solo OpenAI) velocidad.

> La voz funciona en Chrome y otros navegadores Chromium como Edge (Edge no se
> ha probado, pero probablemente funcione). Firefox no puede manejar el
> transporte de voz de OpenAI, pero el modelo de voz de Google (Gemini) sí
> funciona en Firefox.

<img src="/img/producer-pal-chat-voice-mode.png" alt="Modo de voz" width="500"/>

### Hablar con la IA {#talking-with-the-ai}

La barra de controles de la parte inferior de la pantalla de voz funciona como
el editor del chat, pero para la voz:

- **Talk / Stop** - El primer clic se conecta a Ableton y abre tu micrófono;
  **Stop** termina la sesión. Los cambios en la [configuración de voz](#voice)
  se aplican en el siguiente Stop → Talk.
- **Indicador de estado** - Un punto de color y una etiqueta muestran el estado
  actual:
  - **Listening, go ahead** (verde) - La sesión está activa y tu micro está
    abierto; empieza a hablar.
  - **Thinking, wait** (amarillo) - El modelo está preparando una respuesta.
  - **Assistant speaking, wait** (ámbar) - El asistente está hablando.
  - Además, **Connecting…**, **Muted**, **Idle** y **Error** para los demás
    estados.
- **Mute / Unmute** - Aparece mientras estás conectado y escuchando. Silencia tu
  micrófono sin terminar la sesión.
- **Interrupt** - Aparece mientras el asistente piensa o habla. Corta la
  respuesta actual para que puedas tomar la palabra (se conserva la
  transcripción hasta ese punto). Para interrumpir simplemente hablando, activa
  el [barge-in](#voice-settings).
- **Etiqueta de voz** - Muestra la voz activa. Se vuelve ámbar cuando cambias la
  voz en la configuración a mitad de sesión, para recordarte que el cambio se
  aplica en el siguiente Stop → Talk.
- **Nivel de razonamiento** - El mismo menú de razonamiento por sesión que en el
  chat. Solo OpenAI: el modelo de voz de Gemini no tiene ajuste de razonamiento,
  así que el menú está oculto.

### Transcripción {#transcript}

Encima de los controles aparece una transcripción en curso, con el estilo de una
conversación de chat. Es de solo lectura: los turnos hablados anteriores no se
pueden editar ni reintentar, ya que el audio no se guarda. Las conversaciones de
voz se guardan en el [historial](#conversation-history) junto con las
conversaciones de chat, así que puedes volver a ellas más tarde.

### Límites de frecuencia {#rate-limits}

Si OpenAI limita la frecuencia de tu cuenta a mitad de sesión, un aviso de error
muestra una cuenta atrás y vuelve a intentarlo por su cuenta cuando termina.
Tras cinco reintentos seguidos se detiene, y puedes hacer clic en **Retry now**
para volver a intentarlo.

::: tip ¿Llegas a los límites de frecuencia?

Las sesiones de voz reenvían al modelo todo el contexto de la conversación,
incluidas las skills y las definiciones de herramientas de Producer Pal, en cada
turno, así que una sesión con mucho contexto puede llegar antes a los límites.
Si te encuentras con ellos, prueba a activar el
[**Small model mode**](#connection): carga un conjunto de skills compacto y
recorta las descripciones de las herramientas, lo que reduce mucho lo que se
envía en cada turno. La contrapartida es que es un ajuste global (también se
aplica al chat de texto) y quita algo de detalle a las herramientas, así que
déjalo desactivado a menos que lo necesites.

:::

## Configuración {#settings}

La configuración se abre como una ventana superpuesta. Haz clic en **Close** (o
**Cancel**), pulsa Escape o haz clic fuera para cerrarla (si hay cambios sin
guardar, el diálogo se sacudirá para recordarte que guardes o canceles). Puedes
cerrar la configuración antes de configurar el chat, por ejemplo después de usar
solo la pestaña **Installation**. El chat queda configurado en cuanto guardas
con una clave de API (o un proveedor local, o un endpoint personalizado con una
URL).

La configuración se guarda en tu navegador para que no tengas que repetirla cada
vez. Las claves de API se guardan cifradas, así que nunca quedan en el
almacenamiento local como texto plano, pero eso no sustituye a la protección del
sistema operativo, ya que cualquier cosa que ejecute código en tu navegador
puede descifrarlas. Si eso te preocupa, usa un navegador privado o borra tu
configuración después de usarla.

Cuando una conversación activa se empezó con un modelo o un proveedor distinto
de los predeterminados actuales, aparece un aviso que indica que los cambios
solo se aplican a conversaciones nuevas.

Para más información sobre cómo configurar proveedores de IA concretos, consulta
la
[guía de instalación de la IA con la interfaz de chat](/installation/chat-ui).

### Connection {#connection}

En la pestaña Connection eliges y configuras tu proveedor de IA y tu modelo:

<img src="/img/producer-pal-chat-settings-connection.png" alt="Configuración de la conexión" width="500"/>

- **Provider** - Elige entre Google, Mistral, OpenAI, Anthropic, Unsloth
  (local), Ollama (local), Bionic / LM Studio (local), OpenRouter, Vercel AI
  Gateway o Custom (OpenAI-compatible)
- **API Key** - Tu clave de API (para proveedores en la nube)
- **Test Connection** - Comprueba que la configuración del proveedor funciona
  antes de guardar
- **Model** - Selecciona un modelo o escribe el nombre de un modelo
  personalizado
- **Thinking** - Nivel de razonamiento predeterminado para conversaciones
  nuevas. Muestra los niveles que admite el modelo seleccionado. También se
  puede cambiar por mensaje con el menú de razonamiento del área de entrada de
  mensajes
- **Small model mode** - Reduce las descripciones de las herramientas para
  ahorrar contexto con modelos locales. Recomendado con Unsloth, Ollama o
  Bionic. En un móvil u otro ordenador, solo se aplica a ese navegador
  ([acceso remoto](/installation/remote-access))

#### Configuración de IA local (Unsloth, Ollama, Bionic) {#local-ai-settings-ollama-bionic}

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Configuración de Ollama" width="500"/>

Usa **Test Connection** para confirmar que tu servidor de modelos local está en
marcha y accesible en la URL configurada.

Los modelos locales tienen una URL configurable. Solo Unsloth necesita una clave
de API: crea una en Unsloth en **Settings** &rarr; **API & Deploy**.

- **URL** - Dirección del servidor (predeterminada: `http://localhost:8888` para
  Unsloth, `http://localhost:11434` para Ollama, `http://localhost:1234` para
  Bionic)
- **Model** - Elige entre los modelos que ha descargado el servidor (los
  cargados están marcados), o elige **Other...** para escribir un nombre. Si no
  se puede acceder al servidor, Ollama muestra una lista de modelos sugeridos
  (con **Other...**) y Bionic muestra un cuadro para escribir el nombre. Bionic
  muestra cada modelo una vez, con su cuantización, como Q4_K_M, y cuántas
  variantes has descargado. Solo se carga la variante seleccionada en Bionic;
  cambia de variante allí. La lista de Unsloth necesita antes la clave de API
- **Context size (tokens)** (Ollama y Bionic) - Cuánta conversación retiene el
  modelo. Escribe un tamaño y haz clic en **Apply**; déjalo vacío para usar el
  tamaño del propio servidor. Debajo del cuadro se muestran el máximo del modelo
  y el tamaño con el que está cargado. Un tamaño por encima del máximo se
  rechaza. Aplicarlo funciona así:
  - **Bionic / LM Studio**: carga el modelo con ese tamaño, después de
    preguntarte. Si el modelo está cargado con otro tamaño, se recarga, y afecta
    a cualquier otra cosa que lo esté usando. Si aparece como no cargado, revisa
    la app antes de aceptar: la lista puede estar equivocada, y volver a cargar
    el modelo puede iniciar una segunda copia que usa más memoria. El progreso
    se muestra mientras carga, y si falla (por falta de memoria, por ejemplo) se
    muestra el error de LM Studio.
  - **Ollama**: hace una copia del modelo con ese tamaño (con un nombre como
    `qwen3-ctx32768:30b`, que comparte los archivos del modelo; no se descarga
    nada). Cuando haces clic en **Save**, las conversaciones nuevas chatean con
    la copia. Ollama ignora un tamaño enviado con el chat, así que una copia es
    la única forma.

  El tamaño se guarda por modelo con el resto de tu configuración (**Save**).
  Una conversación abierta conserva la copia de Ollama con la que empezó; un
  tamaño nuevo se aplica a conversaciones nuevas. El tamaño de LM Studio está en
  el servidor, así que una recarga también afecta a las conversaciones abiertas.

El valor predeterminado casi siempre es el correcto. Cámbialo si:

- Has cambiado el puerto en tu app de IA local
- Ejecutas la app de IA local en otro ordenador de tu red local (o en cualquier
  lugar de Internet). Así otro ordenador puede encargarse del procesamiento del
  modelo de lenguaje, que consume muchos recursos, mientras tu ordenador
  principal se centra en ejecutar Ableton Live. Sustituye `localhost` por la
  dirección de red del otro ordenador (p. ej., `http://192.168.1.100:11434`).
  Esto no funciona con Unsloth, que rechaza las llamadas desde la interfaz de
  chat a menos que Unsloth se ejecute en el mismo ordenador que Live.

Deja el valor predeterminado para chatear desde un móvil u otro ordenador con la
IA local en el ordenador de Live: Producer Pal reenvía el chat (consulta
[Acceso remoto](/installation/remote-access#chat-from-a-phone-or-another-computer)).
Solo reenvía lo que necesita el chat: chatear, listar modelos y definir un
tamaño de contexto (en Ollama, solo una copia de un modelo que ya hayas
descargado). Descargar y eliminar modelos nunca se reenvía. Mientras Remote
Control o un túnel web estén activados, cualquiera que pueda acceder a Producer
Pal también puede cargar modelos de Bionic / LM Studio y quitarlos de la memoria
(nunca descargarlos ni eliminarlos).

#### Voice {#voice}

No hay una pestaña Voice aparte. Selecciona un modelo de voz en esta pestaña
**Connection** (**GPT Realtime 2.1 (Voice)** o **GPT Realtime 2.1 Mini (Voice)**
para OpenAI, **Gemini 4 Live (Voice)** para Google) y debajo aparecen un
desplegable **Voice**, un desplegable **Language** y una sección plegable
**Voice Settings**. Consulta [Modo de voz](#voice-mode) para ver qué hace.

<img src="/img/producer-pal-chat-settings-voice.png" alt="Configuración de voz" width="500"/>

- **Voice** - La voz con la que habla el asistente; las opciones dependen del
  proveedor. OpenAI ofrece Marin, Cedar, Alloy y más (Marin y Cedar se
  recomiendan para la mejor calidad de audio); Google ofrece Puck, Charon, Kore
  y más. La voz queda fijada en cuanto una sesión empieza a hablar, así que
  cambiarla se aplica en la siguiente sesión (Stop y luego Talk).
- **Language** - El idioma en el que se le pide al asistente que hable
  (predeterminado: inglés). Un cambio se aplica en la siguiente sesión.

##### Voice Settings {#voice-settings}

La sección desplegable **Voice Settings** agrupa las opciones de reproducción y
de detección de turno. Cada control deslizante tiene un enlace **Reset** para
restaurar su valor predeterminado. Los cambios se aplican en la siguiente sesión
(Stop y luego Talk), excepto **Volume**, que se aplica al instante.

Ambos proveedores ofrecen volumen, detección de turno y barge-in. Los controles
de detección de turno son distintos porque cada proveedor expone sus propios
parámetros de detección de actividad de voz (VAD). **Speed** es solo de OpenAI
(la API de Gemini Live no tiene ajuste de velocidad de reproducción).

- **Volume** - Volumen de salida de la voz del asistente (0-125%, predeterminado
  100%). Sube por encima del 100% para que puedas poner al asistente por encima
  de una reproducción fuerte. Se puede ajustar en directo durante una sesión,
  así que puedes equilibrar el asistente con la música que sale de Ableton sin
  tocar el mezclador de Live.
- **Speed** _(solo OpenAI)_ - Velocidad de reproducción de la voz del asistente
  (0.5×-1.5×, predeterminado 1.0×).
- **Turn detection** - Cómo decide el modelo que has terminado de hablar,
  mediante la detección de actividad de voz, o "VAD". Los controles dependen del
  proveedor:
  - **OpenAI** elige un modo de VAD:
    - **Server VAD (volume-based)** - Detecta el final de tu turno por el
      volumen del audio. Añade **Threshold** (volumen de activación, 0-1; un
      valor más alto ignora la entrada más baja) y **Pause** (cuánto esperar
      después de que dejes de hablar).
    - **Semantic VAD (model-based)** - El modelo decide cuándo has terminado una
      idea. Añade **Eagerness** (Auto, Low, Medium o High).
  - **Google (Gemini)** expone la sensibilidad y los tiempos directamente:
    - **Start-of-speech / End-of-speech sensitivity** - High (detecta con más
      facilidad) o Low.
    - **Silence** - Cuánto tiempo (ms) esperar después de que dejes de hablar
      antes de terminar tu turno.
    - **Prefix padding** - Cuánto audio (ms) conservar antes del inicio de voz
      detectado.
- **Enable barge-in** - Si está activado, hablar interrumpe al asistente
  mientras todavía habla. **Desactivado por defecto en OpenAI, activado por
  defecto en Gemini.** Usa auriculares; sin ellos, la propia voz del asistente
  puede provocar interrupciones. Si está desactivado, tu micro está silenciado
  hasta que el asistente termina realmente de hablar, no solo de generar. Entre
  una cosa y otra hay segundos, y ese final es justo cuando la gente habla por
  encima.

### Presets {#presets}

Un preset es un paquete con nombre, de un solo clic, de una configuración de
chat completa: **proveedor**, **modelo**, nivel de **razonamiento**, **small
model mode**, el **conjunto de herramientas activado** y la **notación**. Como
un preset abarca las pestañas Connection y Tools, tiene aquí su propio sitio.

<img src="/img/producer-pal-chat-settings-presets.png" alt="Presets" width="500"/>

Los botones de presets guardan en el momento en que haces clic. A diferencia de
todo lo demás en este diálogo, no esperan al **Save** del pie.

- Desplegable **Preset** - Selecciona un preset guardado para cargar todo su
  paquete en el formulario. No surte efecto hasta que guardas la configuración
  con **Save**, así que puedes revisarlo o retocarlo antes.
- **New…** - Guarda la configuración actual como un preset nuevo con nombre.
  Escribe el nombre y haz clic en **Create preset**. Puedes añadir una
  **Description** opcional para anotar para qué sirve (p. ej., "trabajador
  barato para ediciones masivas"). Mientras este formulario está abierto, el
  diálogo no se cierra sin más: el **Save** del pie está desactivado, y hacer
  clic fuera o pulsar <kbd>Esc</kbd> sacude el diálogo en vez de cerrarlo. Haz
  clic en **Cancel** para descartar el borrador.
- **Update** / **Delete** - Sobrescribe o elimina el preset seleccionado.
  Aparece una nota cuando el formulario se ha alejado del preset seleccionado.
  Editar la **Description** de un preset seleccionado guarda mientras escribes,
  sin necesidad de **Update**, así que corregir el texto no vuelve a capturar tu
  configuración.
- **Subagent preset** - Elige con qué funciona un subagente creado cuando la
  herramienta experimental **Subagent** está activada (en la pestaña Tools).
  Déjalo en **Inherit current settings** y cada subagente copia tu configuración
  de chat actual. Elige un preset en su lugar y cada subagente funciona con el
  **modelo**, el **razonamiento**, el **small model mode**, el **conjunto de
  herramientas** y la **notación** de ese preset, para que puedas combinar un
  planificador potente con trabajadores uniformes y más baratos, o mandar a un
  subagente que hable Stark a hacer el trabajo de batería mientras tu propio
  chat sigue en bar|beat. (Un preset que nunca guardó un conjunto de
  herramientas o una notación conserva los de la conversación actual.) Los
  subagentes nunca pueden crear sus propios subagentes, active lo que active el
  conjunto de herramientas de un preset.

Configura el modelo y la inferencia en la pestaña **Connection** y el conjunto
de herramientas y la notación en la pestaña **Tools**, y luego ven aquí para
guardarlos juntos. Las claves de API (guardadas por proveedor) y las
preferencias de apariencia nunca forman parte de un preset. Un preset solo
_nombra_ qué proveedor usar y obtiene su clave de tu configuración guardada.

::: warning Cargar un preset puede cambiar la notación del dispositivo

A diferencia del resto de un preset, la notación también vive en el dispositivo.
Cargar un preset que la incluye y guardar con Save cambia también la notación
predeterminada para los clientes MCP y el panel Setup del dispositivo, igual que
si la cambias directamente en la pestaña Tools (excepto en un móvil u otro
ordenador, donde solo se aplica a ese navegador). Las conversaciones ya abiertas
no se ven afectadas, ya que cada una conserva la notación con la que empezó, y
un preset usado como **Subagent preset** aplica su notación solo a su propio
trabajador, nunca al dispositivo.

:::

### Tools {#tools}

La pestaña Tools controla qué herramientas puede llamar la IA de la interfaz de
chat. Con un modelo en la nube puedes dejarlo todo activado. Con un modelo local
(Unsloth, Ollama o Bionic), activa solo las herramientas que necesites, porque
el ahorro de contexto importa.

Desactivar una herramienta también quita la parte de las
[Producer Pal Skills](/guide/customizing-skills) que la enseña. Desactiva la
búsqueda en la librería y a la IA ya no se le explica cómo buscar en una
librería a la que no puede acceder. Por eso el ahorro es mayor que el propio
esquema de la herramienta, y no tienes que recortar las skills a mano para que
coincidan con tu conjunto de herramientas.

El contador de la barra superior cuenta sobre las 24 herramientas, así que de
entrada marca **22/24**: las dos experimentales (**Live API** y **Subagent**,
ambas en **Advanced**) están desactivadas hasta que las actives. El denominador
no cambia cuando se activan o desactivan, así que la fracción siempre indica qué
parte del conjunto completo estás usando.

Igual que la notación de abajo, cada conversación queda fijada al conjunto de
herramientas con el que funcionó, así que un cambio aquí surte efecto en una
**conversación nueva**. Desactivar una herramienta no la retira de un chat que
ya la ha estado llamando, y reabrir una conversación antigua recupera las
herramientas con las que funcionó en vez de la selección actual. Una
transcripción llena de llamadas correctas a una herramienta es en sí misma una
instrucción para seguir llamándola.

Cuando tu selección actual ya no coincide con la de la conversación abierta, el
contador de herramientas de la barra superior se vuelve ámbar (pasa el ratón por
encima para ver el número fijado de la conversación y cuál es ahora el
predeterminado), y el diálogo de configuración indica qué ajustes propios de la
conversación están en juego. Las conversaciones guardadas antes de la 2.1.0 no
tienen un conjunto de herramientas fijado y se reconectan con la selección
actual.

Consulta [la página de funciones](/features) para saber más sobre lo que hace
cada herramienta.

<img src="/img/producer-pal-chat-settings-tools.png" alt="Configuración de herramientas" width="500"/>

La casilla **Context**, en **Core**, controla la herramienta Context, que la IA
usa para _editar_ tu [contexto y memoria](/guide/context) y para cargar una
entrada de memoria que quiere leer entera. Desactívala para que la IA no los
cambie. Tu contexto de proyecto, tu contexto global y el índice de memoria se
adjuntan igualmente cuando la IA se conecta, así que para que no lea una capa,
vacía esa capa. **Edit Context**, debajo de la casilla, abre el editor de
contexto.

La casilla experimental **Subagent**, en **Advanced**, permite a la IA delegar
trabajo en asistentes anidados. Consulta [Subagentes](#subagents).

La casilla **Live API**, en **Advanced**, se comporta de forma distinta a las
demás. Las otras solo filtran qué herramientas ve la IA de la interfaz de chat,
pero esta refleja el interruptor **Direct Live API** de la pestaña Setup del
dispositivo, así que activarla aquí también activa la herramienta a nivel del
dispositivo (los clientes MCP y la [API REST](/guide/rest-api) también la
verán). Está desactivada por defecto; consulta
[Direct Live API](/features/tools#ppal-live-api) para saber por qué. Aun así
queda fijada a la conversación como el resto del conjunto de herramientas, así
que cambiar la opción del dispositivo no añade ni quita la herramienta a mitad
de chat. En un móvil u otro ordenador es de solo lectura: cámbiala en el
ordenador de Live.

**Send sample audio to MCP clients**, debajo de los grupos de herramientas,
permite que otras apps de IA pidan el archivo de origen de un clip de audio.
Está desactivada por defecto y se guarda en el ordenador de Live, y es el mismo
ajuste que **Sample Audio** en la pestaña Setup del dispositivo. En un móvil u
otro ordenador es de solo lectura: cámbiala en el ordenador de Live. No hace
nada para la propia IA de la interfaz de chat, que no puede escuchar audio. Por
ahora se conocen pocas apps y modelos que la entiendan: consulta
[Sample audio](/features/tools#sample-audio).

El desplegable **Notation**, al final del grupo **Clip**, elige cómo lee y
escribe la IA las notas de los clips:
**[bar|beat](/features/midi-notation#bar-beat)** (la predeterminada),
**[MIDI JSON](/features/midi-notation#midi-json)** o
**[Stark](/features/midi-notation#stark)** (una notación literal, que se
convierte en ambos sentidos sin pérdidas, con símbolos de acordes, adecuada para
modelos pequeños/locales). Consulta [Notación MIDI](/features/midi-notation)
para ver las ventajas e inconvenientes. Como el interruptor de Live API, refleja
el panel Setup del dispositivo, así que cambiarlo aquí también cambia la
predeterminada para los clientes MCP y la [API REST](/guide/rest-api). En un
móvil u otro ordenador, parte de la notación del dispositivo, pero un cambio
solo se aplica a ese navegador.

Cada conversación de chat fija la notación con la que empezó, así que el cambio
surte efecto en una **conversación nueva**. Un chat abierto sigue leyendo y
escribiendo en la notación que ha usado todo el tiempo, y reabrir una
conversación antigua continúa en la notación en la que se escribieron sus notas.
A la IA nunca se le enseña una notación para luego darle notas en otra.

### Installation {#installation}

La pestaña Installation pone los archivos de Producer Pal en tu Librería de
usuario de Live. Ambas tarjetas usan la misma ruta de la Librería de usuario,
que aparece arriba de la pestaña.

- **Max for Live device:** copia el dispositivo Producer Pal que cargaste en tu
  Librería de usuario, para que cualquier Live Set pueda encontrarlo. El
  dispositivo muestra un botón **Finish installation…** hasta que está ahí (y el
  Remote Script y los dispositivos complementarios están al día); el botón abre
  esta pestaña. Un dispositivo de desarrollo (sin congelar) no se puede copiar,
  pero sí puede instalar los dispositivos complementarios. Un Live Set recuerda
  el archivo desde el que se cargó un dispositivo, así que un dispositivo
  cargado desde Descargas sigue ligado a ese archivo. Cuando el Remote Script
  está en marcha y tu Librería de usuario tiene una copia de la misma versión o
  más reciente, **Swap** sustituye el dispositivo de tu Set por ella. La
  conexión con la IA se corta un momento mientras arranca el dispositivo nuevo.
  Guarda tu Live Set después para que siga usando la copia de la Librería de
  usuario. La tarjeta también indica si los dispositivos complementarios (los
  dos [dispositivos contenedores de plug-ins](/guide/plugins), el adaptador MPE
  y el [PPal Listener](/features/tools#ppal-read-track)) están en tu Librería de
  usuario, y los instala junto con el dispositivo.
- **Control Surface remote script:** instala el
  [Remote Script](/guide/remote-script) de Producer Pal, que añade
  automatización de clips, deshacer y rehacer, y la carga de plug-ins,
  dispositivos Max for Live y presets. Muestra si el script está instalado y si
  Live lo está ejecutando, y ofrece una actualización cuando tu versión de
  Producer Pal trae uno más reciente. La barra superior también lo señala, así
  que puedes verlo sin abrir la configuración.

La instalación y **Swap** solo funcionan cuando la interfaz de chat está abierta
en `localhost` o en la dirección IP de este ordenador (por ejemplo, desde otro
ordenador de tu red, con **Remote Control** activado). A través del nombre de
dominio de un túnel web, la pestaña muestra el estado pero se niega a instalar,
para que otro sitio web no pueda instalar archivos en tu ordenador.

<img src="/img/producer-pal-chat-settings-remote-script-running.png" alt="Pestaña Installation" width="500"/>

Consulta la [guía del Remote Script](/guide/remote-script) para instalarlo y
activarlo.

Dos casillas en **Options**, al final de la pestaña, controlan los avisos del
dispositivo:

- **Warn when installation is incomplete** - Activada por defecto. El
  dispositivo muestra **Finish installation…** mientras falte o esté
  desactualizada su copia de la Librería de usuario, el Remote Script o un
  dispositivo complementario. Cede el sitio al aviso **Update available**, que
  ocupa el mismo lugar. Desactívala y el dispositivo nunca lo muestra.
- **Automatically check for new versions** - Activada por defecto. Cada vez que
  se carga el dispositivo, Producer Pal pregunta una vez a GitHub si existe una
  versión más reciente, y muestra un enlace `(update)` junto al número de
  versión cuando la hay. Desactívala y nunca contacta con GitHub.

Ambas casillas se aplican al instante (sin Save) y afectan a todo el ordenador:
se guardan en `~/.producer-pal/settings.json` y también rigen los avisos propios
del dispositivo. La `×` junto al enlace `(update)` descarta el aviso de esa
versión en ambos sitios; una versión posterior lo vuelve a mostrar. El mismo
archivo contiene los [tiempos de espera de las herramientas](/guide/timeouts),
que se editan a mano.

En **Remote Control**, **Allow other computers to connect** es el mismo ajuste
que el interruptor **Remote Control** del dispositivo (consulta la
[guía del dispositivo](/guide/device#setup-tab)). Se aplica al instante y
muestra lo que informa el servidor, y recoge un cambio hecho en el dispositivo
cuando vuelves a la ventana. Está desactivado por defecto, y con él activado
cualquiera de tu red puede controlar Live, y no hay contraseña. Para activarlo,
abre la interfaz de chat en `localhost` en el ordenador de Live: se niega a
activarlo desde otros móviles y ordenadores de tu red, desde túneles web y desde
otros sitios web. Desactivarlo desde otro móvil u ordenador le corta el acceso.

### Preferences {#preferences}

La pestaña Preferences controla las preferencias visuales y la gestión de
conversaciones:

<img src="/img/producer-pal-chat-settings-preferences.png" alt="Configuración de preferencias" width="500"/>

- **Theme** - Light, Dark o System (sigue la preferencia de tu sistema
  operativo)
- **Show message timestamps** - Muestra la fecha y la hora junto a cada mensaje
- **Show help links** - Muestra u oculta los botones de ayuda de la
  documentación (?) en la barra superior y en la configuración
- **Show message token usage** - Muestra el número de tokens después de cada
  respuesta de la IA (consulta [Uso de tokens](#token-usage) más abajo)
- **Tool steps per turn** - Cuánto trabajo con herramientas puede hacer un turno
  antes de detenerse y devolver el control (5-100, predeterminado 25). Súbelo si
  las tareas largas de arreglos se detienen a medias; bájalo para atar más corto
  a un modelo que entra en bucle. Los subagentes tienen el mismo margen para su
  propio trabajo. Un cambio se aplica a conversaciones nuevas; la abierta
  conserva el margen con el que empezó.
- **Cleanup Conversations** - Elimina conversaciones en bloque:
  - **Delete unstarred** - Elimina todas las conversaciones sin marcar
  - **Delete all** - Elimina todas las conversaciones

Ambas acciones de eliminar piden confirmación y no se pueden deshacer.

## Uso de tokens {#token-usage}

Los [tokens](https://en.wikipedia.org/wiki/Large_language_model#Tokenization)
son las unidades que usan los modelos de IA para procesar texto, aproximadamente
¾ de palabra de media. Determinan los costes de la API y los límites de
contexto.

Cuando "Show message token usage" está activado en [Preferences](#preferences),
cada respuesta de la IA muestra un resumen de tokens:

```
tokens: INPUT (NEW new) (CACHED cached) → OUTPUT (REASONING reasoning) · SPEED tok/s · TIME to first token
```

- **Input** - Total de tokens de entrada de este paso. Los tokens de entrada se
  acumulan entre mensajes porque cada petición incluye el historial completo de
  la conversación
- **New** - Cuántos tokens de entrada son contenido nuevo respecto al paso
  anterior (se omite en el primer mensaje)
- **Cached** - Cuántos tokens de entrada se leyeron de la caché del proveedor
  (solo se muestra si no es cero)
- **Output** - Tokens generados por la IA
- **Reasoning** - Tokens dedicados a pensar/razonar, que forman parte del
  recuento de tokens de salida (solo se muestra si no es cero)
- **Speed** y **time to first token** - Tokens de salida por segundo, y cuánto
  tardó en llegar la primera salida. Cada uno se omite cuando no se puede medir
- **Context** (solo Unsloth, Ollama y Bionic) - Cuánto se ha llenado la ventana
  de contexto del modelo después de este paso (su entrada más su salida). Se
  vuelve ámbar al 70% y roja al 90%. Un servidor local puede descartar en
  silencio los mensajes más antiguos cuando la ventana se llena, lo que puede
  hacer que el modelo pierda el hilo. Cuando parece que ha pasado eso, o la
  ventana está casi llena, un aviso sugiere compactar la conversación (🗜). Para
  obtener un error en vez de mensajes descartados en Bionic / LM Studio,
  configura **Context Overflow** como **Stop at Limit** (consulta los
  [consejos sobre modelos locales](/installation/local-ai#tips))

En pantallas más anchas, la barra lateral del historial de conversaciones
también muestra el total de tokens de cada conversación con el formato
`tokens: INPUT (CACHED cached) → OUTPUT`, que representa el uso acumulado de
toda la conversación. La parte en caché se omite cuando es cero.
