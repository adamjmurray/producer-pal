---
description:
  Controlla Ableton Live con l'AI dal terminale tramite un agente di
  programmazione. Confronta Claude Code, Codex CLI, Antigravity CLI e Mistral
  Vibe CLI.
sourceHash: "b90f21ad33b51dae"
---

# Agenti di programmazione da riga di comando {#cli-coding-agents}

Per chi si trova a suo agio con il terminale. Ogni guida qui sotto configura la
CLI come client MCP, di solito tramite `npx producer-pal`.

Claude Code, Codex CLI e Antigravity CLI possono invece usare la
[skill per agenti](/guide/skills) portabile: si appoggia
all'[API REST](/guide/rest-api), quindi non serve alcuna configurazione MCP.

| CLI                                    | Provider  | Costo                    | Note            |
| -------------------------------------- | --------- | ------------------------ | --------------- |
| [Claude Code](./claude-code)           | Anthropic | Abbonamento              | Modelli Claude  |
| [Codex CLI](./codex-cli)               | OpenAI    | Abbonamento              | Modelli GPT     |
| [Antigravity CLI](./antigravity-cli)   | Google    | Abbonamento consigliato  | Modelli Gemini  |
| [Mistral Vibe CLI](./mistral-vibe-cli) | Mistral   | Abbonamento o chiave API | Modelli Mistral |

## Avvio rapido {#quick-start}

Ogni CLI esegue dietro le quinte lo stesso comando `npx producer-pal`, ma ogni
tool ha il proprio formato di configurazione MCP: un comando `mcp add`, un file
TOML o un file JSON, a seconda del tool. Consulta le singole guide linkate qui
sopra per i passaggi esatti e la configurazione della tua CLI, e il
[riferimento di `npx producer-pal`](/guide/npx-cli) per tutti i flag e le
variabili d'ambiente che accetta.

## Oppure fai a meno di MCP {#or-skip-mcp}

La [skill per agenti](/guide/skills) è un'unica cartella da estrarre in
`~/.claude/skills/`, `~/.codex/skills/` o `~/.gemini/skills/`, senza nessun
formato di configurazione da imparare per ogni CLI. L'agente lancia un piccolo
script Node che chiama l'[API REST](/guide/rest-api), così può scegliere la
propria [notazione](/features/midi-notation) e il proprio set di tool a ogni
richiesta, mentre gli altri tuoi client mantengono i loro.
