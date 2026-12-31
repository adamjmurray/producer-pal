---
description:
  Arregla Producer Pal si la IA no usa sus herramientas, falla la conexión o
  cada llamada agota el tiempo. Incluye problemas con npx y el Remote Script.
sourceHash: "8edda2c224b87cb4"
---

# Solución de problemas {#troubleshooting}

## La IA no usa Producer Pal {#ai-won-t-use-producer-pal}

### Comprueba tu configuración {#verify-your-setup}

- El dispositivo Max for Live Producer Pal está funcionando en Ableton Live y
  muestra "Producer Pal Running"
- Las herramientas de Producer Pal están activadas en tu app de IA (la mayoría
  de las apps te dejan ver las herramientas/extensiones MCP disponibles)
- Si faltaba alguna de las dos cosas, empieza una conversación nueva. Si eso no
  funciona, reinicia tu app de IA por completo.

### Si la IA dice que no puede interactuar con Ableton Live {#if-ai-claims-it-can-t-interact-with-ableton-live}

1. Pregunta "¿qué herramientas tienes?"
2. Comprueba que incluye herramientas de Producer Pal como `ppal-connect`
3. Di "llama a tu herramienta ppal-connect"

Una vez llamada ppal-connect, Producer Pal debería funcionar. Si "conéctate a
Ableton" no la activa, prueba:

- "conéctate a Ableton con tus herramientas"
- "conéctate a Ableton con tu herramienta ppal-connect"

Si las herramientas se ven pero la IA no las llama, comprueba que usas un modelo
que admita llamadas a herramientas. Muchos modelos locales (incluidos algunos de
Bionic) no admiten herramientas.

## Problemas de conexión {#connection-issues}

- Asegúrate de que el dispositivo Producer Pal está cargado y funcionando en
  Ableton Live
- Comprueba que el firewall no bloquea el puerto 3350
- La protección web del antivirus (por ejemplo, Norton Safe Web) puede romper la
  conexión incluso en el mismo ordenador. Añade una excepción para `127.0.0.1`
  en el antivirus. Si tu app de IA se conecta con una URL `localhost`, cámbiala
  a `http://127.0.0.1:3350` para que se aplique la excepción. Claude Desktop y
  `npx producer-pal` usan `127.0.0.1` por defecto desde la v2.6.1.
- ¿Te conectas desde otro ordenador o un móvil, una VM, WSL2 o Docker? Activa
  **Remote Control** en la [pestaña Setup](/guide/device#setup-tab) del
  dispositivo. Está desactivado por defecto.
- Para conexiones remotas, comprueba que tu
  [túnel](/installation/remote-access#web-tunnels) está activo

## Todas las llamadas a herramientas agotan el tiempo {#every-tool-call-times-out}

La app de IA se conecta y muestra las herramientas, pero todas las llamadas
fallan con "Tool call timed out" (o, desde la v2.7.0, "Producer Pal's device
isn't answering its server"), incluso en un Live Set vacío.

Producer Pal necesita que el audio de Live esté activado. En Configuración →
Audio de Live, pon **Driver Type** en cualquier opción que no sea "No Audio" (en
macOS, "CoreAudio"). Vuelve a funcionar al instante, sin tener que recargar el
dispositivo.

Desde la v2.7.0 puedes comprobarlo desde un terminal:

```bash
curl -s http://127.0.0.1:3350/status
```

`"deviceAnswered": false` significa que el servidor está en marcha pero no llega
al dispositivo.

Si solo las operaciones grandes se quedan sin tiempo, consulta
[Tiempos de espera de las herramientas](/guide/timeouts).

## No se encuentra el servidor MCP {#mcp-server-not-found}

- Si usas npx: asegúrate de que Node.js 20+ está instalado y accesible desde tu
  terminal
- Prueba a ejecutar `npx -y producer-pal@latest` a mano para ver si funciona (no
  mostrará nada, pero no debería dar error ni cerrarse hasta que pulses ctrl+c)

## `npx` ejecuta una versión antigua {#npx-is-running-an-old-version}

Si te conectas con `npx producer-pal` (lo usan Codex, Claude Code y la mayoría
de las demás configuraciones de línea de comandos/MCP), tu agente de
programación puede fallar con un **error engañoso**, a menudo algo como "cannot
connect to MCP server", aunque Ableton Live y el dispositivo Producer Pal
funcionen bien. Cuando el dispositivo se ha actualizado pero el puente sigue
siendo una versión anterior, puede que los dos sean incompatibles, y el agente
informa de un fallo de conexión genérico que no apunta al problema real.

La causa suele ser **una copia antigua de `producer-pal` que ya está en tu
ordenador**. Antes de descargar nada, `npx` busca un comando `producer-pal` ya
instalado y lo ejecuta en su lugar, sin comprobar la versión. Encuentra uno si:

- alguna vez ejecutaste `npm install -g producer-pal`, o
- lanzas tu agente desde una carpeta de proyecto con su propio `producer-pal` en
  `node_modules`.

**Solución: fija `@latest` en tu configuración MCP.**

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest"]
}
```

Con una etiqueta de versión, `npx` ignora la copia ya instalada y consulta npm
cada vez. Después, reinicia tu app de IA.

Si tienes una instalación global desactualizada, también puedes eliminarla para
que nada vuelva a tapar a `npx`:

```bash
npm uninstall -g producer-pal
```

::: tip No lo arregles con `npm install -g producer-pal@latest`

Funciona hoy y se rompe en la siguiente versión. Vuelves a tener una copia
global antigua que tapa a `npx`, que es justo el problema de partida. Fija
`@latest` en la configuración.

:::

## La IA se pierde partes de las Skills {#the-ai-misses-parts-of-the-skills}

Al conectarse se cargan las Skills de Producer Pal, unos 70.000 caracteres.
Algunas apps recortan un resultado de herramienta así de largo, o lo guardan en
un archivo y solo le muestran una parte a la IA. Entonces la IA dice que el
resultado de la conexión se cortó, o ignora indicaciones que debería conocer,
como el flujo de trabajo de mezcla.

- **Unsloth:** sube **Settings** &rarr; **Chat** &rarr; **Tool output length** a
  128.000.
- **Codex y la app de ChatGPT:** Producer Pal les entrega las Skills en varios
  resultados más pequeños. Consulta
  [más abajo](#codex-misses-parts-of-the-skills) si sigue pasando.
- **Mistral Vibe CLI:** no tiene ningún ajuste para esto, así que Producer Pal
  le entrega las Skills en varios resultados más pequeños. Conectarse lleva unas
  cuantas llamadas.
- **Google Antigravity:** no tiene ningún ajuste para esto. Producer Pal le pide
  a la IA que lea el resultado completo. Si no lo hace, dile: "Lee todo el
  resultado de la conexión."

## Codex se pierde partes de las Skills {#codex-misses-parts-of-the-skills}

En Codex (la línea de comandos, el modo Codex de la app de ChatGPT o la
extensión del IDE), la IA dice que el resultado de la conexión se cortó, o
ignora indicaciones que debería conocer, como el flujo de trabajo de mezcla.

Codex recorta los resultados largos de herramientas a unos 10.000 tokens.
Producer Pal 2.7.0 y posteriores le entregan a Codex las Skills en varios
resultados más pequeños, así que conectarse lleva unas cuantas llamadas y no
necesita ajustes de Codex. Si aún te pasa:

- Actualiza el dispositivo Producer Pal en Live a la 2.7.0 o posterior.
- Si tu configuración de Codex ejecuta Producer Pal con `npx`, asegúrate de que
  pone `producer-pal@latest`, luego reinicia Codex y empieza un chat nuevo.

## No aparecen las herramientas {#tools-not-appearing}

- Desactiva y vuelve a activar el dispositivo Producer Pal en Live
- Reinicia tu interfaz de IA
- Busca mensajes de error en la consola de Max (haz clic en el menú de tres
  puntos de la esquina superior derecha del dispositivo y elige "Open Max
  Window")

## Algunas funciones requieren Live 12.4+ {#some-features-require-live-12-4}

Producer Pal funciona en Live 12.3, pero algunas funciones necesitan **Live 12.4
o posterior**. Dependen de capacidades de la versión de Max que incluye Live
12.4 y posteriores.

<!--@include: ../_partials/live-version.md-->

Síntomas en versiones antiguas de Live:

- La IA dice que no puede leer tu librería de Live, o que no puede hacer alguna
  de las cosas de la lista de arriba, y que necesitas Live 12.4 o posterior.
- En versiones antiguas de Producer Pal, puede que el dispositivo no arranque,
  con un error que menciona `node:sqlite` en la consola de Max.

Qué hacer:

- **Actualiza Ableton Live a la 12.4 o posterior** (recomendado).
- **Si usas un Max independiente** (por ejemplo, para desarrollar en Max) en
  lugar del Max incluido con Live, asegúrate de que está actualizado a la última
  versión. También puedes desactivar la opción "Use Max Application" en las
  preferencias de Live para que Live use su propio Max incluido.

Conectarse a Ableton y las demás herramientas siguen funcionando en la 12.3.

## Las funciones del Remote Script no funcionan {#remote-script-features-not-working}

Si la IA dice que la automatización, deshacer o cargar plug-ins necesita el
Remote Script, o te pide que lo actualices, abre **Settings → Installation** en
la interfaz de chat (o haz clic en **Finish installation…** en el dispositivo) y
comprueba el Remote Script:

- **No instalado:** haz clic en **Install**, reinicia Live y elige Producer Pal
  como Superficie de control.
- **Instalado pero no en marcha:** reinicia Live y comprueba que la ranura de
  Superficie de control tiene Producer Pal.
- **Se ofrece una actualización:** un script desactualizado se ignora hasta que
  lo actualizas. Haz clic en **Update** y reinicia Live.

Consulta [Remote Script](/guide/remote-script#check-it-s-working) para más
detalles.

## Después de actualizar {#after-upgrading}

Si Producer Pal deja de funcionar tras instalar una versión nueva:

- **Usuarios de Claude Desktop:** asegúrate de desinstalar la extensión antigua
  antes de instalar la nueva
- **Todos los usuarios:** comprueba que has reemplazado el dispositivo `.amxd`
  (y la extensión `.mcpb` si se aplica a tu instalación)
- **Usuarios del Remote Script:** actualízalo en **Settings → Installation** y
  reinicia Live (consulta [Remote Script](/guide/remote-script#updating))
- Prueba a eliminar el dispositivo Producer Pal y volver a añadirlo en Ableton
  Live
- Reinicia tu app de IA por completo
- Empieza una conversación nueva

## ¿Sigues necesitando ayuda? {#still-need-help}

Si estos pasos no han resuelto tu problema, revisa la
[lista de incidencias abiertas](https://github.com/adamjmurray/producer-pal/issues)
o
[abre una incidencia nueva](https://github.com/adamjmurray/producer-pal/issues/new/choose).
También puedes preguntar en
[GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions).
