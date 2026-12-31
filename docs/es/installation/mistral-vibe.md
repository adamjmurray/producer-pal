---
description:
  Conecta la app de escritorio Mistral Vibe (antes Le Chat) a Ableton Live.
  Añade Producer Pal a su archivo de configuración y chatea en la pestaña Code.
sourceHash: "2d212cc54b0c6975"
---

# Mistral Vibe {#mistral-vibe}

La app de escritorio de Mistral (antes Le Chat). Los servidores MCP
personalizados se añaden editando un archivo de configuración en lugar de
rellenar un formulario.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Solo en la pestaña Code

Producer Pal funciona en la pestaña **Code**, no en la pestaña **Work**. La
pestaña Work solo puede acceder a servidores en internet público, lo que
requiere un [túnel web](./mistral-vibe-web) y no se recomienda.

:::

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Mistral Vibe](https://mistral.ai/products/vibe/) para macOS o Windows
  (requiere una cuenta de Mistral)

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Añade Producer Pal {#_1-add-producer-pal}

Abre `config.toml` en la carpeta `.vibe` de tu carpeta de usuario
(`~/.vibe/config.toml`) en un editor de texto, crea el archivo si no existe y
añade Producer Pal:

<!--@include: ../_partials/mcp-option-npx.md-->

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "stdio"
command = "npx"
args = ["-y", "producer-pal@latest"]
```

<!--@include: ../_partials/mcp-option-http.md-->

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "streamable-http"
url = "http://localhost:3350/mcp"
```

Guarda el archivo y reinicia Mistral Vibe.

::: tip Compartido con Mistral Vibe CLI

[Mistral Vibe CLI](./mistral-vibe-cli) lee el mismo archivo y puede añadirle
Producer Pal con un solo comando.

:::

### 2. Empieza a usar Producer Pal {#_2-start-using-producer-pal}

1. Abre la pestaña **Code** e inicia una nueva conversación
2. Con Live abierto, di "conéctate a Ableton"
3. Permite el uso de las herramientas de Producer Pal cuando se te pida

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
