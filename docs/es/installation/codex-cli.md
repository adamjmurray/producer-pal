---
description:
  Conecta Codex CLI de OpenAI a Ableton Live. Añade Producer Pal a config.toml
  como servidor MCP. La ChatGPT App comparte la misma configuración.
sourceHash: "c09cea4e0c861302"
---

# Codex CLI {#codex-cli}

Usa Producer Pal con el asistente de programación de línea de comandos de
OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

::: tip ¿Prefieres una aplicación de escritorio?

La [ChatGPT App](./chatgpt-app), que ahora incluye Codex, ofrece una
configuración más sencilla con interfaz gráfica. La CLI es ideal para
desarrolladores que prefieren el terminal. Ambas comparten la misma
configuración MCP (`~/.codex/config.toml`), así que si configuras Producer Pal
en una, también estará disponible en la otra.

:::

Si te manejas bien con la línea de comandos y tienes una suscripción de OpenAI,
esta es una buena opción.

<!--@include: ../_partials/agent-skill-callout.md-->

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download) (lo exige Codex; Producer Pal en
  sí solo necesita 20+)
- [OpenAI Codex](https://github.com/openai/codex#quickstart) (requiere una
  cuenta de OpenAI; se recomienda una suscripción de pago)

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configura Codex {#_1-configure-codex}

Añade Producer Pal a la configuración de Codex en `~/.codex/config.toml`:

<!--@include: ../_partials/mcp-option-npx.md-->

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
```

::: tip ¿Escribes scripts o desarrollas sobre Producer Pal?

<!--@include: ../_partials/scripting-tip-intro.md-->

```toml
[mcp_servers.producer-pal]
command = "npx"
args = [
  "-y",
  "producer-pal@latest",
  "--format",
  "json",
  "--notation",
  "midi-json",
]
```

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip ¿Solo necesitas algunas de las herramientas?

Reduce el conjunto de herramientas y cada conversación será más pequeña:

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```toml
[mcp_servers.producer-pal]
url = "http://localhost:3350/mcp"
```

### 2. Inicia Codex {#_2-start-codex}

Ejecuta `codex` en una carpeta vacía (para que se centre en Producer Pal en
lugar de en programar)

### 3. Comprueba las herramientas {#_3-verify-tools}

Ejecuta `/mcp` en Codex CLI para confirmar que las herramientas de Producer Pal
están disponibles:

![Herramientas de Producer Pal listadas en Codex CLI](/img/codex-tool-list.png)

### 4. Empieza a usar Producer Pal {#_4-start-using-producer-pal}

Con Live abierto, inicia una conversación con "conéctate a Ableton".

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Codex CLI conectado correctamente a Producer Pal](/img/codex-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
