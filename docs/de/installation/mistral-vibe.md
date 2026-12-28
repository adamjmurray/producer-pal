---
description:
  Verbinde die Desktop-App Mistral Vibe (früher Le Chat) mit Ableton Live. Trag
  Producer Pal in ihre Konfigurationsdatei ein und chatte im Code-Tab.
sourceHash: "1cd520ab05c0b022"
---

# Mistral Vibe {#mistral-vibe}

Die Desktop-App von Mistral (früher Le Chat). Eigene MCP-Server fügst du hinzu,
indem du eine Konfigurationsdatei bearbeitest, statt ein Formular auszufüllen.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Nur im Code-Tab

Producer Pal funktioniert im Tab **Code**, nicht im Tab **Work**. Der Work-Tab
erreicht nur Server im öffentlichen Internet. Dafür braucht es einen
[Web-Tunnel](./mistral-vibe-web), und das ist nicht empfohlen.

:::

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Mistral Vibe](https://mistral.ai/products/vibe/) für macOS oder Windows
  (erfordert ein Mistral-Konto)

## Installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Producer Pal hinzufügen {#_1-add-producer-pal}

Öffne `config.toml` im Ordner `.vibe` in deinem Home-Ordner
(`~/.vibe/config.toml`) in einem Texteditor. Leg die Datei an, falls es sie noch
nicht gibt, und füge Producer Pal hinzu:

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

Speichere die Datei und starte Mistral Vibe neu.

::: tip Gemeinsam mit Mistral Vibe CLI

[Mistral Vibe CLI](./mistral-vibe-cli) liest dieselbe Datei und kann Producer
Pal mit einem einzigen Befehl darin eintragen.

:::

### 2. Producer Pal verwenden {#_2-start-using-producer-pal}

1. Öffne den Tab **Code** und starte eine neue Unterhaltung
2. Sag bei geöffnetem Live „verbinde dich mit Ableton“
3. Erlaube die Nutzung der Producer-Pal-Tools, wenn du gefragt wirst

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh dir die
[Anleitung zur Fehlerbehebung](/support/troubleshooting) an.
