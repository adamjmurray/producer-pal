---
description:
  Conecta Antigravity CLI de Google a Ableton Live. Añade Producer Pal como
  servidor MCP con un comando y trabaja en tu Live Set desde la terminal.
sourceHash: "af10ce65eaafd310"
---

# Antigravity CLI {#antigravity-cli}

Usa Producer Pal con el asistente de programación de línea de comandos de
Google.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Mejor con una suscripción

Antigravity CLI funciona mejor con una
[suscripción a Google AI Pro](https://one.google.com/about/google-ai-plans/).
Sin ella, llegarás rápido a los límites de uso de Google. Considera
[Claude Code](./claude-code) como alternativa de línea de comandos.

:::

Si te sientes cómodo con la línea de comandos, esta es una opción para usar
Producer Pal. Considera también [Google Antigravity](./antigravity), la app de
escritorio de agentes de Google, o usar Gemini con la
[interfaz de chat integrada](./api-keys#gemini) de Producer Pal (aunque
probablemente a través de OpenRouter, como se indica en esa página).

<!--@include: ../_partials/agent-skill-callout.md-->

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Antigravity CLI](https://antigravity.google/download#antigravity-cli)
  (requiere una cuenta de Google)

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configura Antigravity CLI {#_1-configure-antigravity-cli}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

::: tip ¿Escribes scripts o desarrollas sobre Producer Pal?

<!--@include: ../_partials/scripting-tip-intro.md-->

```bash
agy mcp add producer-pal npx -y producer-pal@latest --format json --notation midi-json
```

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip ¿Solo necesitas algunas de las herramientas?

Reduce el conjunto de herramientas y cada conversación ocupa menos:

```bash
agy mcp add producer-pal npx -y producer-pal@latest --tools core,clip,track
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```bash
agy mcp add producer-pal http://localhost:3350/mcp
```

Esto guarda Producer Pal en `~/.gemini/config/mcp_config.json`. La app
[Google Antigravity](./antigravity) lee el mismo archivo, así que esto configura
ambas.

::: details ¿Todavía usas Gemini CLI, que está obsoleto?

Añade Producer Pal a mano en `~/.gemini/settings.json`:

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    }
  }
}
```

Para la opción HTTP, sustituye `command` y `args` por
`"httpUrl": "http://localhost:3350/mcp"`.

:::

### 2. Inicia Antigravity CLI {#_2-start-antigravity-cli}

Ejecuta `agy` en una carpeta vacía (para que se centre en Producer Pal en lugar
de en programar)

### 3. Verifica las herramientas {#_3-verify-tools}

Ejecuta `/mcp` en Antigravity CLI para confirmar que el servidor de Producer Pal
está conectado.

### 4. Empieza a usar Producer Pal {#_4-start-using-producer-pal}

Con Live abierto, empieza una conversación con "conéctate a Ableton". Permite
las herramientas de Producer Pal cuando Antigravity intente usarlas.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
