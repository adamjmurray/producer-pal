---
description:
  Conecta Google Antigravity, la app de escritorio con agentes para modelos
  Gemini, a Ableton Live añadiendo Producer Pal a su archivo de configuración
  MCP.
sourceHash: "9e93ffadb64f20db"
---

# Google Antigravity {#google-antigravity}

La app de agentes de Google para modelos Gemini. La configuración requiere un
paso más que en las otras apps de escritorio, porque los servidores MCP
personalizados se añaden editando un archivo de configuración en lugar de
rellenar un formulario.

<!--@include: ../_partials/plan-usage-note.md-->

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Google Antigravity](https://antigravity.google/) (requiere una cuenta de
  Google)

Producer Pal no necesita la versión IDE: la app estándar es suficiente. El IDE
funciona igual si prefieres usarlo (hay un botón "Install IDE" en la esquina
superior derecha de la app).

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Abre la configuración MCP {#_1-open-the-mcp-config}

Ve a Settings &rarr; Customizations y busca **Installed MCP Servers**. La lista
de Skills que hay encima es larga, así que contrae **Skills** o desplázate más
abajo. Haz clic en **Open MCP Config**:

<img src="/img/antigravity-mcp-server-setup.png" alt="Ajustes de Customizations de Antigravity con el botón Open MCP Config" width="650"/>

Eso abre `~/.gemini/config/mcp_config.json` en un editor. Antigravity no tiene
un formulario en la app para servidores MCP personalizados, así que los añades
en este archivo.

::: tip ¿Tienes Antigravity CLI instalado?

[Antigravity CLI](./antigravity-cli) lee el mismo archivo y puede escribirlo por
ti. Sáltate la edición y ejecuta:

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

Luego haz clic en **Refresh** en Customizations (consulta el paso 2).

:::

### 2. Añade Producer Pal {#_2-add-producer-pal}

<!--@include: ../_partials/mcp-option-npx.md-->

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

::: tip ¿Solo necesitas algunas de las herramientas?

Reduce el conjunto de herramientas y todas las conversaciones serán más
pequeñas:

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
    }
  }
}
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```json
{
  "mcpServers": {
    "producer-pal": {
      "serverUrl": "http://localhost:3350/mcp"
    }
  }
}
```

Guarda el archivo y vuelve a Customizations para hacer clic en **Refresh**.
Producer Pal debería aparecer en Installed MCP Servers con sus herramientas
activadas:

<img src="/img/antigravity-mcp-server-success.png" alt="Producer Pal en la lista de servidores MCP instalados en Antigravity" width="650"/>

### 3. Empieza a usar Producer Pal {#_3-start-using-producer-pal}

Con Live abierto, empieza una conversación con "conéctate a Ableton". Permite
las herramientas de Producer Pal cuando Antigravity te lo pida:

<img src="/img/antigravity-permissions.png" alt="Antigravity pidiendo permiso para usar una herramienta de Producer Pal" width="650"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/antigravity-success.png" alt="Antigravity conectado correctamente a Producer Pal" width="650"/>

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[Guía de solución de problemas](/support/troubleshooting).
