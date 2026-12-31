---
title: Guía de instalación
description:
  Cómo instalar Producer Pal, el servidor MCP para Ableton que lleva la IA a
  Ableton Live. Guías de configuración para Claude, Gemini, ChatGPT, Ollama y
  más.
sourceHash: "db353fd37b8fd175"
---

# Guía de instalación {#installation-guide}

Producer Pal es un servidor MCP para Ableton gratuito y de código abierto que
lleva la IA a Ableton Live. Funciona con muchos proveedores de IA: usa el que
prefieras.

::: tip Requisitos

**Requiere:** [Ableton Live 12.3+](https://www.ableton.com/live/) con
[Max for Live](https://www.ableton.com/live/max-for-live/). Se recomienda Live
12.4 o posterior, porque algunas funciones no funcionan en versiones anteriores
de Live. Usa la versión de Max incluida con Live, o asegúrate de que tu Max
independiente esté actualizado.

:::

¿Vienes de una versión anterior? Consulta la
[guía de actualización](./installation/upgrading).

## Paso 1: elige tu IA {#choose-how-you-want-to-use-it}

Producer Pal es gratis. La IA con la que habla no lo es, salvo que uses un
modelo local: su proveedor cobra por el uso, incluidos los errores y los
resultados que no conserves. Los resultados varían según el modelo y la tarea, y
no están garantizados. Consulta
[Costes y resultados de la IA](/support#ai-costs-and-results).

Hay tres formas de conseguir una IA:

| Opción                                                     | Precio                     | Ideal para                                  | La pega                                                     |
| ---------------------------------------------------------- | -------------------------- | ------------------------------------------- | ----------------------------------------------------------- |
| [1. Tu suscripción de IA](#option-1-use-your-subscription) | Usa los límites de tu plan | Quien ya paga por una IA                    | Usas los modelos y la app de esa empresa                    |
| [2. Claves de API de pago por uso](#option-2-use-api-keys) | Pagas lo que usas          | Probar muchos modelos de IA distintos       | Cuesta más que una suscripción                              |
| [3. Un modelo local](#option-3-use-a-local-model)          | Gratis                     | Privacidad, uso sin conexión, control total | Necesita un ordenador potente; más lento, menos inteligente |

¿No lo tienes claro? Si ya tienes una suscripción de IA, úsala.

### Opción 1: usa tu suscripción de IA {#option-1-use-your-subscription}

**Recomendado si ya pagas por Claude, ChatGPT, Gemini o Mistral.** Añades
Producer Pal a la app que ya tienes, y el uso cuenta para los límites de tu
plan.

#### Apps de escritorio {#desktop-apps}

La forma más directa: tú chateas y la IA trabaja en Live. Claude Desktop y la
app de ChatGPT son las más fáciles de configurar.

- **[Claude Desktop](./installation/claude-desktop)**: Anthropic. Se instala
  como extensión.
- **[App de ChatGPT](./installation/chatgpt-app)**: OpenAI, con Codex integrado.
  Se instala como plug-in.
- **[Google Antigravity](./installation/antigravity)**: la app de agentes de
  Google para Gemini
- **[Mistral Vibe](./installation/mistral-vibe)**: Mistral

#### Agentes de programación de línea de comandos {#command-line}

La forma más potente, si te manejas con la terminal. Un agente de programación
puede escribir scripts que ejecuten largas secuencias de pasos de Producer Pal,
y combinarlo con tus otras herramientas. Consulta las
[skills complementarias](/guide/skills#companion-skills) para ver ejemplos.

- **[Claude Code](./installation/claude-code)**: Anthropic
- **[Codex CLI](./installation/codex-cli)**: OpenAI. ¿No usas la terminal? Usa
  la [app de ChatGPT](./installation/chatgpt-app).
- **[Antigravity CLI](./installation/antigravity-cli)**: Google
- **[Mistral Vibe CLI](./installation/mistral-vibe-cli)**: Mistral

Claude Code, Codex CLI y Antigravity CLI también pueden usar la
**[Agent Skill](/guide/skills)** portátil en lugar de MCP: una carpeta que
colocas en el directorio de skills del agente. (Si usas la Agent Skill, sigue la
[Ruta B](#path-b-device-first) más abajo).

### Opción 2: usa claves de API de pago por uso {#option-2-use-api-keys}

¿No tienes suscripción o quieres probar otros modelos de IA? Consigue una clave
de API, añade algo de crédito y chatea en la
[ventana de chat integrada](/guide/chat-ui) de Producer Pal. Pagas lo que usas,
lo que suele costar más que una suscripción.

- **[Routers de IA](./installation/ai-routers)** (recomendado): una sola cuenta,
  casi cualquier modelo de IA de cualquier empresa. La mejor forma de
  experimentar.
- **[Claves de API de proveedores](./installation/api-keys)**: una clave
  directamente de Google, OpenAI, Anthropic o Mistral.

### Opción 3: usa un modelo local {#option-3-use-a-local-model}

Ejecuta la IA en tu propio ordenador: gratis, privada, sin conexión y sin reglas
de nadie más. Pero necesita un ordenador potente, es más lenta y no funciona tan
bien como las opciones de pago.
[Comprueba si tu ordenador es lo bastante potente](./installation/choose-local).

- **[IA local en la interfaz de chat integrada](./installation/local-ai)**:
  Unsloth (recomendado), Ollama o Bionic / LM Studio ejecuta el modelo, y tú
  chateas en la ventana de chat de Producer Pal.
- **[Unsloth](./installation/unsloth)** o
  **[Bionic / LM Studio](./installation/bionic)**: una app de escritorio que
  ejecuta el modelo y tiene su propia ventana de chat.

### ¿Otra cosa? {#something-else}

- **[Otros clientes MCP](./installation/other-mcp)**: conecta cualquier app
  compatible con MCP con
  [`npx producer-pal`](https://www.npmjs.com/package/producer-pal).
- **[API REST](/guide/rest-api)**: prescinde de la IA y controla Live desde tus
  propios scripts. Solo necesitas el dispositivo; el Remote Script añade
  deshacer y más.
- **[Elegir por proveedor](./installation/choose-by-provider)**: todas las
  opciones de una empresa de IA en una sola página.

## Paso 2: sigue tu ruta {#set-it-up}

La guía que elegiste tiene todos los pasos. Aquí tienes un resumen: la
configuración sigue una de dos rutas, según tu app.

<div class="install-paths" role="group" aria-label="Las dos rutas de configuración">
  <div class="install-paths-pick">Elige tu IA</div>
  <div class="install-paths-split" aria-hidden="true"></div>
  <div class="install-paths-grid">
    <div class="install-path install-path-ai">
      <h3 class="install-path-title">Ruta A: la IA lo configura</h3>
      <p class="install-path-apps">Claude Desktop, app de ChatGPT, Google Antigravity, Mistral Vibe, Claude Code, Codex CLI, Antigravity CLI, Mistral Vibe CLI, Unsloth, Bionic / LM Studio, otros clientes MCP</p>
      <ol class="install-path-steps">
        <li>Añade Producer Pal a tu app</li>
        <li>Abre Live y di "conéctate a Ableton"</li>
        <li>Reinicia Live y configura la Superficie de control de Producer Pal</li>
        <li>Dile a la IA que has terminado; te preguntará antes de añadir el dispositivo</li>
      </ol>
    </div>
    <div class="install-path install-path-device">
      <h3 class="install-path-title">Ruta B: primero el dispositivo</h3>
      <p class="install-path-apps">Interfaz de chat integrada, la Agent Skill, la API REST, otros clientes HTTP</p>
      <ol class="install-path-steps">
        <li>Descarga el dispositivo</li>
        <li>Guárdalo en tu Librería de usuario</li>
        <li>Arrástralo a una pista MIDI</li>
        <li>Haz clic en "Finish installation…" e instala el Remote Script</li>
        <li>Reinicia Live y configura la Superficie de control de Producer Pal</li>
        <li>Sigue la guía de tu app para conectarla y luego di "conéctate a Ableton"</li>
      </ol>
    </div>
  </div>
</div>

Las dos rutas terminan con un ajuste en Live. El Remote Script ocupa una ranura
libre de Superficie de control y nada de MIDI, así que tus otros controladores
siguen funcionando. En el [modo de modelo pequeño](/features#small-model-mode),
usa la Ruta B.

### Ruta B: primero el dispositivo {#path-b-device-first}

Para la Agent Skill, las apps web, la API REST y otros clientes HTTP.

¿Usas la interfaz de chat integrada? Sáltate esta sección: las guías de
[IA local](./installation/local-ai), [Routers de IA](./installation/ai-routers)
y [Claves de API](./installation/api-keys) incluyen estos pasos.

#### Instala el dispositivo {#install-the-device}

1. Descarga el dispositivo Max for Live:

<!--@include: ./_partials/download-device.md-->

2. <!--@include: ./_partials/save-device.md-->

3. <!--@include: ./_partials/add-device.md-->

#### Termina la instalación {#finish-the-installation}

4. En el dispositivo, haz clic en **Finish installation…** (o en **Open Chat
   UI** y luego **Settings → Installation**). Se abre esta pestaña:

   <img src="/img/producer-pal-chat-settings-installation.png" alt="La pestaña Installation con el dispositivo en la Librería de usuario y el Remote Script aún sin instalar" width="500"/>

5. Haz clic en **Install** junto a Control Surface remote script.
6. <!--@include: ./_partials/control-surface.md-->
7. Sigue la guía de tu app del Paso 1 para conectarla y luego di **"conéctate a
   Ableton"**.

El Remote Script añade automatización de clips, deshacer y rehacer, y la carga
de plug-ins y dispositivos Max for Live. La copia en la Librería de usuario
mantiene el dispositivo actualizado en todos tus proyectos. Detalles,
actualización y solución de problemas: [Remote Script](/guide/remote-script).

## Recursos adicionales {#additional-resources}

- **[Actualizar](./installation/upgrading)** - Cómo pasar a una nueva versión
- **[Otras opciones](./installation/advanced)** - Otros clientes MCP y acceso
  remoto (no se recomienda el chat web a través de un túnel web)
- **[Solución de problemas](/support/troubleshooting)** - Problemas comunes y
  soluciones
