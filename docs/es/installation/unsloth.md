---
description:
  Controla Ableton Live sin conexión desde el chat de Unsloth. Descarga un
  modelo local, añade Producer Pal como servidor MCP y ajústalo para modelos
  pequeños.
sourceHash: "d42da71991d9edb1"
---

# Unsloth {#unsloth}

Usa Producer Pal totalmente sin conexión con Unsloth, una app gratuita que
descarga y ejecuta modelos de IA en tu propio ordenador y tiene su propia
ventana de chat. ¿Prefieres la ventana de chat de Producer Pal? Consulta
[Unsloth en la interfaz de chat integrada](./local-ai#unsloth).

<!--@include: ../_partials/local-app-warning.md-->

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Unsloth Desktop](https://unsloth.ai/docs/desktop)
- [Node.js 20+](https://nodejs.org/en/download)

Unsloth es gratuito, y ejecutar modelos en tu ordenador también.

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Instala un modelo compatible {#_1-install-a-compatible-model}

Descarga en Unsloth, en **Model hub**, un modelo que admita herramientas. Si tu
ordenador puede con ellos, Qwen 3.8 Flash Next, Qwen 4 e Inkling 2 Mini son los
que mejor funcionan. Las versiones más pequeñas de Qwen, Gemma o Mistral también
funcionan. Elige el tamaño que Unsloth sugiere para tu ordenador.

### 2. Añade Producer Pal a Unsloth {#_2-add-producer-pal-to-unsloth}

En el cuadro de chat, haz clic en **+** &rarr; **More** &rarr; **MCP**. Aparece
un botón **MCP** en el cuadro de chat:

<img src="/img/unsloth-enable-mcp-servers.png" alt="Activar MCP en el cuadro de chat de Unsloth" width="450"/>

Haz clic en **MCP** &rarr; **Manage MCP servers** y luego en **Add server**:

<img src="/img/unsloth-manage-mcp-servers.png" alt="Manage MCP servers en Unsloth" width="550"/>

Rellena:

- **Display name:** `Producer Pal`
- **Executable:** `npx`
- **Arguments:** usa **Add argument** para añadir `-y` y `producer-pal@latest`
  como dos argumentos separados

<img src="/img/unsloth-add-mcp-server.png" alt="Añadir Producer Pal como servidor MCP en Unsloth" width="450"/>

Así Unsloth puede arrancar antes que Live, y te avisa cuando Live o el
dispositivo no están en marcha.

Haz clic en **Test connection** y luego en **Add server**. Producer Pal aparece
en la lista, activado:

<img src="/img/unsloth-mcp-server-list.png" alt="Producer Pal en la lista de servidores MCP de Unsloth" width="450"/>

Cierra la lista, vuelve a hacer clic en **MCP** y marca **Producer Pal**:

<img src="/img/unsloth-enable-producer-pal-mcp.png" alt="Producer Pal marcado en el menú MCP de Unsloth" width="550"/>

::: warning Importante: deja pasar las Skills

Unsloth solo muestra a la IA los primeros 16.000 caracteres del resultado de una
herramienta. Al conectar se cargan las Skills de Producer Pal, que son más
largas, así que la IA se pierde la mayor parte. Abre **Settings** &rarr;
**Chat** en Unsloth y pon **Tool output length** en **128.000**:

<img src="/img/unsloth-tool-output-length.png" alt="Tool output length en 128.000 en la configuración de chat de Unsloth" width="650"/>

:::

::: tip ¿Has activado Remote access o LAN access?

En ese caso Unsloth no inicia `npx`. Abre primero Live con el dispositivo y, en
su lugar, añade `http://localhost:3350/mcp` como URL del servidor.

:::

### 3. Empieza a usar Producer Pal {#_3-start-using-producer-pal}

Carga tu modelo en el selector de modelos del cuadro de chat.

<!--@include: ../_partials/unsloth-context.md-->

Con Live abierto, inicia una conversación y di "conéctate a Ableton".

Unsloth pregunta antes de cada llamada a una herramienta. Haz clic en **Always
allow** para que deje de preguntar por esa herramienta:

<img src="/img/unsloth-mcp-permissions.png" alt="Unsloth pidiendo permiso para una llamada a una herramienta de Producer Pal" width="550"/>

Para que no pregunte nunca, haz clic en el botón de aprobación del cuadro de
chat (un escudo, o **Ask for approval** en una ventana más ancha) y elige **Run
Automatically**. Esto se aplica a todas las herramientas, así que hazlo solo si
ninguna de tus otras herramientas puede causar daños sin preguntar antes.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/unsloth-connected.png" alt="Unsloth conectado a Producer Pal" width="650"/>

### 4. Ajústalo a tu modelo (recomendado) {#_4-tune-it-for-your-model-recommended}

**Haz esto solo después del paso 3,** cuando el dispositivo ya esté en tu Live
Set. El modo para modelos pequeños oculta la herramienta que configura Producer
Pal.

Los modelos pequeños funcionan mucho mejor con una lista corta de herramientas y
herramientas más sencillas, y estos ajustes dejan más espacio en una ventana de
contexto pequeña. Sáltate este paso si tu ordenador puede ejecutar un modelo
grande como Qwen 3.8 Flash Next, Qwen 4 o Inkling 2 Mini: esos funcionan mejor
sin él.

Edita Producer Pal en **MCP** &rarr; **Manage MCP servers** y añade estos
argumentos, uno por campo (una opción y su valor son dos argumentos separados):

<!--@include: ../_partials/small-model-flags.md-->

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## Consejos para modelos locales {#local-model-tips}

<!--@include: ../_partials/local-model-tips.md-->

## Solución de problemas {#troubleshooting}

- **El modelo responde pero nunca usa Producer Pal:** comprueba que **Producer
  Pal** está marcado en **MCP** en el cuadro de chat, que su interruptor está
  activado en **Manage MCP servers** y que el modelo admite herramientas.

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
