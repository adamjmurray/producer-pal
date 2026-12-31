---
description:
  "Conecta Claude Code a Ableton Live: añade Producer Pal con un solo comando
  claude mcp add, comprueba que sus herramientas se cargaron y empieza a hacer
  música."
sourceHash: "a6333b1fe9e69ec7"
---

# Claude Code {#claude-code}

Usa Producer Pal con el asistente de programación de línea de comandos de
Anthropic.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/agent-skill-callout.md-->

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Claude Code](https://www.anthropic.com/claude-code) (requiere una cuenta de
  Anthropic; se recomienda una suscripción de pago)

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configura Claude Code {#_1-configure-claude-code}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

::: tip ¿Escribes scripts o desarrollas sobre Producer Pal?

<!--@include: ../_partials/scripting-tip-intro.md-->

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest --format json --notation midi-json
```

El `--` las separa de las opciones propias de `claude mcp add`.

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip ¿Solo necesitas algunas de las herramientas?

Reduce el conjunto de herramientas y todas las conversaciones serán más
pequeñas:

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest --tools core,clip,track
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```bash
claude mcp add --transport http producer-pal http://localhost:3350/mcp
```

### 2. Inicia Claude Code {#_2-start-claude-code}

Ejecuta `claude` en una carpeta vacía (para que pueda centrarse en Producer Pal
en lugar de en programar)

### 3. Verifica las herramientas {#_3-verify-tools}

Ejecuta `/mcp` en Claude Code para confirmar que las herramientas de Producer
Pal están disponibles:

![Herramientas de Producer Pal listadas en Claude Code](/img/claude-code-tool-list.png)

![Herramientas de Producer Pal listadas en Claude Code (continuación)](/img/claude-code-tool-list2.png)

### 4. Empieza a usar Producer Pal {#_4-start-using-producer-pal}

Con Live abierto, empieza una conversación con "conéctate a Ableton". Permite
las herramientas de Producer Pal cuando Claude intente usarlas:

![Solicitud de permiso de herramientas en Claude Code](/img/claude-code-permissions.png)

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Claude Code conectado correctamente a Producer Pal](/img/claude-code-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
