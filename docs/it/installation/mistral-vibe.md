---
description:
  Collega l'app desktop Mistral Vibe (prima Le Chat) ad Ableton Live. Aggiungi
  Producer Pal al suo file di configurazione, poi chatta nella scheda Code.
sourceHash: "0ccb41e2957dcdff"
---

# Mistral Vibe {#mistral-vibe}

L'app desktop di Mistral (prima Le Chat). I server MCP personalizzati si
aggiungono modificando un file di configurazione invece di compilare un modulo.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Solo nella scheda Code

Producer Pal funziona nella scheda **Code**, non nella scheda **Work**. La
scheda Work raggiunge solo server su internet pubblico, il che richiede un
[tunnel web](./mistral-vibe-web) e non è consigliato.

:::

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Mistral Vibe](https://mistral.ai/products/vibe/) per macOS o Windows
  (richiede un account Mistral)

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Aggiungi Producer Pal {#_1-add-producer-pal}

Apri `config.toml` nella cartella `.vibe` della tua cartella home
(`~/.vibe/config.toml`) con un editor di testo, creando il file se non esiste, e
aggiungi Producer Pal:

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

Salva il file e riavvia Mistral Vibe.

::: tip In comune con Mistral Vibe CLI

[Mistral Vibe CLI](./mistral-vibe-cli) legge lo stesso file e può aggiungervi
Producer Pal con un solo comando.

:::

### 2. Inizia a usare Producer Pal {#_2-start-using-producer-pal}

1. Apri la scheda **Code** e avvia una nuova conversazione
2. Con Live aperto, scrivi "connettiti ad Ableton"
3. Consenti l'uso dei tool di Producer Pal quando ti viene chiesto

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[Guida alla risoluzione dei problemi](/support/troubleshooting).
