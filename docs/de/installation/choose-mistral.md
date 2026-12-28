---
description:
  Nutze Mistral AI mit Ableton Live über Producer Pal. Vergleiche die
  integrierte Chat-Oberfläche, die Desktop-App Mistral Vibe, Mistral Vibe CLI
  und Mistral Vibe Web.
sourceHash: "861c6f98c7bd4543"
---

# Mistral mit Producer Pal nutzen {#using-mistral-with-producer-pal}

Modelle von Mistral AI funktionieren mit Producer Pal über die integrierte
Chat-Oberfläche, die Desktop-App Mistral Vibe, Mistral Vibe CLI oder Mistral
Vibe im Web.

## Optionen {#options}

| Option                                            | Ideal für             | Nachteile                                                                                  |
| ------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------ |
| [Integrierte Chat-Oberfläche](./api-keys#mistral) | Die meisten           | Braucht einen API-Schlüssel, native Integration.                                           |
| [Mistral Vibe](./mistral-vibe)                    | Fans von Desktop-Apps | Nur im Code-Tab. MCP-Server werden durch Bearbeiten einer Konfigurationsdatei hinzugefügt. |
| [Mistral Vibe CLI](./mistral-vibe-cli)            | Entwickler            | Läuft im Terminal, Open-Source-Agent für die Kommandozeile.                                |
| [Mistral Vibe Web](./mistral-vibe-web)            | Nur Browser           | Nicht empfohlen: braucht einen öffentlichen [Web-Tunnel](./remote-access#web-tunnels).     |

## Empfehlung {#recommendation}

Die **integrierte Chat-Oberfläche** mit einem Mistral-API-Schlüssel ist am
einfachsten. **Mistral Vibe** passt zu allen mit einem Mistral-Abo, die eine
Desktop-App wollen, und **Mistral Vibe CLI** ist besser für Entwickler, die
lieber im Terminal arbeiten. **Mistral Vibe Web** funktioniert auch, braucht
aber einen Web-Tunnel, der Live ins öffentliche Internet stellt.
