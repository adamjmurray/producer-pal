---
description:
  Controla Ableton Live con IA sin conexión desde el chat de Bionic / LM Studio.
  Elige un modelo local que admita herramientas, añade Producer Pal y ajústalo.
sourceHash: "85813669c7aa92e0"
---

# Bionic / LM Studio {#bionic-lm-studio}

Usa Producer Pal totalmente sin conexión con Bionic / LM Studio, una app
gratuita que descarga y ejecuta modelos de IA en tu propio ordenador y tiene su
propia ventana de chat. ¿Prefieres la ventana de chat de Producer Pal? Consulta
[Bionic / LM Studio en la interfaz de chat integrada](./local-ai#bionic-lm-studio).

<!--@include: ../_partials/local-app-warning.md-->

Esta guía es para Bionic. La app anterior, LM Studio, también funciona: sigue la
configuración MCP de LM Studio y usa los mismos ajustes.

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Bionic](https://lmstudio.ai/bionic)
- [Node.js 20+](https://nodejs.org/en/download)

Bionic es gratuito, y ejecutar modelos en tu ordenador también. No necesitas una
cuenta de LM Studio.

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Instala un modelo compatible {#_1-install-a-compatible-model}

Descarga un modelo en Bionic en Settings &rarr; Explore, como una versión
reciente de Qwen, Inkling, Gemma, Mistral o Nemotron. Si tu ordenador lo
soporta, usa las variantes más grandes de un modelo.

Tiene que admitir herramientas. Tus modelos descargados aparecen en Settings
&rarr; Library, donde un icono de martillo marca los que las admiten:

<img src="/img/bionic-tool-icon.png" alt="El icono de martillo marca un modelo que admite herramientas" width="400"/>

### 2. Añade Producer Pal a Bionic {#_2-add-producer-pal-to-bionic}

Ve a Settings &rarr; Connected Apps y haz clic en "+ Add custom MCP" en **Manual
MCP server setup**:

<img src="/img/bionic-connected-apps.png" alt="Ajustes de Connected Apps en Bionic" width="650"/>

Rellena:

- **Name:** `Producer Pal`
- **Connection:** **On this computer**
- **Command:** `npx`
- Activa **Show advanced options** y luego usa **+ Add argument** para añadir
  `-y` y `producer-pal@latest` como dos argumentos separados

<img src="/img/bionic-mcp-server-setup.png" alt="Añadir Producer Pal como servidor MCP personalizado en Bionic" width="650"/>

Así Bionic puede arrancar antes que Live, y te avisa cuando Live o el
dispositivo no están en marcha.

Haz clic en **Add MCP**. Producer Pal debería aparecer como conectado, con sus
herramientas listas:

<img src="/img/bionic-mcp-server-connected.png" alt="Producer Pal conectado en Bionic" width="650"/>

::: warning Reinicia Bionic después de cambiar los ajustes de MCP

Puede que añadir un servidor o editar sus argumentos no surta efecto hasta que
reinicies la app.

:::

### 3. Empieza a usar Producer Pal {#_3-start-using-producer-pal}

Bionic trabaja en un proyecto vinculado a una carpeta local, así que crea uno
con **New Project** antes de empezar una conversación. Se recomienda una carpeta
vacía para las sesiones de Producer Pal. Puedes poner en ella documentos de
referencia, como instrucciones de flujo de trabajo habituales o detalles de tu
estilo musical y tus técnicas de producción preferidas.

Con Live abierto, empieza una conversación y di "conéctate a Ableton".

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/bionic-success.png" alt="Bionic conectado correctamente a Producer Pal" width="700"/>

### 4. Ajústalo para tu modelo (recomendado) {#_4-tune-it-for-your-model-recommended}

**Haz esto solo después del paso 3,** cuando el dispositivo ya esté en tu Live
Set. El modo de modelo pequeño oculta la herramienta que configura Producer Pal.

Bionic no tiene selector de herramientas, así que los argumentos del servidor
MCP son el único lugar para limitar lo que ofrece Producer Pal, y los modelos
pequeños funcionan mucho mejor con una lista corta de herramientas. Los mismos
argumentos también activan los ajustes que hacen que a un modelo local le
resulte más fácil manejar Producer Pal:

<!--@include: ../_partials/small-model-flags.md-->

Edita el servidor en Settings &rarr; Connected Apps y añádelos como argumentos,
uno por campo (un flag y su valor son dos argumentos separados):

<img src="/img/bionic-mcp-server-settings.png" alt="Producer Pal configurado para un modelo local pequeño en Bionic" width="650"/>

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## Consejos para modelos locales {#local-model-tips}

<!--@include: ../_partials/local-model-tips.md-->

### Consejos avanzados {#advanced-tips}

- Prescinde de `npx` poniendo **Connection** en **Web address** con la URL
  `http://localhost:3350/mcp`. En ese caso, Live y el dispositivo deben estar en
  marcha antes de que Bionic se conecte (instala el dispositivo tú mismo), y no
  se volverá a conectar por sí solo.
- Vuelve a añadir herramientas a `--tools` cuando eches de menos funciones. Cada
  herramienta que añades ocupa espacio en cada conversación.
- Los mensajes siguientes suelen ser más rápidos que el primero: el modelo
  reutiliza trabajo de turnos anteriores.
- Ejecuta Ableton Live en otro ordenador de tu red local (activa **Remote
  Control** en la pestaña Setup del dispositivo).
- Con un modelo GGUF, prueba el ajuste experimental Flash Attention y pon la
  cuantización de las cachés K/V en Q8 o Q4.
- Para ir más allá,
  [personaliza las Skills de Producer Pal](/guide/customizing-skills) para tu
  modelo. Si encuentras una configuración que funcione bien, compártela en
  [GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions).

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
