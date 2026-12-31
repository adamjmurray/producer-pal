---
description:
  Configura Unsloth, Ollama o Bionic / LM Studio para usar IA local en la
  interfaz de chat integrada de Producer Pal. Gratis, privada y sin conexión con
  Ableton Live.
outline: [2, 3]
sourceHash: "3f2aafff4056c41d"
---

# IA local {#local-ai}

Ejecuta la IA en tu propio ordenador y chatea en la ventana de chat integrada de
Producer Pal: gratis, privada y sin conexión, pero menos lista que la IA en
línea. Tres apps pueden ejecutarla: [Unsloth](#unsloth) (recomendada),
[Ollama](#ollama) o [Bionic / LM Studio](#bionic-lm-studio).
[Otros servidores locales](#other-local-servers) también funcionan.

<!--@include: ../_partials/local-ai-warning.md-->

## Qué necesitas {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Instala el dispositivo Max for Live {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Configura una app de IA local {#_2-set-up-a-local-ai-app}

Elige una.

### Unsloth (recomendado) {#unsloth}

¿Aún no has instalado el dispositivo? Haz primero el
[paso 1](#_1-install-the-max-for-live-device).

¿Prefieres la ventana de chat propia de Unsloth? Consulta
[Unsloth como app de escritorio](./unsloth).

1. Descarga e instala [Unsloth Desktop](https://unsloth.ai/docs/desktop)
   (gratis).
2. Descarga en **Model hub** un modelo que admita herramientas. Si tu ordenador
   puede con ellos, Qwen 3.8 Flash Next, Qwen 4 e Inkling 2 Mini son los que
   mejor funcionan. Las versiones más pequeñas de Qwen, Gemma o Mistral también
   funcionan. Elige el tamaño que Unsloth sugiere para tu ordenador.
3. Carga el modelo: elígelo en el selector de modelos del cuadro de chat de
   Unsloth. (O activa **Model auto-switch** en Settings &rarr; **API & Deploy**,
   para que el modelo que elijas en Producer Pal se cargue solo).

<!--@include: ../_partials/unsloth-context.md-->

4. Crea una clave de API, ya que Unsloth rechaza las peticiones sin ella. Haz
   clic en tu avatar abajo a la izquierda y luego en **Settings** &rarr; **API &
   Deploy**. Escribe un **Token name** como `Producer Pal` y haz clic en
   **Create token**:

   <img src="/img/unsloth-api-tokens.png" alt="Creación de un token de acceso en Unsloth" width="650"/>

   Elige **Inference only**: Producer Pal solo chatea y lista modelos. Copia la
   clave en ese momento. Unsloth solo la muestra una vez:

   <img src="/img/unsloth-api-token.png" alt="Un nuevo token de acceso Inference only en Unsloth, mostrado una sola vez" width="650"/>

5. Ajustes que usarás en el paso 4:
   - Provider: **Unsloth (local)**
   - Unsloth API Key: la clave que copiaste
   - URL: déjala como `http://localhost:8888`
   - Model: elige el modelo que cargaste (aparece marcado como "loaded")

<img src="/img/producer-pal-chat-settings-connection-unsloth.png" alt="Ajustes de Unsloth" width="500"/>

### Ollama {#ollama}

¿Aún no has instalado el dispositivo? Haz primero el
[paso 1](#_1-install-the-max-for-live-device).

1. Descarga e instala [Ollama](https://ollama.com/download).
2. Descarga un modelo que pueda controlar otras apps (Ollama lo llama "tools"),
   como `qwen3.8`, `inkling-2-mini`, `gemma4`, `muse-glimmer` o
   `mistral-small3.2`. Abre Terminal (Mac) o Símbolo del sistema (Windows),
   escribe esto y pulsa Intro:

   ```
   ollama pull qwen3.8
   ```

   Cambia el nombre para obtener otro modelo. Si tu ordenador puede con ella,
   una versión más grande de un modelo es más lista. Explora más
   [modelos que admiten herramientas](https://ollama.com/search?c=tools).

3. Abre los ajustes de la app de Ollama y pon **Context length** en **16k o
   más**. Las instrucciones de Producer Pal no caben en el valor por defecto, y
   la IA no puede usar Producer Pal sin ellas. (¿Usas Ollama sin la app? En su
   lugar, define `OLLAMA_CONTEXT_LENGTH=16384`).
4. Ajustes que usarás en el paso 4:
   - Provider: **Ollama (local)**
   - URL: déjala como `http://localhost:11434` (para ejecutar Ollama en otro
     ordenador, consulta
     [la guía de usuario](/guide/chat-ui#local-ai-settings-ollama-bionic))
   - Model: elige el que descargaste, como `qwen3.8`

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Ajustes de Ollama" width="500"/>

### Bionic / LM Studio {#bionic-lm-studio}

¿Aún no has instalado el dispositivo? Haz primero el
[paso 1](#_1-install-the-max-for-live-device).

Esto es para Bionic. La app anterior, LM Studio, también funciona: sus menús son
distintos, pero los ajustes son los mismos. ¿Prefieres la ventana de chat propia
de Bionic? Consulta [Bionic / LM Studio como app de escritorio](./bionic).

1. Instala [Bionic](https://lmstudio.ai/bionic) (gratis, sin necesidad de
   cuenta).
2. Descarga un modelo en Settings &rarr; Explore, como una versión reciente de
   Qwen, Inkling, Gemma, Mistral o Nemotron. Tiene que admitir herramientas: en
   Settings &rarr; Library, un icono de martillo marca los que las admiten:

   <img src="/img/bionic-tool-icon.png" alt="El icono de martillo marca un modelo que admite herramientas" width="400"/>

3. Ve a Settings &rarr; Local Model API y activa **Local API server** (debería
   mostrar entonces "Running") y **CORS** (permite que tu navegador se comunique
   con Bionic). Ya que estás ahí, copia la **Base URL**
   (`http://localhost:1234/v1` por defecto):

   ![Ajustes de Local Model API en Bionic](/img/bionic-server-settings.png)

4. Activa **Just-in-time model loading**, o carga un modelo chateando un momento
   con él en Bionic primero. Pon su **longitud de contexto en 16k (16000) o
   más**. Los modelos cargados aparecen en Settings &rarr; Loaded Instances:

   ![Una instancia de modelo cargada en Bionic](/img/bionic-loaded-instances.png)

5. Ajustes que usarás en el paso 4:
   - Provider: **Bionic / LM Studio (local)**
   - URL: la Base URL que copiaste
   - Model: elige un modelo que admita herramientas, como `qwen/qwen3.8-27b`,
     `thinkingmachines/inkling-2-mini`, `google/gemma-4-e4b`,
     `mistralai/devstral-small-2-2512` o `zai-org/glm-4.7-flash`

### Otros servidores locales {#other-local-servers}

Cualquier otra app que ejecute modelos con una API compatible con OpenAI también
funciona: usa el proveedor **Custom (OpenAI-compatible)** con la URL y el nombre
de modelo de la app. Consulta [Otros servicios](./api-keys#custom-providers).

## 3. Activa Small Model Mode (recomendado) {#_3-turn-on-small-model-mode-recommended}

<!--@include: ../_partials/small-model-mode.md-->

## 4. Conecta {#_4-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/check-it-works.md-->

## Consejos {#tips}

<!--@include: ../_partials/local-model-tips.md-->

## Solución de problemas {#troubleshooting}

- **Texto ilegible como `<|tool_call_start|>...`, o dice que no puede conectarse
  a Ableton:** el modelo no puede usar herramientas. Elige otro: en Ollama, de
  su [lista de herramientas](https://ollama.com/search?c=tools); en Bionic, uno
  con el icono de martillo.
- **El chat dice que el modelo no está cargado (Bionic):** cárgalo primero en
  Bionic, o activa **Just-in-time model loading** en Settings &rarr; Local Model
  API.
- **El chat dice que el modelo no está cargado (Unsloth):** carga primero el
  modelo en Unsloth, o activa **Model auto-switch** en Settings &rarr; **API &
  Deploy**.
- **Test Connection dice "Invalid API key" para Unsloth:** crea una clave nueva
  en **Settings** &rarr; **API & Deploy** en Unsloth y vuelve a pegarla. Una
  clave que has revocado deja de funcionar.
- **Ollama dice que el modelo no está instalado, pero lo descargaste:** escribe
  el nombre completo, incluida la parte después de los dos puntos (como
  `muse-glimmer:30b-mlx`). Escribe `ollama list` en Terminal para ver los
  nombres exactos.
- **El servidor de Bionic no funciona bien:** activa **Verbose logs** en
  Settings &rarr; Local Model API y luego lee **Server logs** en la misma
  página.
- **La primera respuesta es lenta:** es normal. Las siguientes respuestas en el
  mismo chat suelen ser mucho más rápidas.

Para cualquier otra cosa, consulta la
[guía de solución de problemas](/support/troubleshooting).
