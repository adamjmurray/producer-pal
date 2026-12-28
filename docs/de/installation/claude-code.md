---
description:
  Verbinde Claude Code mit Ableton Live. Füge Producer Pal mit einem einzigen
  claude mcp add-Befehl hinzu, prüfe, ob die Tools geladen sind, und mach Musik.
sourceHash: "2d4375a87ed4a065"
---

# Claude Code {#claude-code}

Nutze Producer Pal mit Anthropics Coding-Assistenten für die Kommandozeile.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/agent-skill-callout.md-->

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Claude Code](https://www.anthropic.com/claude-code) (erfordert ein
  Anthropic-Konto; ein bezahltes Abo wird empfohlen)

## Installationsschritte {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Claude Code konfigurieren {#_1-configure-claude-code}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

::: tip Willst du Producer Pal per Skript steuern oder darauf aufbauen?

<!--@include: ../_partials/scripting-tip-intro.md-->

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest --format json --notation midi-json
```

Das `--` trennt sie von den eigenen Optionen von `claude mcp add`.

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip Brauchst du nur einige der Tools?

Schränke die Tools ein, dann wird jede Unterhaltung kleiner:

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest --tools core,clip,track
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```bash
claude mcp add --transport http producer-pal http://localhost:3350/mcp
```

### 2. Claude Code starten {#_2-start-claude-code}

Führe `claude` in einem leeren Ordner aus (damit es sich auf Producer Pal statt
aufs Programmieren konzentrieren kann)

### 3. Tools prüfen {#_3-verify-tools}

Führe `/mcp` in Claude Code aus, um zu bestätigen, dass die Tools von Producer
Pal verfügbar sind:

![Producer-Pal-Tools in Claude Code aufgelistet](/img/claude-code-tool-list.png)

![Producer-Pal-Tools in Claude Code aufgelistet (Fortsetzung)](/img/claude-code-tool-list2.png)

### 4. Producer Pal verwenden {#_4-start-using-producer-pal}

Starte bei geöffnetem Live eine Unterhaltung mit „verbinde dich mit Ableton“.
Erlaube die Tools von Producer Pal, wenn Claude versucht, sie zu verwenden:

![Berechtigungsabfrage für Tools in Claude Code](/img/claude-code-permissions.png)

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Claude Code erfolgreich mit Producer Pal verbunden](/img/claude-code-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh dir den
[Leitfaden zur Fehlerbehebung](/support/troubleshooting) an.
