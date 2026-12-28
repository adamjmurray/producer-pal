---
description:
  Controla Ableton Live con IA desde la terminal con un agente de programación.
  Compara Claude Code, Codex CLI, Antigravity CLI y Mistral Vibe CLI.
sourceHash: "ae17c8cdc1697436"
---

# Agentes de programación de línea de comandos {#cli-coding-agents}

Para quien se maneja bien en la terminal. Cada guía de abajo configura el CLI
como cliente MCP, normalmente mediante `npx producer-pal`.

Claude Code, Codex CLI y Antigravity CLI pueden usar en su lugar la
[Agent Skill](/guide/skills) portátil: funciona a través de la
[API REST](/guide/rest-api), así que no necesitas ninguna configuración MCP.

| CLI                                    | Proveedor | Coste                      | Notas           |
| -------------------------------------- | --------- | -------------------------- | --------------- |
| [Claude Code](./claude-code)           | Anthropic | Suscripción                | Modelos Claude  |
| [Codex CLI](./codex-cli)               | OpenAI    | Suscripción                | Modelos GPT     |
| [Antigravity CLI](./antigravity-cli)   | Google    | Suscripción recomendada    | Modelos Gemini  |
| [Mistral Vibe CLI](./mistral-vibe-cli) | Mistral   | Suscripción o clave de API | Modelos Mistral |

## Inicio rápido {#quick-start}

Todos los CLI ejecutan por debajo el mismo comando `npx producer-pal`, pero cada
herramienta tiene su propio formato de configuración MCP: un comando `mcp add`,
un archivo TOML o un archivo JSON, según la herramienta. Consulta las guías
enlazadas arriba para ver los pasos y la configuración exactos de tu CLI, y la
[referencia de `npx producer-pal`](/guide/npx-cli) para ver todas las opciones y
variables de entorno que acepta.

## O sáltate MCP {#or-skip-mcp}

La [Agent Skill](/guide/skills) es una carpeta que descomprimes en
`~/.claude/skills/`, `~/.codex/skills/` o `~/.gemini/skills/`, sin ningún
formato de configuración distinto para cada CLI. El agente ejecuta un pequeño
script de Node que llama a la [API REST](/guide/rest-api), lo que le permite
elegir su propia [notación](/features/midi-notation) y su conjunto de
herramientas en cada petición mientras tus otros clientes mantienen los suyos.
