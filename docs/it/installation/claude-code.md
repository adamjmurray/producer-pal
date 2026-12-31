---
description:
  Collega Claude Code ad Ableton Live. Aggiungi Producer Pal con un solo comando
  claude mcp add, verifica che i tool siano caricati e inizia a fare musica.
sourceHash: "a6fb8244da02cf91"
---

# Claude Code {#claude-code}

Usa Producer Pal con l'assistente di programmazione da riga di comando di
Anthropic.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/agent-skill-callout.md-->

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Claude Code](https://www.anthropic.com/claude-code) (richiede un account
  Anthropic; è consigliato un abbonamento a pagamento)

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configura Claude Code {#_1-configure-claude-code}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

::: tip Scrivi script o sviluppi su Producer Pal?

<!--@include: ../_partials/scripting-tip-intro.md-->

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest --format json --notation midi-json
```

Il `--` le separa dalle opzioni proprie di `claude mcp add`.

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip Ti servono solo alcuni tool?

Riduci il set di tool e ogni conversazione diventa più piccola:

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest --tools core,clip,track
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```bash
claude mcp add --transport http producer-pal http://localhost:3350/mcp
```

### 2. Avvia Claude Code {#_2-start-claude-code}

Esegui `claude` in una cartella vuota (così può concentrarsi su Producer Pal
invece che sulla programmazione)

### 3. Verifica i tool {#_3-verify-tools}

Esegui `/mcp` in Claude Code per confermare che i tool di Producer Pal siano
disponibili:

![I tool di Producer Pal elencati in Claude Code](/img/claude-code-tool-list.png)

![I tool di Producer Pal elencati in Claude Code (continua)](/img/claude-code-tool-list2.png)

### 4. Inizia a usare Producer Pal {#_4-start-using-producer-pal}

Con Live aperto, inizia una conversazione con "connettiti ad Ableton". Consenti
i tool di Producer Pal quando Claude prova a usarli:

![Richiesta di autorizzazione dei tool in Claude Code](/img/claude-code-permissions.png)

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Claude Code connesso correttamente a Producer Pal](/img/claude-code-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[Guida alla risoluzione dei problemi](/support/troubleshooting).
