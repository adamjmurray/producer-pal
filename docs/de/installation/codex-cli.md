---
description:
  "Verbinde OpenAIs Codex CLI mit Ableton Live: Trag Producer Pal als MCP-Server
  in config.toml ein. Die ChatGPT App nutzt dieselbe Einrichtung."
sourceHash: "1ae9ef6498214476"
---

# Codex CLI {#codex-cli}

Nutze Producer Pal mit OpenAIs Coding-Assistenten für die Kommandozeile.

<!--@include: ../_partials/plan-usage-note.md-->

::: tip Lieber eine Desktop-App?

Die [ChatGPT App](./chatgpt-app), die jetzt auch Codex enthält, lässt sich mit
ihrer grafischen Oberfläche einfacher einrichten. Die CLI ist am besten für
Entwickler, die lieber im Terminal arbeiten. Beide nutzen dieselbe
MCP-Konfiguration (`~/.codex/config.toml`). Wenn du Producer Pal in einer davon
einrichtest, steht es also auch in der anderen zur Verfügung.

:::

Wenn du dich auf der Kommandozeile wohlfühlst und ein OpenAI-Abo hast, ist das
eine gute Wahl.

<!--@include: ../_partials/agent-skill-callout.md-->

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download) (für Codex nötig; Producer Pal
  selbst braucht nur 20+)
- [OpenAI Codex](https://github.com/openai/codex#quickstart) (erfordert ein
  OpenAI-Konto; ein kostenpflichtiges Abo wird empfohlen)

## Installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Codex konfigurieren {#_1-configure-codex}

Füge Producer Pal in `~/.codex/config.toml` zu den Einstellungen von Codex
hinzu:

<!--@include: ../_partials/mcp-option-npx.md-->

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
```

::: tip Du schreibst Skripte oder baust etwas auf Producer Pal auf?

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

::: tip Du brauchst nur einige der Tools?

Schränke die Tools ein, dann wird jede Unterhaltung kleiner:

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

### 2. Codex starten {#_2-start-codex}

Führe `codex` in einem leeren Ordner aus (damit es sich auf Producer Pal
konzentrieren kann statt aufs Programmieren)

### 3. Tools prüfen {#_3-verify-tools}

Führe `/mcp` in der Codex CLI aus, um zu prüfen, ob die Producer-Pal-Tools
verfügbar sind:

![Producer-Pal-Tools in der Codex CLI aufgelistet](/img/codex-tool-list.png)

### 4. Producer Pal verwenden {#_4-start-using-producer-pal}

Starte bei geöffnetem Live eine Unterhaltung mit „verbinde dich mit Ableton“.

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Codex CLI erfolgreich mit Producer Pal verbunden](/img/codex-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh im
[Leitfaden zur Fehlerbehebung](/support/troubleshooting) nach.
