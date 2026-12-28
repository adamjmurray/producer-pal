---
description:
  Verbinde Mistral Vibe CLI, den Open-Source-Coding-Assistenten von Mistral, mit
  Ableton Live. Füge Producer Pal mit einem einzigen vibe mcp add-Befehl hinzu.
sourceHash: "0508acb18e05b7a9"
---

# Mistral Vibe CLI {#mistral-vibe-cli}

Nutze Producer Pal mit dem Open-Source-Coding-Assistenten von Mistral für die
Kommandozeile.

Die Nutzung zählt zu den Limits deines Abos oder wird über deinen API-Schlüssel
abgerechnet. Siehe [KI-Kosten und Ergebnisse](/support#ai-costs-and-results).

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Mistral Vibe CLI](https://github.com/mistralai/mistral-vibe#readme),
  angemeldet mit deinem Mistral-Konto oder einem API-Schlüssel

## Installationsschritte {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Mistral Vibe CLI konfigurieren {#_1-configure-mistral-vibe-cli}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
vibe mcp add producer-pal --transport stdio --command npx --arg=-y --arg=producer-pal@latest
```

::: tip Gemeinsam mit der Mistral-Vibe-App

Die Desktop-App [Mistral Vibe](./mistral-vibe) liest dieselbe Konfiguration,
damit richtest du also beide ein.

:::

<!--@include: ../_partials/mcp-option-http.md-->

Füge das in deine Vibe-Konfigurationsdatei (`~/.vibe/config.toml`) ein.
Bearbeite für diese Option die Datei: `vibe mcp add` mit einer URL erwartet
einen Server, der eine Anmeldung verlangt.

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "streamable-http"
url = "http://localhost:3350/mcp"
```

### 2. Producer Pal verwenden {#_2-start-using-producer-pal}

1. Starte `vibe` in einem leeren Ordner (damit es sich auf Producer Pal statt
   aufs Programmieren konzentrieren kann)
2. Starte bei geöffnetem Live eine Unterhaltung mit „verbinde dich mit Ableton“
3. Erlaube die Nutzung der Producer-Pal-Tools, wenn du gefragt wirst

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh dir die
[Anleitung zur Fehlerbehebung](/support/troubleshooting) an.
