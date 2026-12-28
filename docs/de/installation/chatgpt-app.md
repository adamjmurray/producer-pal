---
description:
  Verbinde die ChatGPT-Desktop-App (früher die Codex-App) mit Ableton Live.
  Installiere das Producer-Pal-Plug-in im Codex-Modus und starte eine
  Unterhaltung.
sourceHash: "d81f66112c89d40d"
---

# ChatGPT-App {#chatgpt-app}

Mit der ChatGPT-Desktop-App von OpenAI nutzt du Producer Pal ganz einfach mit
einem OpenAI-Konto.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Codex-Modus verwenden, nicht ChatGPT

Producer Pal funktioniert nur im **Codex**-Modus der App. MCP-Server werden auf
der Codex-Seite eingerichtet, und aus ChatGPT (Chat oder Work) sind die Tools
nicht erreichbar. Wechsle über das Modus-Dropdown oben in der Seitenleiste:

<img src="/img/chatgpt-app-codex-mode.png" alt="Wechsel in den Codex-Modus" width="300"/>

:::

::: info Früher die Codex-App

Im Juli 2026 hat OpenAI die Codex-App in die ChatGPT-Desktop-App integriert, die
jetzt ChatGPT (Chat und Work) und Codex in einer App vereint. Wenn du die
Codex-App installiert hattest, wurde sie zu dieser App aktualisiert, und deine
Projekte und Einstellungen sind erhalten geblieben.

Die ältere ChatGPT-Desktop-App heißt jetzt „ChatGPT Classic“. Die Einrichtung
dort ist ähnlich, wird aber offiziell nicht mehr unterstützt. Empfohlen wird die
neue App.

:::

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download) (von Codex benötigt; Producer
  Pal selbst braucht nur 20+)
- [ChatGPT-Desktop-App](https://chatgpt.com/download) (erfordert ein
  OpenAI-Konto): Nimm den Haupt-Download-Button. Dieselbe Seite bietet auch
  **ChatGPT Classic** an, das ist die ältere App, nicht diese.
- Ein kostenpflichtiger ChatGPT-Plan wird empfohlen

## Installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Das Producer-Pal-Plug-in installieren {#_1-install-the-producer-pal-plugin}

1. Lade
   <a href="/downloads/producer-pal-codex.zip" download>producer-pal-codex.zip</a>
   herunter und entpacke es nicht.
2. Öffne im **Codex**-Modus **Plugins** und wähle **Upload plugin archive**.
3. Wähle die ZIP-Datei aus und bestätige die Installation.

Das Plug-in führt `npx -y producer-pal@latest` aus und verbindet sich neu, wenn
Live neu startet. Wenn du Producer Pal bereits als eigenen MCP-Server
hinzugefügt hast, entferne diesen Eintrag, bevor du das Plug-in verwendest. Ein
deaktivierter Eintrag mit demselben Servernamen überschreibt den Server des
Plug-ins.

::: details Manuelle Einrichtung, falls das Hochladen des Archivs nicht verfügbar ist

Gehe in der ChatGPT-App zu Settings &rarr; Plugins &rarr; MCPs und klicke auf „+
Add server“:

<img src="/img/chatgpt-app-mcp-server-settings.png" alt="Einstellungsseite für MCP-Server in der ChatGPT-App" width="650"/><br>

<!--@include: ../_partials/mcp-option-npx.md-->

Setze **Type** auf **STDIO** und trage ein:

- **Name:** `Producer Pal`
- **Command to launch:** `npx`
- **Arguments:** `-y` und `producer-pal@latest` als getrennte Einträge (klicke
  für jeden auf „+ Add argument“)

<img src="/img/chatgpt-app-add-mcp-stdio.png" alt="STDIO-MCP-Konfiguration für Producer Pal" width="650"/><br>

<!--@include: ../_partials/mcp-option-http.md-->

Setze **Type** auf **Streamable HTTP** und trage ein:

- **Name:** `Producer Pal`
- **URL:** `http://localhost:3350/mcp`

<img src="/img/chatgpt-app-add-mcp-http.png" alt="Streamable-HTTP-MCP-Konfiguration für Producer Pal" width="650"/>

Speichere den Server und wähle dann **Restart**, damit ChatGPT ihn übernimmt.

**Gemeinsam mit Codex CLI**

Die Desktop-App, [Codex CLI](./codex-cli) und die Codex-IDE-Erweiterung teilen
sich dieselbe MCP-Konfiguration (`~/.codex/config.toml`). Fügst du Producer Pal
an einer Stelle hinzu, ist es also auch in den anderen verfügbar.

:::

### 2. Eine Unterhaltung starten {#_2-start-a-conversation}

Prüfe, ob im Modus-Dropdown oben in der Seitenleiste **Codex** steht.

Codex arbeitet in einem Projekt, das du über **Choose project** oberhalb des
Eingabefelds auswählst. Für Producer-Pal-Sitzungen empfiehlt sich ein leerer
Ordner (im Screenshot als **Producer Pal** zu sehen). Du kannst gern
Referenzdokumente hineinlegen, etwa gängige Workflow-Anweisungen oder Details zu
deinem bevorzugten Musikstil und deinen Produktionstechniken.

Starte bei geöffnetem Live eine Unterhaltung mit „verbinde dich mit Ableton“:

<img src="/img/chatgpt-app-conversation-start.png" alt="Eine Unterhaltung in der ChatGPT-App starten" width="600"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

### 3. Die Verbindung prüfen {#_3-verify-connection}

Du solltest eine erfolgreiche Verbindung zu Ableton Live sehen:

<img src="/img/chatgpt-app-connected.png" alt="ChatGPT-App erfolgreich mit Producer Pal verbunden" width="600"/>

Du kannst auch `/mcp` ins Eingabefeld tippen, um die verbundenen MCP-Server zu
sehen.

<!--@include: ../_partials/check-it-works.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh dir die
[Anleitung zur Fehlerbehebung](/support/troubleshooting) an.
