---
description:
  Ableton Live mit KI steuern, direkt aus dem Terminal per Coding-Agent. Claude
  Code, Codex CLI, Antigravity CLI und Mistral Vibe CLI im Vergleich.
sourceHash: "e666c5dece8b486e"
---

# Coding-Agents für die Kommandozeile {#cli-coding-agents}

Für alle, die sich im Terminal wohlfühlen. Jede Anleitung unten richtet die CLI
als MCP-Client ein, meist über `npx producer-pal`.

Claude Code, Codex CLI und Antigravity CLI können stattdessen den portablen
[Agent Skill](/guide/skills) nutzen. Er steuert die [REST-API](/guide/rest-api),
du brauchst also überhaupt keine MCP-Konfiguration.

| CLI                                    | Anbieter  | Kosten                 | Hinweise        |
| -------------------------------------- | --------- | ---------------------- | --------------- |
| [Claude Code](./claude-code)           | Anthropic | Abo                    | Claude-Modelle  |
| [Codex CLI](./codex-cli)               | OpenAI    | Abo                    | GPT-Modelle     |
| [Antigravity CLI](./antigravity-cli)   | Google    | Abo empfohlen          | Gemini-Modelle  |
| [Mistral Vibe CLI](./mistral-vibe-cli) | Mistral   | Abo oder API-Schlüssel | Mistral-Modelle |

## Schnellstart {#quick-start}

Jede CLI führt intern denselben Befehl `npx producer-pal` aus, aber jedes Tool
hat sein eigenes Format für die MCP-Konfiguration: einen `mcp add`-Befehl, eine
TOML-Datei oder eine JSON-Datei, je nach Tool. Die genauen Schritte und die
Konfiguration für deine CLI findest du in den oben verlinkten Anleitungen, und
alle Flags und Umgebungsvariablen in der
[Referenz zu `npx producer-pal`](/guide/npx-cli).

## Oder ohne MCP {#or-skip-mcp}

Der [Agent Skill](/guide/skills) ist ein einziger Ordner, den du nach
`~/.claude/skills/`, `~/.codex/skills/` oder `~/.gemini/skills/` entpackst. Du
musst kein eigenes Konfigurationsformat pro CLI lernen. Der Agent ruft ein
kleines Node-Skript auf, das die [REST-API](/guide/rest-api) anspricht. So kann
er pro Anfrage seine eigene [Notation](/features/midi-notation) und seine
eigenen Tools wählen, während deine anderen Clients ihre behalten.
