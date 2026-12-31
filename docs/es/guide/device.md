---
description:
  Qué hace cada control del dispositivo Max for Live de Producer Pal en Ableton
  Live, desde la pestaña Main hasta el contexto del proyecto, el servidor y la
  notación.
sourceHash: "0aa4a46aac8a2a35"
---

# Dispositivo Max for Live {#max-for-live-device}

El dispositivo Producer Pal es un efecto MIDI de Max for Live que conecta
Ableton Live con la IA dándole una interfaz a la Live API.

## Pestaña Main {#main-tab}

<img src="/img/device-main-tab.png" alt="Pestaña Main" width="500"/>

- **Version** - Número de la versión actual
- **Indicador de estado** - Muestra "Producer Pal Running" (verde), "Producer
  Pal Stopped" (negro) o "Producer Pal Error" (rojo) si algo falló al intentar
  arrancar.
- **Docs** - Enlace a este sitio de documentación
- **Open Chat UI** - Abre la interfaz de chat integrada en tu navegador
  predeterminado. Activa **Remote Control** (pestaña Setup) para acceder también
  desde otros ordenadores de tu red, por ejemplo
  [desde el móvil](/installation/remote-access#chat-from-a-phone-or-another-computer).
- **Finish installation…** - Aparece mientras falta o está desactualizada la
  copia del dispositivo en la Librería de usuario, el Remote Script o un
  dispositivo complementario. Abre la pestaña
  [Installation](/guide/chat-ui#installation) de la interfaz de chat. Se oculta
  mientras se muestra **Update available**.
- **Update available** - Hay una versión más reciente. La **×** lo descarta para
  esa versión (igual que la **×** junto a **(update)** en la interfaz de chat).

Si ves "Producer Pal Error", haz clic en el menú de tres puntos de la esquina
superior derecha del dispositivo, selecciona "Open Max Window", desplázate hacia
abajo si hace falta y busca un mensaje de error.

![Ejemplo de error al arrancar](/img/producer-pal-startup-error.png)

## Pestaña Context {#context-tab}

<img src="/img/device-context-tab.png" alt="Pestaña Context" width="500"/>

La pestaña Context guarda el **contexto del proyecto**: notas sobre este Live
Set (su género, estructura, organización de pistas y las reglas que quieres que
siga la IA) que se incluyen en cada conversación. Se guarda en el dispositivo
Producer Pal de este proyecto, así que viaja con el Live Set, y se copia a un
archivo en la carpeta de tu proyecto de Live, así que sobrevive si borras o
actualizas el dispositivo. La IA también puede leer y editar estas notas.

- **Área de texto de contexto** - Tus notas y preferencias específicas del
  proyecto
- **Open Editor** - Abre el editor de contexto en una vista más grande en tu
  navegador web

Ejemplos de notas:

- "Usa siempre rangos de velocity en la batería, salvo en el bombo"
- "Usa ritmos de tresillo de vez en cuando"
- "Usa armonías sólidas con un acorde por compás"

Para que la IA deje de leer el contexto del proyecto, vacía el área de texto.
Para que deje de escribir en él, desactiva la herramienta Context. En la
[interfaz de chat](/guide/chat-ui) integrada es la casilla **Context** en los
ajustes de Tools; otros clientes MCP tienen su propia forma de desactivar una
herramienta.

::: tip El contexto del proyecto es una de varias capas

El contexto del proyecto va con este Live Set. El **contexto global** (notas que
se aplican a todos tus proyectos) y la **memoria** (datos sobre ti que la IA
anota mientras trabajas) se guardan en tu ordenador. Los tres se editan en el
editor de contexto, el mismo que abre el botón **Open Editor**. Consulta
[Contexto y memoria](/guide/context).

:::

## Pestaña Setup {#setup-tab}

<img src="/img/device-setup-tab.png" alt="Pestaña Setup" width="500"/>

### Servidor {#server}

- **Indicador de estado** - En verde mientras el servidor está en marcha
- **Start/Stop** - Controla el servidor que conecta la IA con Live
- **Port** - Puerto de red para las conexiones (por defecto: 3350; cámbialo solo
  si otra aplicación usa este puerto). Si lo cambias, apunta también tus
  clientes al nuevo puerto: usa la nueva URL directamente donde la documentación
  muestre `http://localhost:3350` y, para el puente `npx producer-pal`, define
  la variable de entorno `MCP_SERVER_ORIGIN` (p. ej.
  `MCP_SERVER_ORIGIN=http://127.0.0.1:3400`), que por defecto es
  `http://127.0.0.1:3350`.
- **Sample Audio** - Desactivado por defecto. Permite que las aplicaciones de IA
  conectadas a Producer Pal pidan el archivo de origen de un clip de audio.
  Pocas aplicaciones y modelos pueden escucharlo todavía: consulta
  [Sample audio](/features/tools#sample-audio). Se guarda para este ordenador,
  no en el Live Set. La interfaz de chat tiene el mismo ajuste (Settings → Tools
  → Send sample audio to MCP clients).

### Global {#global}

Estos ajustes se guardan para este ordenador, no en el Live Set.

- **Installation Settings** - Abre la interfaz de chat en Settings →
  Installation, donde puedes instalar o actualizar el dispositivo y el Remote
  Script. Consulta [Installation](/guide/chat-ui#installation).
- **Remote Control** - Desactivado por defecto: solo este ordenador puede
  conectarse, y los [túneles web](/installation/remote-access#web-tunnels) que
  se ejecuten en él siguen funcionando. Actívalo para conectarte desde un móvil
  u otro ordenador de tu red. Entonces cualquiera en esa red puede controlar
  Live, y no hay contraseña, así que úsalo solo en una red de confianza. Se
  aplica al momento, y abrir un Set nunca lo activa. La interfaz de chat tiene
  el mismo ajuste (Settings → Installation → Remote Control); solo lo activa
  cuando la interfaz de chat está abierta en `localhost` en este ordenador.

### Comportamiento {#behavior}

Estos ajustes pertenecen al dispositivo, no a una conversación: se aplican por
igual a la [interfaz de chat](/guide/chat-ui) integrada, a los clientes MCP
externos y a la [API REST](/guide/rest-api).

- **Small Model Mode** - Reduce el tamaño del prompt para modelos locales o más
  pequeños, como Unsloth, Ollama y Bionic
- **Notation** - Cómo lee y escribe la IA las notas de los clips:
  [`barbeat`](/features/midi-notation#bar-beat) (por defecto),
  [`midi-json`](/features/midi-notation#midi-json) o
  [`stark`](/features/midi-notation#stark). Consulta
  [Notación MIDI](/features/midi-notation) para ver en qué destaca cada una

A la IA se le enseña la notación al principio de una conversación, así que el
cambio de notación se aplica del todo en una **conversación nueva**. Un chat ya
abierto en la interfaz de chat sigue leyendo y escribiendo la notación antigua.
Otras aplicaciones de IA que usan el ajuste del dispositivo cambian al momento,
aunque a la IA se le haya enseñado la notación antigua, así que empieza también
una conversación nueva en ellas.

### Depuración {#debug}

Diagnóstico. No hace falta para el uso diario.

- **Direct Live API** - Activa la herramienta opcional
  [Direct Live API](/features/tools#ppal-live-api), que da a la IA acceso
  directo al [Ableton Live Object Model](https://docs.cycling74.com/apiref/lom/)
  para scripting, depuración y cubrir lo que no cubren las herramientas
  especializadas de Producer Pal
- **JSON Output** - Muestra el JSON sin procesar en las respuestas de las
  herramientas
- **Verbose Logs** - Activa registros detallados en la consola de Max
