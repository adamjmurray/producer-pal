---
description:
  Collega Codex CLI di OpenAI ad Ableton Live. Aggiungi Producer Pal a
  config.toml come server MCP. L'app ChatGPT usa la stessa configurazione.
sourceHash: "8df25cda0b87e962"
---

# Codex CLI {#codex-cli}

Usa Producer Pal con l'assistente di programmazione da riga di comando di
OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

::: tip Preferisci un'app desktop?

L'[app ChatGPT](./chatgpt-app), che ora include Codex, offre una configurazione
più semplice con un'interfaccia grafica. La CLI è ideale per gli sviluppatori
che preferiscono il terminale. Entrambe condividono la stessa configurazione MCP
(`~/.codex/config.toml`), quindi se configuri Producer Pal in una lo trovi
disponibile anche nell'altra.

:::

Se ti trovi a tuo agio con la riga di comando e hai un abbonamento OpenAI,
questa è una buona opzione.

<!--@include: ../_partials/agent-skill-callout.md-->

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download) (richiesto da Codex; Producer
  Pal di per sé richiede solo la 20+)
- [OpenAI Codex](https://github.com/openai/codex#quickstart) (richiede un
  account OpenAI; si consiglia un abbonamento a pagamento)

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configura Codex {#_1-configure-codex}

Aggiungi Producer Pal alle impostazioni di Codex in `~/.codex/config.toml`:

<!--@include: ../_partials/mcp-option-npx.md-->

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
```

::: tip Scrivi script o sviluppi con Producer Pal?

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

::: tip Ti servono solo alcuni tool?

Riduci l'insieme dei tool e ogni conversazione diventa più leggera:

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

### 2. Avvia Codex {#_2-start-codex}

Esegui `codex` in una cartella vuota (così può concentrarsi su Producer Pal
invece che sulla programmazione)

### 3. Verifica i tool {#_3-verify-tools}

Esegui `/mcp` in Codex CLI per confermare che i tool di Producer Pal siano
disponibili:

![I tool di Producer Pal elencati in Codex CLI](/img/codex-tool-list.png)

### 4. Inizia a usare Producer Pal {#_4-start-using-producer-pal}

Con Live aperto, inizia una conversazione con "connettiti ad Ableton".

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Codex CLI connesso correttamente a Producer Pal](/img/codex-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[guida alla risoluzione dei problemi](/support/troubleshooting).
