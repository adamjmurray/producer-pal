---
description:
  Collega qualsiasi client MCP ad Ableton Live con Producer Pal. Usa npx
  producer-pal, HTTP locale o un tunnel web. Include un esempio con Cline.
sourceHash: "f64bed152d4eea7f"
---

# Altri client MCP {#other-mcp-clients}

Producer Pal funziona con qualsiasi LLM che supporti il Model Context Protocol
(MCP).

Usa `npx producer-pal` per connetterti al server MCP di Producer Pal. Le sue
opzioni e variabili d'ambiente sono elencate nel
[riferimento di `npx producer-pal`](/guide/npx-cli).

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- Un'AI che supporti [MCP](https://modelcontextprotocol.io)
- [Node.js 20+](https://nodejs.org/en/download): serve solo se ti colleghi
  tramite `npx producer-pal` (Opzione A qui sotto); non serve per l'Opzione B o
  C

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configura la tua AI {#_1-configure-your-ai}

Configura la tua AI per connettersi a Producer Pal con uno dei
[metodi di connessione](#connection-methods) qui sotto.

### 2. Inizia a usare Producer Pal {#_2-start-using-producer-pal}

Con Live aperto, inizia una conversazione con "connettiti ad Ableton".

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Metodi di connessione {#connection-methods}

### Opzione A: MCP locale via stdio con npx (consigliata) {#option-a-local-mcp-via-stdio-with-npx-recommended}

Permette un ordine di avvio flessibile e la riconnessione automatica. Configura
l'MCP del tuo LLM per usare:

```bash
npx -y producer-pal@latest
```

Questa opzione richiede [Node.js 20+](https://nodejs.org/en/download).

::: details Usi un modello piccolo o locale?

Aggiungi l'opzione `--small-model-mode` per attivare la
[Small Model Mode](./bionic#_4-tune-it-for-your-model-recommended), che
semplifica l'interfaccia dei tool per gli LLM più piccoli. Vale solo per questo
client e non modifica il dispositivo:

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--small-model-mode"]
}
```

:::

::: details Ti servono solo alcuni dei tool?

Aggiungi `--tools` per tenere solo i tool che vuoi, oppure `--disable-tools` per
togliere quelli che non ti servono:

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
}
```

<!--@include: ../_partials/toolset-tip.md-->

:::

::: details Avanzato: attivare la Direct Live API

Aggiungi l'opzione `--live-api` per attivare il tool facoltativo
[Direct Live API](/features/tools#ppal-live-api) (`ppal-live-api`) solo per
questo client. Non modifica la scheda **Setup** del dispositivo né gli altri
client:

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--live-api"]
}
```

Non è consigliato come impostazione predefinita: i tool specializzati sono
ottimizzati per risultati affidabili, mentre la Live API grezza è di basso
livello e facile da usare in modo sbagliato. Usala per un controllo
personalizzato, per integrazioni o per il debug direttamente sul
[Live Object Model](https://docs.cycling74.com/apiref/lom/) quando i tool
standard non bastano. L'opzione _attiva_ soltanto il tool; non disattiva mai
un'impostazione che hai attivato sul dispositivo.

:::

::: details Avanzato: far ascoltare i tuoi campioni all'AI

Se la tua app passa l'audio MCP a un modello in grado di ascoltare, aggiungi
`--sample-audio`. L'AI potrà così chiedere il file sorgente di una clip audio.
Vedi [Audio dei campioni](/features/tools#sample-audio) per i limiti.

:::

### Opzione B: MCP locale via HTTP {#option-b-local-mcp-via-http}

Richiede che il dispositivo sia già in esecuzione in Live (installalo tu, vedi
sopra), senza riconnessione automatica. Usa l'URL:

```
http://localhost:3350/mcp
```

A volte per le connessioni HTTP serve un'impostazione aggiuntiva. Per esempio,
[Cline](https://cline.bot/) richiede che `"type": "streamableHttp"` sia
configurato insieme a `url` (vedi l'esempio qui sotto).

Potresti dover riavviare la tua app di AI o aggiornare i server MCP se hai
dimenticato di avviare prima Ableton Live con Producer Pal Max.

### Opzione C: MCP remoto tramite tunnel HTTP {#option-c-remote-mcp-via-http-tunnel}

Richiede che il dispositivo sia già in esecuzione in Live (installalo tu, vedi
sopra), senza riconnessione automatica. Per LLM ospitati nel cloud o per
l'accesso remoto:

1. Configura un [tunnel web](./remote-access#web-tunnels) (ad es. Cloudflare o
   Pinggy)
2. Configura il tuo LLM con l'URL pubblico + `/mcp`

## Esempio: configurare Cline {#example-configuring-cline}

[Cline](https://cline.bot/) è un plug-in di AI per IDE che può essere
configurato per usare Producer Pal nel suo file di configurazione
`cline_mcp_settings.json`:

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    },
    // OR use HTTP:
    "producer-pal-http": {
      "type": "streamableHttp",
      "url": "http://localhost:3350/mcp"
    }
  }
}
```

Una volta configurato Producer Pal, inizia una nuova chat con i tool di Producer
Pal attivi, scrivi "connettiti ad Ableton" o "connettiti ad Ableton con i tuoi
tool di Producer Pal" e consenti l'uso dei tool:

![Uso di Producer Pal con Cline](/img/cline-success.png)

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[guida alla risoluzione dei problemi](/support/troubleshooting).
