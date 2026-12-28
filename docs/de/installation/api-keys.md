---
description:
  Nutze einen API-Schlüssel von Gemini, OpenAI, Anthropic oder Mistral mit
  Ableton Live. Hol ihn dir, trag ihn in Producer Pals eingebaute
  Chat-Oberfläche ein und zahl nach Verbrauch.
sourceHash: "1d5427f2c45099e4"
---

# API-Schlüssel {#api-keys}

Nutze einen Schlüssel direkt von einem KI-Unternehmen. Ein API-Schlüssel ist ein
passwortähnlicher Code, mit dem Producer Pal dein Konto nutzen kann, und das
Unternehmen berechnet dir, was du verbrauchst (siehe
[KI-Kosten und Ergebnisse](/support#ai-costs-and-results)). Du willst Modelle
von allen Unternehmen in einem Konto?
[Nutze stattdessen einen KI-Router](./ai-routers).

## Was du brauchst {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Das Max-for-Live-Gerät installieren {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Einen API-Schlüssel holen {#_2-get-an-api-key}

Wähle ein Unternehmen:

### Gemini {#gemini}

Kostenlose Nutzung, die Google anbietet, reicht in einer echten Session nicht
lange. Für regelmäßige Nutzung erreichst du Gemini über einen
[KI-Router](./ai-routers) oder nutzt [Google Antigravity](./antigravity) mit
einem Google-AI-Abo.

1. [Hol dir einen Gemini-API-Schlüssel](https://aistudio.google.com/apikey)
   (melde dich mit deinem Google-Konto an und klicke dann auf „Create API Key“)
2. Einstellungen für Schritt 3:
   - Provider: **Google**
   - Model: `gemini-4-neon`

### OpenAI {#openai}

Du brauchst ein [OpenAI-Entwicklerkonto](https://platform.openai.com) mit
aufgeladenem Guthaben. Ein ChatGPT-Abo deckt das nicht ab. Für einen festen
Monatspreis nutze stattdessen die [ChatGPT App](./chatgpt-app) oder die
[ChatGPT-Web-App](./chatgpt-web).

1. [Hol dir einen OpenAI-API-Schlüssel](https://platform.openai.com/api-keys)
2. Einstellungen für Schritt 3:
   - Provider: **OpenAI**
   - Model: z. B. `gpt-6.2-sol`

### Anthropic {#anthropic}

Claude-Modelle, direkt. Unter [Claude mit Producer Pal nutzen](./choose-claude)
findest du die anderen Wege, Claude zu nutzen.

1. [Hol dir einen Anthropic-API-Schlüssel](https://console.anthropic.com/settings/keys)
2. Einstellungen für Schritt 3:
   - Provider: **Anthropic**
   - Model: z. B. `claude-sonnet-5-5`

### Mistral {#mistral}

KI-Modelle aus Frankreich.

1. [Hol dir einen Mistral-API-Schlüssel](https://console.mistral.ai/home?workspace_dialog=apiKeys)
2. Einstellungen für Schritt 3:
   - Provider: **Mistral**
   - Model: z. B. `mistral-5-flash`

### Andere Dienste {#custom-providers}

Für Fortgeschrittene: jeder Dienst, der wie der von OpenAI funktioniert. Die
Adresse des Dienstes („URL“) findest du in seiner Dokumentation. Einstellungen
für Schritt 3:

- Provider: **Custom (OpenAI-compatible)**
- URL: die Adresse des Dienstes, z. B. `https://api.groq.com/openai/v1` für Groq
- Model: der Modellname, z. B. `llama-3.3-70b-versatile`

Ein Modellserver auf diesem Computer (eine URL, die mit `http://localhost` oder
`http://127.0.0.1` beginnt) funktioniert auch, selbst wenn er Webseiten die
Verbindung verweigert. Producer Pal leitet die Anfragen weiter, aber nur für
eine Chat-Oberfläche, die auf diesem Computer geöffnet ist.

## 3. Verbinden {#_3-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh im
[Leitfaden zur Fehlerbehebung](/support/troubleshooting) nach.
