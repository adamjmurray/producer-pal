---
description:
  Verbinde Googles Antigravity CLI mit Ableton Live. Füge Producer Pal mit einem
  Befehl als MCP-Server hinzu und arbeite im Terminal an deinem Live-Set.
sourceHash: "7de1f550a8eae94b"
---

# Antigravity CLI {#antigravity-cli}

Nutze Producer Pal mit Googles Coding-Assistenten für die Kommandozeile.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Am besten mit einem Abo

Antigravity CLI funktioniert am besten mit einem
[Google-AI-Pro-Abo](https://one.google.com/about/google-ai-plans/). Ohne Abo
stößt du schnell an Googles Nutzungslimits. Als Alternative für die
Kommandozeile kommt [Claude Code](./claude-code) infrage.

:::

Wenn du dich auf der Kommandozeile wohlfühlst, ist das eine Möglichkeit,
Producer Pal zu nutzen. Infrage kommen auch [Google Antigravity](./antigravity),
Googles Desktop-App für Agents, oder Gemini in Producer Pals
[eingebauter Chat-Oberfläche](./api-keys#gemini) (wahrscheinlich aber über
OpenRouter, wie auf jener Seite beschrieben).

<!--@include: ../_partials/agent-skill-callout.md-->

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Antigravity CLI](https://antigravity.google/download#antigravity-cli)
  (erfordert ein Google-Konto)

## Installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Antigravity CLI als Ableton MCP-Client einrichten {#_1-configure-antigravity-cli}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

::: tip Du schreibst Skripte oder entwickelst mit Producer Pal?

<!--@include: ../_partials/scripting-tip-intro.md-->

```bash
agy mcp add producer-pal npx -y producer-pal@latest --format json --notation midi-json
```

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip Du brauchst nur einige der Tools?

Schränke die Tools ein, dann wird jede Unterhaltung kleiner:

```bash
agy mcp add producer-pal npx -y producer-pal@latest --tools core,clip,track
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```bash
agy mcp add producer-pal http://localhost:3350/mcp
```

Damit wird Producer Pal in `~/.gemini/config/mcp_config.json` gespeichert. Die
App [Google Antigravity](./antigravity) liest dieselbe Datei, so richtest du
beide ein.

::: details Nutzt du noch die veraltete Gemini CLI?

Füge Producer Pal von Hand in `~/.gemini/settings.json` ein:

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

Für die HTTP-Option ersetzt du `command` und `args` durch
`"httpUrl": "http://localhost:3350/mcp"`.

:::

### 2. Antigravity CLI starten {#_2-start-antigravity-cli}

Führe `agy` in einem leeren Ordner aus (damit es sich auf Producer Pal statt
aufs Programmieren konzentrieren kann)

### 3. Tools prüfen {#_3-verify-tools}

Führe `/mcp` in der Antigravity CLI aus, um zu prüfen, ob der
Producer-Pal-Server verbunden ist.

### 4. Producer Pal nutzen {#_4-start-using-producer-pal}

Öffne Live und beginne eine Unterhaltung mit „verbinde dich mit Ableton“.
Erlaube die Tools von Producer Pal, wenn Antigravity sie verwenden will.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh dir die
[Anleitung zur Fehlerbehebung](/support/troubleshooting) an.
