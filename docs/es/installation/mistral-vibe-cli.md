---
description:
  Conecta Mistral Vibe CLI, el asistente de programación de código abierto de
  Mistral, a Ableton Live. Añade Producer Pal con un solo comando vibe mcp add.
sourceHash: "107b03fa80c2dc7e"
---

# Mistral Vibe CLI {#mistral-vibe-cli}

Usa Producer Pal con el asistente de programación de línea de comandos y código
abierto de Mistral.

El uso cuenta para los límites de tu plan, o se factura a tu clave de API.
Consulta [Costes y resultados de la IA](/support#ai-costs-and-results).

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Mistral Vibe CLI](https://github.com/mistralai/mistral-vibe#readme), con la
  sesión iniciada con tu cuenta de Mistral o una clave de API

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configura Mistral Vibe CLI {#_1-configure-mistral-vibe-cli}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
vibe mcp add producer-pal --transport stdio --command npx --arg=-y --arg=producer-pal@latest
```

::: tip Compartido con la app Mistral Vibe

La app de escritorio [Mistral Vibe](./mistral-vibe) lee la misma configuración,
así que esto configura ambas.

:::

<!--@include: ../_partials/mcp-option-http.md-->

Añade esto a tu archivo de configuración de Vibe (`~/.vibe/config.toml`). Para
esta opción, edita el archivo: `vibe mcp add` con una URL espera un servidor que
requiere inicio de sesión.

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "streamable-http"
url = "http://localhost:3350/mcp"
```

### 2. Empieza a usar Producer Pal {#_2-start-using-producer-pal}

1. Ejecuta `vibe` en una carpeta vacía (para que se centre en Producer Pal en
   lugar de en programar)
2. Con Live abierto, empieza una conversación con "conéctate a Ableton"
3. Permite el uso de las herramientas de Producer Pal cuando te lo pida

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[Guía de solución de problemas](/support/troubleshooting).
