---
description:
  Verbinde die ChatGPT-Desktop-App (früher die Codex-App) mit Ableton Live.
  Installiere das Producer-Pal-Plug-in im Codex-Modus und starte eine
  Unterhaltung.
sourceHash: "70587de59ba68560"
---

# ChatGPT-App {#chatgpt-app}

Mit der ChatGPT-Desktop-App von OpenAI nutzt du Producer Pal ganz einfach mit
einem OpenAI-Konto.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Codex-Modus verwenden, nicht ChatGPT

Producer Pal funktioniert nur im **Codex**-Modus der App. MCP-Server werden auf
der Codex-Seite eingerichtet, und aus dem ChatGPT-Modus sind die Tools nicht
erreichbar. Wechsle über das Modus-Dropdown oben in der Seitenleiste:

<img src="/img/chatgpt-app-codex-mode.png" alt="Wechsel in den Codex-Modus" width="300"/>

:::

::: info Früher die Codex-App

Im Juli 2026 hat OpenAI die Codex-App in die ChatGPT-Desktop-App integriert, die
jetzt ChatGPT und Codex in einer App vereint. Wenn du die Codex-App installiert
hattest, wurde sie zu dieser App aktualisiert, und deine Projekte und
Einstellungen sind erhalten geblieben.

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

Wenn du Producer Pal schon früher als eigenen MCP-Server hinzugefügt hast,
entferne diesen Eintrag zuerst. Sonst wird jedes Tool doppelt aufgeführt, was
den Kontext der KI verschwendet, und ein deaktivierter alter Eintrag kann den
Server des Plug-ins abschalten.

1. Lade
   <a href="/downloads/producer-pal-codex.zip" download>producer-pal-codex.zip</a>
   herunter und entpacke es nicht.
2. Klicke im **Codex**-Modus in der linken Seitenleiste auf **Plugins** und
   wähle **Add** &rarr; **Upload plugin archive**. Nimm die Seitenleiste, nicht
   Settings &rarr; Plugins, denn dort gibt es keine Upload-Option:

   <img src="/img/chatgpt-app-plugin-upload-menu.png" alt="Upload plugin archive im Add-Menü unter Plugins" width="500"/>

3. Zieh die ZIP-Datei hinein oder wähle sie mit **Choose file** aus, und klicke
   auf **Add plugin**.
4. Klicke auf der Seite des Producer-Pal-Plug-ins oben rechts auf **Connect**.
   Die Verbindung sollte ohne Fehler zustande kommen:

   <img src="/img/chatgpt-app-plugin-connect.png" alt="Die Seite des Producer-Pal-Plug-ins mit dem Connect-Button" width="650"/>

Das Plug-in führt `npx -y producer-pal@latest` aus und verbindet sich neu, wenn
Live neu startet.

::: details Manuelle Einrichtung, falls das Hochladen des Archivs nicht verfügbar ist

Gehe in der ChatGPT-App zu Settings &rarr; Plugins und wähle **Add** &rarr;
**Add MCP server**. Nimm hier Settings, nicht Plugins &rarr; Add &rarr; Add
custom MCP server in der Seitenleiste, denn das nimmt nur eine URL an:

<img src="/img/chatgpt-app-mcp-server-settings.png" alt="Add MCP server im Add-Menü unter Settings, Plugins" width="650"/><br>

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

Starte bei geöffnetem Live die Unterhaltung auf eine von zwei Arten:

- Klicke auf der Seite des Producer-Pal-Plug-ins auf **Connect to Ableton
  Live**. Ein neuer Chat öffnet sich, und die Nachricht ist bereit zum Senden.
- Oder starte einen neuen Chat, klicke im Eingabefeld auf **+**, wähle unter
  Plugins **Producer Pal** und sag „verbinde dich mit Ableton“:

  <img src="/img/chatgpt-app-plugin-add-to-chat.png" alt="Das Producer-Pal-Plug-in zu einem neuen Chat hinzufügen" width="650"/>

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
