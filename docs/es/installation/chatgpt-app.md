---
description:
  Conecta la app de escritorio de ChatGPT (antes la app de Codex) a Ableton
  Live. Instala el plug-in de Producer Pal en modo Codex y empieza a conversar.
sourceHash: "c3caca2cdbef83bd"
---

# App de ChatGPT {#chatgpt-app}

La app de escritorio de ChatGPT de OpenAI es una forma sencilla de usar Producer
Pal con una cuenta de OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Usa el modo Codex, no ChatGPT

Producer Pal solo funciona en el modo **Codex** de la app. Los servidores MCP se
configuran en la parte de Codex, y las herramientas no están disponibles desde
ChatGPT (Chat o Work). Cambia de modo con el menú desplegable de la parte
superior de la barra lateral:

<img src="/img/chatgpt-app-codex-mode.png" alt="Cambiar al modo Codex" width="300"/>

:::

::: info Antes, la app de Codex

En julio de 2026, OpenAI fusionó la app de Codex con la app de escritorio de
ChatGPT, que ahora reúne ChatGPT (Chat y Work) y Codex en una sola app. Si
tenías instalada la app de Codex, se actualizó a esta app y conservó tus
proyectos y tu configuración.

La app de escritorio de ChatGPT anterior ahora se llama "ChatGPT Classic". La
configuración allí es parecida, pero ya no tiene soporte oficial: se recomienda
la app nueva.

:::

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download) (lo exige Codex; Producer Pal
  solo necesita la versión 20+)
- [App de escritorio de ChatGPT](https://chatgpt.com/download) (requiere una
  cuenta de OpenAI): usa el botón de descarga principal. La misma página ofrece
  también **ChatGPT Classic**, que es la app anterior, no esta.
- Se recomienda un plan de pago de ChatGPT

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Instala el plug-in de Producer Pal {#_1-install-the-producer-pal-plugin}

1. Descarga
   <a href="/downloads/producer-pal-codex.zip" download>producer-pal-codex.zip</a>
   y no lo descomprimas.
2. En el modo **Codex**, abre **Plugins** y elige **Upload plugin archive**.
3. Selecciona el ZIP y confirma la instalación.

El plug-in ejecuta `npx -y producer-pal@latest` y se vuelve a conectar cuando
Live se reinicia. Si ya habías añadido Producer Pal como servidor MCP
personalizado, elimina esa entrada antes de usar el plug-in. Una entrada
desactivada con el mismo nombre de servidor anula el servidor del plug-in.

::: details Configuración manual si no puedes subir el archivo

En la app de ChatGPT, ve a Settings &rarr; Plugins &rarr; MCPs y haz clic en "+
Add server":

<img src="/img/chatgpt-app-mcp-server-settings.png" alt="Página de configuración de servidores MCP de la app de ChatGPT" width="650"/><br>

<!--@include: ../_partials/mcp-option-npx.md-->

Pon **Type** en **STDIO** y rellena:

- **Name:** `Producer Pal`
- **Command to launch:** `npx`
- **Arguments:** `-y` y `producer-pal@latest` como entradas separadas (haz clic
  en "+ Add argument" para cada una)

<img src="/img/chatgpt-app-add-mcp-stdio.png" alt="Configuración MCP por STDIO para Producer Pal" width="650"/><br>

<!--@include: ../_partials/mcp-option-http.md-->

Pon **Type** en **Streamable HTTP** y rellena:

- **Name:** `Producer Pal`
- **URL:** `http://localhost:3350/mcp`

<img src="/img/chatgpt-app-add-mcp-http.png" alt="Configuración MCP por Streamable HTTP para Producer Pal" width="650"/>

Guarda el servidor y selecciona **Restart** para que ChatGPT lo cargue.

**Compartido con Codex CLI**

La app de escritorio, [Codex CLI](./codex-cli) y la extensión de Codex para IDE
comparten la misma configuración MCP (`~/.codex/config.toml`), así que si añades
Producer Pal en un sitio, queda disponible en los demás.

:::

### 2. Empieza una conversación {#_2-start-a-conversation}

Comprueba que el menú desplegable de la parte superior de la barra lateral dice
**Codex**.

Codex trabaja dentro de un proyecto, que se elige con **Choose project** encima
del cuadro de texto. Se recomienda una carpeta vacía para las sesiones de
Producer Pal (aparece como **Producer Pal** en la captura). Puedes poner en ella
documentos de referencia, como instrucciones para tus flujos de trabajo
habituales o detalles de tu estilo musical y tus técnicas de producción
preferidas.

Con Live abierto, empieza una conversación con "conéctate a Ableton":

<img src="/img/chatgpt-app-conversation-start.png" alt="Empezar una conversación en la app de ChatGPT" width="600"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

### 3. Verifica la conexión {#_3-verify-connection}

Deberías ver que se ha conectado correctamente a Ableton Live:

<img src="/img/chatgpt-app-connected.png" alt="App de ChatGPT conectada correctamente a Producer Pal" width="600"/>

También puedes escribir `/mcp` en el cuadro de texto para ver los servidores MCP
conectados.

<!--@include: ../_partials/check-it-works.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[Guía de solución de problemas](/support/troubleshooting).
