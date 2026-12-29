---
title: Tiempos de espera de las herramientas
description:
  Cuánto tiempo deja Producer Pal que se ejecute una llamada a una herramienta,
  cómo cambiarlo en ~/.producer-pal/settings.json y cómo subir el límite en tu
  cliente MCP.
sourceHash: "0705bd3326e92e58"
---

# Tiempos de espera de las herramientas {#tool-timeouts}

Una llamada a una herramienta que se queda sin tiempo se detiene antes y explica
lo que ha terminado. Si las ediciones grandes se quedan sin tiempo, por ejemplo
en un ordenador lento, puedes darles más.

## Configuración de Producer Pal {#producer-pal-s-settings}

Los tiempos de espera se guardan para este ordenador, en
`~/.producer-pal/settings.json`. Abre el archivo en un editor de texto, o créalo
si no existe, y conserva todo lo que ya contenga:

```json
{
  "mcpTimeoutSeconds": 58,
  "builtInTimeoutSeconds": 120
}
```

| Ajuste                  | Se aplica a                                                                            | Valor predeterminado | Rango |
| ----------------------- | -------------------------------------------------------------------------------------- | -------------------- | ----- |
| `mcpTimeoutSeconds`     | Apps conectadas por MCP, como Claude Desktop o Codex                                   | 58                   | 1-120 |
| `builtInTimeoutSeconds` | La [interfaz de chat](/guide/chat-ui), el chat de voz y la [API REST](/guide/rest-api) | 120                  | 1-120 |

Para aplicar un cambio, haz clic en **Stop** y luego en **Start** en la pestaña
**Setup** del dispositivo. Si un valor no se puede usar, se indica en la consola
de Max.

Los cambios en Live se ejecutan de uno en uno, así que una llamada larga puede
retener a otras apps conectadas a Producer Pal.

## Clientes MCP {#mcp-clients}

Muchos clientes MCP abandonan una llamada a una herramienta tras 60 segundos. Si
el cliente abandona primero, pierdes los resultados parciales que devuelve
Producer Pal, y puede que Live siga haciendo cambios. Por eso
`mcpTimeoutSeconds` es 58 de forma predeterminada. Por encima de 60, Producer
Pal muestra un aviso en la consola de Max.

Súbelo solo si tu cliente puede esperar más. Pon el límite del cliente un poco
por encima de `mcpTimeoutSeconds`. Los ejemplos de abajo usan 130 segundos,
suficiente para el máximo de 120 segundos.

Si te conectas mediante `npx producer-pal` o la extensión de Claude Desktop,
actualízala a la versión 2.7.0 o posterior antes de pasar de 60: las versiones
anteriores dejan de esperar como mucho a los 65 segundos.

### Claude Code {#claude-code}

Por HTTP, Claude Code espera 60 segundos una respuesta de forma predeterminada.
Añade un `timeout`, en milisegundos, a la entrada de Producer Pal en tu
configuración MCP:

```json
{
  "mcpServers": {
    "producer-pal": {
      "type": "http",
      "url": "http://localhost:3350/mcp",
      "timeout": 130000
    }
  }
}
```

Con `npx producer-pal` no hay nada que cambiar, a menos que definas la variable
de entorno `MCP_TOOL_TIMEOUT`. Limita las llamadas a herramientas de todos los
servidores, en milisegundos, y `timeout` tiene prioridad sobre ella.
([documentación de Claude Code](https://code.claude.com/docs/en/mcp))

### Codex CLI y la app de ChatGPT {#codex-cli-and-the-chatgpt-app}

El valor predeterminado es 60 segundos. Ambos leen `~/.codex/config.toml`. Añade
`tool_timeout_sec` a la entrada de Producer Pal:

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([documentación de Codex](https://learn.chatgpt.com/docs/extend/mcp))

### Mistral Vibe {#mistral-vibe}

El valor predeterminado es 60 segundos. Añade `tool_timeout_sec` a la entrada de
Producer Pal en `~/.vibe/config.toml`:

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "stdio"
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([documentación de Mistral Vibe](https://docs.mistral.ai/vibe/code/cli/mcp-servers))

### Google Antigravity {#google-antigravity}

No hay nada que cambiar: el valor predeterminado es 180 segundos por llamada a
una herramienta. Si defines `timeoutSeconds` en la entrada de Producer Pal en
`mcp_config.json`, mantenlo por encima de `mcpTimeoutSeconds`.
([documentación de Antigravity](https://antigravity.google/docs/mcp))

### Gemini CLI {#gemini-cli}

No hay nada que cambiar: el valor predeterminado es 10 minutos por llamada a una
herramienta. Si defines `timeout` (en milisegundos) en la entrada de Producer
Pal en `settings.json`, mantenlo por encima de `mcpTimeoutSeconds`.
([documentación de Gemini CLI](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md))

### Otros clientes {#other-clients}

Si tu cliente no aparece en la lista, deja `mcpTimeoutSeconds` en 58, salvo que
su propia documentación explique cómo subir su tiempo de espera para
herramientas.
