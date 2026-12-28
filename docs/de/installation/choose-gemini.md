---
description:
  "Wie du Google Gemini mit Ableton Live und Producer Pal nutzt. Vergleich:
  integrierte Chat-Oberfläche, Google Antigravity und Antigravity CLI, mit
  Modelltipps."
sourceHash: "d75de7a4df76b11c"
---

# Gemini mit Producer Pal nutzen {#using-gemini-with-producer-pal}

Die Gemini-Modelle von Google lassen sich auf mehreren Wegen gut mit Producer
Pal verbinden.

## Optionen {#options}

| Option                                           | Ideal für                   | Vor- und Nachteile                                                                         |
| ------------------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------ |
| [Integrierte Chat-Oberfläche](./api-keys#gemini) | Einen schnellen ersten Test | Einfache Einrichtung. Regelmäßige Nutzung braucht Abrechnung oder einen KI-Router.         |
| [Google Antigravity](./antigravity)              | Fans von Desktop-Apps       | Die Agent-App von Google. MCP-Server werden durch Bearbeiten einer JSON-Datei hinzugefügt. |
| [Antigravity CLI](./antigravity-cli)             | Entwickler                  | Läuft im Terminal. Ein Google-AI-Abo erhöht die Limits der CLI.                            |

Antigravity CLI kann statt MCP auch den portablen [Agent Skill](/guide/skills)
nutzen.

## Empfehlung {#recommendation}

**Die integrierte Chat-Oberfläche mit Gemini** ist der schnellste Weg, es
auszuprobieren. Hol dir zum Start einen
[API-Schlüssel](https://aistudio.google.com/apikey). Kostenlose Nutzung, die
Google anbietet, reicht in einer echten Session nicht lange. Für regelmäßige
Nutzung greifst du deshalb besser über einen
[KI-Router](./ai-routers#openrouter) auf Gemini zu.

## Hinweise zu Modellen {#model-notes}

- Gemini 4 Neon empfohlen
- Für regelmäßige Nutzung:
  - [OpenRouter](./ai-routers#openrouter) mit Gemini: die einfachste
    kostenpflichtige Option
  - [Google Antigravity](./antigravity) oder
    [Antigravity CLI](./antigravity-cli) mit einem Google-AI-Abo: höhere Limits
    ohne Einrichtung einer API-Abrechnung
