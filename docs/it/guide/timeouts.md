---
title: Timeout dei tool
description:
  Quanto tempo Producer Pal lascia durare una chiamata a un tool, come cambiarlo
  in ~/.producer-pal/settings.json e come alzare il limite nel tuo client MCP.
sourceHash: "b272b2a54bfe4583"
---

# Timeout dei tool {#tool-timeouts}

Una chiamata a un tool che esaurisce il tempo si ferma prima e riporta ciò che
ha completato. Se le modifiche più grandi esauriscono il tempo, per esempio su
un computer lento, puoi concedere loro più tempo.

## Impostazioni di Producer Pal {#producer-pal-s-settings}

I timeout vengono salvati per questo computer, in
`~/.producer-pal/settings.json`. Apri il file in un editor di testo, oppure
crealo se non esiste, e mantieni tutto ciò che contiene già:

```json
{
  "mcpTimeoutSeconds": 58,
  "builtInTimeoutSeconds": 120
}
```

| Impostazione            | Si applica a                                                                            | Predefinito | Intervallo |
| ----------------------- | --------------------------------------------------------------------------------------- | ----------- | ---------- |
| `mcpTimeoutSeconds`     | App connesse tramite MCP, come Claude Desktop o Codex                                   | 58          | 1-120      |
| `builtInTimeoutSeconds` | L'[interfaccia di chat](/guide/chat-ui), la chat vocale e l'[API REST](/guide/rest-api) | 120         | 1-120      |

Per applicare una modifica, clicca su **Stop** e poi su **Start** nella scheda
**Setup** del dispositivo. Un valore che non può essere usato viene segnalato
nella console di Max.

Le modifiche a Live vengono eseguite una alla volta, quindi una chiamata lunga
può bloccare altre app connesse a Producer Pal.

## Client MCP {#mcp-clients}

Molti client MCP rinunciano a una chiamata a un tool dopo 60 secondi. Se il
client rinuncia per primo, perdi i risultati parziali che Producer Pal
restituisce, e Live potrebbe ancora star facendo modifiche. Per questo
`mcpTimeoutSeconds` è 58 per impostazione predefinita. Sopra 60, Producer Pal
stampa un avviso nella console di Max.

Alzalo solo se il tuo client può aspettare di più. Imposta il limite del client
un po' più alto di `mcpTimeoutSeconds`. Gli esempi qui sotto usano 130 secondi,
sufficienti per il massimo di 120 secondi.

Se ti connetti tramite `npx producer-pal` o l'estensione per Claude Desktop,
aggiornala alla versione 2.7.0 o successiva prima di superare 60: le versioni
precedenti smettono di aspettare dopo al massimo 65 secondi.

### Claude Code {#claude-code}

Tramite HTTP, Claude Code aspetta una risposta per 60 secondi per impostazione
predefinita. Aggiungi un `timeout`, in millisecondi, alla voce di Producer Pal
nella tua configurazione MCP:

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

Con `npx producer-pal` non c'è nulla da cambiare, a meno che tu non imposti la
variabile d'ambiente `MCP_TOOL_TIMEOUT`. Limita le chiamate ai tool di ogni
server, in millisecondi, e `timeout` la sostituisce.
([documentazione di Claude Code](https://code.claude.com/docs/en/mcp))

### Codex CLI e l'app ChatGPT {#codex-cli-and-the-chatgpt-app}

Il valore predefinito è 60 secondi. Entrambi leggono `~/.codex/config.toml`.
Aggiungi `tool_timeout_sec` alla voce di Producer Pal:

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([documentazione di Codex](https://learn.chatgpt.com/docs/extend/mcp))

### Mistral Vibe {#mistral-vibe}

Il valore predefinito è 60 secondi. Aggiungi `tool_timeout_sec` alla voce di
Producer Pal in `~/.vibe/config.toml`:

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "stdio"
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([documentazione di Mistral Vibe](https://docs.mistral.ai/vibe/code/cli/mcp-servers))

### Google Antigravity {#google-antigravity}

Nulla da cambiare: il valore predefinito è 180 secondi per chiamata a un tool.
Se imposti `timeoutSeconds` nella voce di Producer Pal in `mcp_config.json`,
mantienilo sopra `mcpTimeoutSeconds`.
([documentazione di Antigravity](https://antigravity.google/docs/mcp))

### Gemini CLI {#gemini-cli}

Nulla da cambiare: il valore predefinito è 10 minuti per chiamata a un tool. Se
imposti `timeout` (in millisecondi) nella voce di Producer Pal in
`settings.json`, mantienilo sopra `mcpTimeoutSeconds`.
([documentazione di Gemini CLI](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md))

### Altri client {#other-clients}

Se il tuo client non è elencato, lascia `mcpTimeoutSeconds` a 58, a meno che la
sua documentazione non spieghi come alzare il suo timeout dei tool.
