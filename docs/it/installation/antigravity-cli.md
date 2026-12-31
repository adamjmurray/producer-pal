---
description:
  Collega Antigravity CLI di Google ad Ableton Live. Aggiungi Producer Pal come
  server MCP con un solo comando e lavora sul tuo Live Set dal terminale.
sourceHash: "61a1ee4d94d91f47"
---

# Antigravity CLI {#antigravity-cli}

Usa Producer Pal con l'assistente di programmazione da riga di comando di
Google.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Meglio con un abbonamento

Antigravity CLI funziona al meglio con un
[abbonamento Google AI Pro](https://one.google.com/about/google-ai-plans/).
Senza, raggiungerai in fretta i limiti di utilizzo di Google. Valuta
[Claude Code](./claude-code) come alternativa da riga di comando.

:::

Se ti trovi a tuo agio con la riga di comando, questa è un'opzione per usare
Producer Pal. Valuta anche [Google Antigravity](./antigravity), l'app agente
desktop di Google, oppure Gemini con
l'[interfaccia di chat integrata](./api-keys#gemini) di Producer Pal (ma
probabilmente tramite OpenRouter, come indicato in quella pagina).

<!--@include: ../_partials/agent-skill-callout.md-->

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Antigravity CLI](https://antigravity.google/download#antigravity-cli)
  (richiede un account Google)

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configura Antigravity CLI {#_1-configure-antigravity-cli}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

::: tip Scrivi script o sviluppi su Producer Pal?

<!--@include: ../_partials/scripting-tip-intro.md-->

```bash
agy mcp add producer-pal npx -y producer-pal@latest --format json --notation midi-json
```

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip Ti servono solo alcuni tool?

Riduci l'insieme dei tool e ogni conversazione diventa più leggera:

```bash
agy mcp add producer-pal npx -y producer-pal@latest --tools core,clip,track
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```bash
agy mcp add producer-pal http://localhost:3350/mcp
```

Questo salva Producer Pal in `~/.gemini/config/mcp_config.json`. L'app
[Google Antigravity](./antigravity) legge lo stesso file, quindi così configuri
entrambi.

::: details Usi ancora Gemini CLI, ormai deprecato?

Aggiungi Producer Pal a mano in `~/.gemini/settings.json`:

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

Per l'opzione HTTP, sostituisci `command` e `args` con
`"httpUrl": "http://localhost:3350/mcp"`.

:::

### 2. Avvia Antigravity CLI {#_2-start-antigravity-cli}

Esegui `agy` in una cartella vuota (così può concentrarsi su Producer Pal invece
che sulla programmazione)

### 3. Verifica i tool {#_3-verify-tools}

Esegui `/mcp` in Antigravity CLI per confermare che il server di Producer Pal
sia connesso.

### 4. Inizia a usare Producer Pal {#_4-start-using-producer-pal}

Con Live aperto, inizia una conversazione con "connettiti ad Ableton". Consenti
i tool di Producer Pal quando Antigravity prova a usarli.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[Guida alla risoluzione dei problemi](/support/troubleshooting).
