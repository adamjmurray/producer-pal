---
description:
  Collega Mistral Vibe CLI, l'assistente di programmazione open source di
  Mistral, ad Ableton Live. Aggiungi Producer Pal con un solo comando vibe mcp
  add.
sourceHash: "ac0aaf9b9fa127ac"
---

# Mistral Vibe CLI {#mistral-vibe-cli}

Usa Producer Pal con l'assistente di programmazione open source da riga di
comando di Mistral.

L'utilizzo rientra nei limiti del tuo piano oppure viene addebitato sulla tua
chiave API. Vedi [Costi e risultati dell'AI](/support#ai-costs-and-results).

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Mistral Vibe CLI](https://github.com/mistralai/mistral-vibe#readme), con
  accesso effettuato tramite il tuo account Mistral o una chiave API

## Procedura di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configura Mistral Vibe CLI {#_1-configure-mistral-vibe-cli}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
vibe mcp add producer-pal --transport stdio --command npx --arg=-y --arg=producer-pal@latest
```

::: tip Condiviso con l'app Mistral Vibe

L'app desktop [Mistral Vibe](./mistral-vibe) legge la stessa configurazione,
quindi così le configuri entrambe.

:::

<!--@include: ../_partials/mcp-option-http.md-->

Aggiungi questo al file di configurazione di Vibe (`~/.vibe/config.toml`). Per
questa opzione modifica il file: `vibe mcp add` con un URL si aspetta un server
che richiede un login.

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "streamable-http"
url = "http://localhost:3350/mcp"
```

### 2. Inizia a usare Producer Pal {#_2-start-using-producer-pal}

1. Esegui `vibe` in una cartella vuota (così può concentrarsi su Producer Pal
   invece che sulla programmazione)
2. Con Live aperto, inizia una conversazione con "connettiti ad Ableton"
3. Consenti l'uso dei tool di Producer Pal quando ti viene chiesto

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[guida alla risoluzione dei problemi](/support/troubleshooting).
