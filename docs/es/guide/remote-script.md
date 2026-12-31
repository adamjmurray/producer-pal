---
title: Remote Script
description:
  Instala, activa, actualiza y elimina el Remote Script de Producer Pal, que
  añade automatización de clips, deshacer y carga de plug-ins a Ableton Live.
sourceHash: "28a4d0993a91154d"
---

# Remote Script {#remote-script}

El Remote Script es un pequeño script de superficie de control de Ableton que se
ejecuta dentro de Live y funciona junto al dispositivo Producer Pal. Instálalo
como parte de la configuración estándar. Añade:

- **Automatización de clips**: lee y escribe automatización en clips (volumen,
  panorama, envíos, parámetros de dispositivos) con
  [Update Clip](/features/tools#ppal-update-clip). En los clips de Arrangement
  se puede escribir, pero no leer. Escribirla requiere Live 12.4 o posterior.
  Consulta [Automatización de clips](/guide/automation).
- **Deshacer y rehacer**: cada petición es un solo paso de deshacer en Live, así
  que Cmd+Z / Ctrl+Z revierte solo esa petición
  ([algunas ocupan dos](/support/known-issues#undo-redo-behavior)). La IA
  también puede deshacer y rehacer con la herramienta
  [Manage](/features/tools#ppal-manage). El historial de Live incluye tus
  propias ediciones, así que deshacer puede revertir algo que hiciste tú.
- **Plug-ins y dispositivos Max for Live**: carga plug-ins VST/AU y dispositivos
  Max for Live por su nombre, como "añade Pro-Q 4 a la pista de bajo". La IA los
  encuentra con la herramienta [Library](/features/tools#ppal-library). Sin el
  script, [Create Device](/features/tools#ppal-create-device) solo añade
  dispositivos nativos de Live. El
  [control completo de plug-ins](/guide/plugins) también lo necesita. Cuando un
  plug-in está instalado en varios formatos, su nombre carga el VST3, luego el
  AU y luego el VST2. Para obtener otro, dale a la IA su ruta en el navegador de
  Live, como `Plug-Ins/AUv2/FabFilter/Pro-Q 4`.
- **Presets**: crea un dispositivo o rack a partir de un preset (`.adv` o
  `.adg`), incluidos kits de batería de tus Packs, o carga un preset en un
  dispositivo con [Update Device](/features/tools#ppal-update-device). Un preset
  de otro dispositivo, o un rack, reemplaza el dispositivo, y se pierde su
  automatización.
- **Audio a MIDI**: los comandos
  [Convert to New MIDI Track](https://www.ableton.com/en/manual/converting-audio-to-midi/)
  de Live. Cada uno crea una pista MIDI nueva con un instrumento y un clip con
  las notas que Live detecta: **drums** toma el ritmo de audio percusivo sin
  altura definida (bombo, caja y hi-hat van a un Drum Rack), **melody** las
  alturas de audio monofónico, como una voz o un instrumento solista, y
  **harmony** las alturas de audio polifónico, como acordes o una mezcla
  completa.
- **Más ajustes de dispositivos**: los rangos de pitch bend de Simpler, y qué
  macros de rack están asignadas.
- **Añadir Producer Pal a un Live Set nuevo** desde un agente de programación o
  la extensión de Claude Desktop. Esto también necesita el dispositivo en tu
  Librería de usuario (ver más abajo).

Funciona en macOS y Windows. Escucha en `http://127.0.0.1:3349`, o en el
siguiente puerto libre (3351 a 3358) cuando otra cosa, como un segundo Live, ya
lo está usando. Producer Pal lo encuentra en cualquier caso.

## Instalar desde la interfaz de chat {#install-from-the-chat-ui}

Haz clic en **Finish installation…** en la pestaña Main del dispositivo. O abre
la [interfaz de chat](/guide/chat-ui) con **Open Chat UI** y ve a **Settings →
Installation**.

<img src="/img/producer-pal-chat-settings-remote-script-pre-install.png" alt="La pestaña Installation antes de instalar: la carpeta de la Librería de usuario, el dispositivo aún no está en la Librería de usuario y el Remote Script no está instalado" width="500"/>

1. **Confirma la carpeta de tu Librería de usuario.** Producer Pal la lee de la
   base de datos del navegador de Live o de su configuración, o la encuentra en
   la ubicación predeterminada. Si es incorrecta o falta, pega tú la ruta: Live
   la muestra en **Configuración → Library → Location of User Library**.
   - macOS: `~/Music/Ableton/User Library`
   - Windows: `C:\Users\you\Documents\Ableton\User Library`
2. **Max for Live device:** haz clic en **Copy** (o **Update copy**) para copiar
   el dispositivo Producer Pal en
   `<User Library>/Presets/MIDI Effects/Max MIDI Effect/Producer_Pal.amxd`. Una
   sola copia ahí sirve para todos tus proyectos, y permite que un agente de
   programación o la extensión de Claude Desktop añadan Producer Pal a un
   proyecto nuevo.
3. **Control Surface remote script:** haz clic en **Install** (o **Update**). El
   script se escribe en `<User Library>/Remote Scripts/Producer_Pal` y reemplaza
   cualquier copia anterior.

### Cambiar el dispositivo en ejecución por la copia de la Librería de usuario {#swap-the-running-device-for-the-user-library-copy}

Tu Live Set recuerda desde qué archivo se cargó su dispositivo, así que un
dispositivo cargado desde Descargas sigue ligado a ese archivo. Cuando el Remote
Script esté en ejecución y la copia de la Librería de usuario sea de la misma
versión o más nueva, haz clic en **Swap** en la tarjeta del dispositivo Max for
Live. La conexión con la IA se corta un momento mientras arranca el nuevo
dispositivo. **Guarda tu Live Set después** para que siga usando la copia de la
Librería de usuario.

### El recordatorio {#the-reminder}

La pestaña Main del dispositivo muestra **Finish installation…** mientras falte
la copia de la Librería de usuario o sea más antigua, falte el Remote Script o
esté desactualizado, o falte un dispositivo complementario (como un
[dispositivo contenedor de plug-ins](/guide/plugins)) o esté desactualizado. Se
oculta mientras se muestra **Update available**. Para desactivarlo, desmarca
**Warn when installation is incomplete** en **Settings → Installation**.

## Instalar pidiéndoselo a la IA {#install-by-asking-the-ai}

Si usas `npx producer-pal` o la extensión de Claude Desktop, dile a la IA
"conéctate a Ableton". Usa la herramienta [Manage](/features/tools#ppal-manage)
para instalar el script (encuentra tu Librería de usuario o te la pide) y te
indica los pasos siguientes. Funciona antes de que el dispositivo esté en
ejecución, y no se ofrece en el
[modo de modelo pequeño](/features#small-model-mode). Consulta
[Claude Desktop](/installation/claude-desktop) para la configuración completa.

## Activarlo en Live {#enable-it-in-live}

Un script recién instalado **aún no está en ejecución**:

<img src="/img/producer-pal-chat-settings-remote-script-post-install.png" alt="La pestaña Installation después de instalar, mostrando Installed (not running) y los pasos Enable it in Live" width="500"/>

1. **Reinicia Live.** Solo busca Remote Scripts al arrancar.
2. Ve a **Configuración → Link, Tempo & MIDI** y asigna **Producer Pal** a una
   ranura de **Superficie de control** libre. Deja **Input** y **Output** en
   **None**. El script no usa MIDI, así que tus otras superficies de control
   siguen funcionando.

<img src="/img/producer-pal-remote-script-control-surface-setup.png" alt="La Configuración de Live, pestaña Link, Tempo & MIDI, con Superficie de control 1 en Producer Pal e Input y Output en None" width="500"/>

## Comprobar que funciona {#check-it-s-working}

Después de reiniciar Live, haz clic en **Check again** (o **Refresh**) en la
pestaña Installation. Muestra la versión instalada y si Live la está ejecutando.
"Running" significa que Live lo cargó y que responde en su puerto:

<img src="/img/producer-pal-chat-settings-remote-script-running.png" alt="La pestaña Installation con el dispositivo en la Librería de usuario y el Remote Script instalado y en ejecución en Live" width="500"/>

Si dice que está instalado pero no en ejecución, o te saltaste el reinicio o la
ranura de Superficie de control no está configurada.

## Actualizar {#updating}

Cuando el script instalado es más antiguo que el de tu versión de Producer Pal,
la pestaña ofrece **Update**. Haz clic y luego reinicia Live. Tu ajuste de
Superficie de control se conserva.

Si el script instalado es más nuevo que tu dispositivo Producer Pal, la pestaña
ofrece en su lugar **Downgrade to match**.

No hace falta abrir Settings para darte cuenta. La cabecera de la interfaz de
chat muestra **(script update)** cuando el script instalado no coincide con tu
versión de Producer Pal, y **(restart Live)** cuando Live sigue ejecutando una
versión distinta de la instalada. Haz clic en cualquiera de los dos para abrir
la pestaña Installation. El aviso desaparece cuando Live ejecuta el script
instalado.

## Desinstalar {#uninstalling}

Todavía no hay botón para desinstalar, así que elimínalo a mano:

1. En Live, vuelve a poner esa ranura de **Superficie de control** en **None**.
2. Borra la carpeta `Remote Scripts/Producer_Pal` de tu Librería de usuario.
3. Reinicia Live.

## Notas {#notes}

- **Solo local.** El script escucha en `127.0.0.1`, así que nada fuera de tu
  ordenador puede acceder a él. También rechaza peticiones de páginas web en tu
  navegador.
- **El primer listado de plug-ins es lento.** Live escanea tus carpetas de
  plug-ins la primera vez que se le pide.
