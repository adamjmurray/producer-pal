---
title: Installationsanleitung
description:
  So installierst du Producer Pal, den Ableton MCP-Server, der KI in Ableton
  Live bringt. Anleitungen für Claude, Gemini, ChatGPT, Ollama und mehr.
sourceHash: "0eca0d65745600ce"
---

# Installationsanleitung {#installation-guide}

Producer Pal ist ein kostenloser Open-Source-Ableton-MCP-Server, der KI in
Ableton Live bringt. Er funktioniert mit vielen KI-Anbietern: Nimm den, der dir
am liebsten ist.

::: tip Voraussetzungen

**Voraussetzung:** [Ableton Live 12.3+](https://www.ableton.com/live/) mit
[Max for Live](https://www.ableton.com/live/max-for-live/). Empfohlen ist Live
12.4 oder neuer, denn einige Funktionen laufen nicht mit älteren Versionen von
Live. Nutze die mit Live gelieferte Version von Max oder sorge dafür, dass dein
eigenständiges Max auf dem neuesten Stand ist.

:::

Du aktualisierst von einer früheren Version? Sieh dir die
[Anleitung zum Aktualisieren](./installation/upgrading) an.

## Schritt 1: Wähle deine KI {#choose-how-you-want-to-use-it}

Producer Pal ist kostenlos. Die KI, mit der es spricht, ist es nicht, außer du
nutzt ein lokales Modell: Ihr Anbieter berechnet die Nutzung, auch für Fehler
und Ergebnisse, die du nicht behältst. Die Ergebnisse hängen von Modell und
Aufgabe ab und sind nicht garantiert. Siehe
[KI-Kosten und Ergebnisse](/support#ai-costs-and-results).

Es gibt drei Wege zu einer KI:

| Option                                                                 | Kosten                            | Am besten für                              | Der Haken                                               |
| ---------------------------------------------------------------------- | --------------------------------- | ------------------------------------------ | ------------------------------------------------------- |
| [1. Dein KI-Abo](#option-1-use-your-subscription)                      | Zählt zu den Limits deines Tarifs | Alle, die schon für eine KI zahlen         | Du nutzt die Modelle und die App dieser Firma           |
| [2. API-Schlüssel mit Abrechnung nach Nutzung](#option-2-use-api-keys) | Du zahlst, was du nutzt           | Viele verschiedene KI-Modelle ausprobieren | Kostet mehr als ein Abo                                 |
| [3. Ein lokales Modell](#option-3-use-a-local-model)                   | Kostenlos                         | Privatsphäre, offline, volle Kontrolle     | Braucht einen starken Computer; langsamer, weniger klug |

Unsicher? Wenn du schon ein KI-Abo hast, nutze es.

### Option 1: Nutze dein KI-Abo {#option-1-use-your-subscription}

**Empfohlen, wenn du schon für Claude, ChatGPT, Gemini oder Mistral zahlst.** Du
fügst Producer Pal zu der App hinzu, die du schon hast, und die Nutzung zählt zu
den Limits deines Tarifs.

#### Desktop-Apps {#desktop-apps}

Der einfachste Weg: Du chattest, die KI arbeitet in Live. Claude Desktop und die
ChatGPT App sind am leichtesten einzurichten.

- **[Claude Desktop](./installation/claude-desktop)**: Anthropic. Wird als
  Erweiterung installiert.
- **[ChatGPT App](./installation/chatgpt-app)**: OpenAI, mit integriertem Codex.
  Wird als Plug-in installiert.
- **[Google Antigravity](./installation/antigravity)**: Googles Agenten-App für
  Gemini
- **[Mistral Vibe](./installation/mistral-vibe)**: Mistral

#### Coding-Agents für die Kommandozeile {#command-line}

Der mächtigste Weg, wenn du mit dem Terminal vertraut bist. Ein Coding-Agent
kann Skripte schreiben, die lange Abfolgen von Producer-Pal-Schritten ausführen,
und es mit deinen anderen Tools kombinieren. Beispiele findest du bei den
[Begleit-Skills](/guide/skills#companion-skills).

- **[Claude Code](./installation/claude-code)**: Anthropic
- **[Codex CLI](./installation/codex-cli)**: OpenAI. Du arbeitest nicht im
  Terminal? Nimm die [ChatGPT App](./installation/chatgpt-app).
- **[Antigravity CLI](./installation/antigravity-cli)**: Google
- **[Mistral Vibe CLI](./installation/mistral-vibe-cli)**: Mistral

Claude Code, Codex CLI und Antigravity CLI können statt MCP auch den portablen
**[Agent Skill](/guide/skills)** nutzen: ein Ordner, den du in das
Skills-Verzeichnis des Agenten legst. (Wenn du den Agent Skill nutzt, folge
unten [Weg B](#path-b-device-first).)

### Option 2: Nutze API-Schlüssel mit Abrechnung nach Nutzung {#option-2-use-api-keys}

Kein Abo, oder du willst andere KI-Modelle ausprobieren? Hol dir einen
API-Schlüssel, lade etwas Guthaben auf und chatte im
[integrierten Chatfenster](/guide/chat-ui) von Producer Pal. Du zahlst, was du
nutzt, und das kostet meist mehr als ein Abo.

- **[KI-Router](./installation/ai-routers)** (empfohlen): ein Konto, fast jedes
  KI-Modell jeder Firma. Der beste Weg zum Experimentieren.
- **[API-Schlüssel der Anbieter](./installation/api-keys)**: ein Schlüssel
  direkt von Google, OpenAI, Anthropic oder Mistral.

### Option 3: Nutze ein lokales Modell {#option-3-use-a-local-model}

Lass die KI auf deinem eigenen Computer laufen: kostenlos, privat, offline und
nach niemandes Regeln außer deinen. Aber sie braucht einen starken Computer, ist
langsamer und funktioniert nicht so gut wie die kostenpflichtigen Optionen.
[Prüfe, ob dein Computer stark genug ist](./installation/choose-local).

- **[Lokale KI in der integrierten Chat-Oberfläche](./installation/local-ai)**:
  Unsloth (empfohlen), Ollama oder Bionic / LM Studio führt das Modell aus, und
  du chattest im Chatfenster von Producer Pal.
- **[Unsloth](./installation/unsloth)** oder
  **[Bionic / LM Studio](./installation/bionic)**: eine Desktop-App, die das
  Modell ausführt und ein eigenes Chatfenster hat.

### Etwas anderes? {#something-else}

- **[Andere MCP-Clients](./installation/other-mcp)**: Verbinde jede
  MCP-kompatible App mit
  [`npx producer-pal`](https://www.npmjs.com/package/producer-pal).
- **[REST-API](/guide/rest-api)**: Lass die KI weg und steuere Live mit deinen
  eigenen Skripten. Du brauchst nur das Gerät; das Remote Script ergänzt
  Rückgängig und mehr.
- **[Nach Anbieter wählen](./installation/choose-by-provider)**: alle Optionen
  für eine KI-Firma auf einer Seite.

## Schritt 2: Folge deinem Weg {#set-it-up}

Die Anleitung, die du gewählt hast, enthält jeden Schritt. Hier der Überblick:
Die Einrichtung folgt je nach App einem von zwei Wegen.

<div class="install-paths" role="group" aria-label="Die zwei Wege der Einrichtung">
  <div class="install-paths-pick">Wähle deine KI</div>
  <div class="install-paths-split" aria-hidden="true"></div>
  <div class="install-paths-grid">
    <div class="install-path install-path-ai">
      <h3 class="install-path-title">Weg A: Die KI richtet es ein</h3>
      <p class="install-path-apps">Claude Desktop, ChatGPT App, Google Antigravity, Mistral Vibe, Claude Code, Codex CLI, Antigravity CLI, Mistral Vibe CLI, Unsloth, Bionic / LM Studio, andere MCP-Clients</p>
      <ol class="install-path-steps">
        <li>Füge Producer Pal zu deiner App hinzu</li>
        <li>Öffne Live und sag „verbinde dich mit Ableton“</li>
        <li>Starte Live neu und richte Producer Pal als Bedienoberfläche ein</li>
        <li>Sag der KI, dass du fertig bist; sie fragt, bevor sie das Gerät hinzufügt</li>
      </ol>
    </div>
    <div class="install-path install-path-device">
      <h3 class="install-path-title">Weg B: Zuerst das Gerät</h3>
      <p class="install-path-apps">Integrierte Chat-Oberfläche, der Agent Skill, die REST-API, andere HTTP-Clients</p>
      <ol class="install-path-steps">
        <li>Lade das Gerät herunter</li>
        <li>Speichere es in deiner User Library</li>
        <li>Zieh es auf eine MIDI-Spur</li>
        <li>Klicke auf „Finish installation…“ und installiere das Remote Script</li>
        <li>Starte Live neu und richte Producer Pal als Bedienoberfläche ein</li>
        <li>Verbinde deine App nach ihrer Anleitung und sag dann „verbinde dich mit Ableton“</li>
      </ol>
    </div>
  </div>
</div>

Beide Wege enden mit einer Einstellung in Live. Das Remote Script belegt einen
freien Platz für eine Bedienoberfläche und kein MIDI, sodass deine anderen
Controller weiter funktionieren. Im
[Small-Model-Modus](/features#small-model-mode) nutze Weg B.

### Weg B: Zuerst das Gerät {#path-b-device-first}

Für den Agent Skill, Web-Apps, die REST-API und andere HTTP-Clients.

Du nutzt die integrierte Chat-Oberfläche? Überspringe diesen Abschnitt: Die
Anleitungen [Lokale KI](./installation/local-ai),
[KI-Router](./installation/ai-routers) und
[API-Schlüssel](./installation/api-keys) enthalten diese Schritte.

#### Installiere das Gerät {#install-the-device}

1. Lade das Max-for-Live-Gerät herunter:

<!--@include: ./_partials/download-device.md-->

2. <!--@include: ./_partials/save-device.md-->

3. <!--@include: ./_partials/add-device.md-->

#### Schließe die Installation ab {#finish-the-installation}

4. Klicke auf dem Gerät auf **Finish installation…** (oder auf **Open Chat UI**,
   dann **Settings → Installation**). Das öffnet diesen Tab:

   <img src="/img/producer-pal-chat-settings-installation.png" alt="Der Installation-Tab mit dem Gerät in der User Library und dem noch nicht installierten Remote Script" width="500"/>

5. Klicke neben Control Surface remote script auf **Install**.
6. <!--@include: ./_partials/control-surface.md-->
7. Verbinde deine App nach ihrer Anleitung aus Schritt 1 und sag dann
   **„verbinde dich mit Ableton“**.

Das Remote Script ergänzt Clip-Automation, Rückgängig und Wiederholen sowie das
Laden von Plug-ins und Max-for-Live-Geräten. Die Kopie in der User Library hält
das Gerät in all deinen Projekten aktuell. Details, Aktualisieren und
Fehlerbehebung: [Remote Script](/guide/remote-script).

## Weitere Ressourcen {#additional-resources}

- **[Aktualisieren](./installation/upgrading)** - So aktualisierst du auf eine
  neue Version
- **[Weitere Optionen](./installation/advanced)** - Andere MCP-Clients und
  Fernzugriff (Web-Chat über einen Web-Tunnel wird nicht empfohlen)
- **[Fehlerbehebung](/support/troubleshooting)** - Häufige Probleme und Lösungen
