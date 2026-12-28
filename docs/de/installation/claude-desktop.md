---
description:
  Verbinde Claude Desktop mit Ableton Live. Lade die Producer-Pal-Erweiterung
  herunter, installiere sie, und Claude kann das Max-for-Live-Gerät für dich
  einrichten.
sourceHash: "3fcf9bdbd4f4daf9"
---

# Installation in Claude Desktop {#claude-desktop-installation}

Die Claude Desktop App von Anthropic ist ein einfacher Weg, Producer Pal mit
einem Claude-Konto zu nutzen.

<!--@include: ../_partials/plan-usage-note.md-->

## Voraussetzungen {#requirements}

<div class="download-band download-band-compact download-band-dual">
  <p class="download-subtitle">Hol dir die Erweiterung und folge dann den Schritten unten. Claude kann das Gerät für dich installieren.</p>
  <div class="download-actions">
    <a class="download-btn download-btn-primary" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
      <span class="download-btn-label">Claude-Desktop-Erweiterung</span>
      <span class="download-btn-sub">Producer_Pal.mcpb: für Claude Desktop</span>
    </a>
    <a class="download-btn" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
      <span class="download-btn-label">Max-for-Live-Gerät (optional)</span>
      <span class="download-btn-sub">Producer_Pal.amxd: um es selbst zu installieren</span>
    </a>
  </div>
</div>

<!--@include: ../_partials/live-version.md-->

- [Claude Desktop](https://claude.ai/download) (erfordert ein Anthropic-Konto)

## Installationsschritte {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Claude-Desktop-Erweiterung herunterladen {#_1-download-the-claude-desktop-extension}

Lade die
[Producer-Pal-Erweiterung für Claude Desktop (`Producer_Pal.mcpb`)](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)
herunter.

### 2. Erweiterung in Claude Desktop installieren {#_2-install-the-extension-in-claude-desktop}

Geh in Claude Desktop zu Settings → Desktop app, scrolle nach unten zu
**Extensions** und klicke auf „Manage“:

![Extensions in den Einstellungen von Claude Desktop](/img/claude-desktop-extensions-setting.png)

Zieh dann `Producer_Pal.mcpb` per Drag-and-drop in den Extensions-Bildschirm:

![In Claude Desktop installieren](/img/install-in-claude.png)

### 3. Installation abschließen {#_3-complete-the-installation}

Vergiss nicht, auf „Install“ zu klicken und die Installation in Claude Desktop
abzuschließen:

![In Claude Desktop installieren, Teil 2](/img/install-in-claude-2.png)

**Zur Sicherheitswarnung:** Anthropic zeigt diese Warnung bei allen
Erweiterungen als allgemeine Sicherheitsmaßnahme an. Producer Pal ist Open
Source, und du kannst den gesamten Code vor der Installation auf
[GitHub](https://github.com/adamjmurray/producer-pal) prüfen.

Andere Verbindungswege umgehen diese Warnung, sind aber nicht sicherer, denn
Producer Pal führt so oder so dieselbe Software in Live aus. Diese Erweiterung
bietet außerdem einige Annehmlichkeiten: Sie kann reagieren, wenn Live nicht
läuft, das [Remote Script](/guide/remote-script) und das Max-for-Live-Gerät für
dich installieren und das Gerät zu einem Live-Set hinzufügen, das noch keins
hat.

### 4. Installation überprüfen {#_4-verify-installation}

Producer Pal erscheint jetzt im Extensions-Bildschirm:

![Producer Pal in Claude Desktop installiert](/img/claude-desktop-extension-installed.png)

In einem Chat solltest du Producer Pal im „+“-Menü unter „Plugins“ sehen (achte
darauf, dass es aktiviert ist, wenn du eine Unterhaltung beginnst):

![Producer Pal im Plugins-Menü von Claude](/img/tools-in-claude.png)

### 5. Producer Pal verwenden {#_5-start-using-producer-pal}

Starte bei geöffnetem Live eine Unterhaltung mit „verbinde dich mit Ableton“.
Erlaube die Producer-Pal-Tools, wenn Claude sie verwenden will:

![Producer-Pal-Tools erlauben](/img/producer-pal-permission.png)

::: tip Berechtigungsabfragen überspringen

Statt Tools einzeln freizugeben, kannst du entweder:

- Unter Settings → Desktop app → Extensions neben Producer Pal auf „Configure“
  klicken und **Tool permissions** auf „Always allow“ setzen:

  ![Tool-Berechtigungen für Producer Pal](/img/claude-desktop-tool-permissions.png)

- Oder den Chat in den Modus **Auto** schalten. Claude fragt dann bei den
  meisten Tools nicht mehr nach (etwa bei den rein lesenden), kann aber bei
  manchen trotzdem noch fragen.

:::

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Eine Unterhaltung mit Producer Pal beginnen](/img/screenshot.png)

<!--@include: ../_partials/check-it-works.md-->

## Erweiterte Einstellungen {#advanced-settings}

Die Erweiterung bietet oben in ihrem „Configure“-Bildschirm ein paar optionale
Einstellungen (**Claude Desktop → Settings → Desktop app → Extensions → Producer
Pal → Configure**). Die meisten brauchen sie nie anzufassen: Die Standardwerte
werden empfohlen.

![Einstellungen der Producer-Pal-Erweiterung](/img/claude-desktop-extension-settings.png)

- **Ableton device URL**: wo das Max-for-Live-Gerät erreichbar ist (Standard
  `http://127.0.0.1:3350`). Nur ändern, wenn du den Port des Geräts geändert
  hast oder dich über das Netzwerk verbindest.
- **MIDI notation**: wie Producer Pal die Noten in Clips liest und schreibt.
  Drei gültige Werte: `barbeat` (empfohlen für Claude Sonnet, Opus und Fable),
  `stark` (passt gut zu **Small model mode**) oder `midi-json` (passt gut zu
  **JSON output**). Lass das Feld leer oder gib etwas anderes ein, um der
  aktuellen Einstellung des Geräts zu folgen (standardmäßig `barbeat`).
- **Small model mode**: vereinfacht die Tools und Anweisungen für kleinere
  Modelle. Kann die Ergebnisse mit **Claude Haiku** verbessern; sonst nicht
  empfohlen, da Claude Sonnet, Opus und Fable mit dem vollen Toolset
  zurechtkommen. Schalte ihn erst ein, wenn das Gerät in deinem Live-Set ist: Er
  blendet das Tool aus, das Producer Pal einrichtet.
- **Direct Live API**: aktiviert das erweiterte Tool
  [`ppal-live-api`](/features/tools#ppal-live-api) für direkten Zugriff auf das
  [Live Object Model](https://docs.cycling74.com/apiref/lom/). Ein Notausgang
  für eigene Steuerung und Debugging, wenn die Standard-Tools nicht reichen.
  Nicht als Standard empfohlen.
- **JSON output**: gibt Tool-Ergebnisse als JSON statt im kompakten
  Standardformat zurück. Für den normalen Gebrauch nicht empfohlen (es erhöht
  den Token-Verbrauch), aber nützlich, wenn Claude die Ergebnisse mit Code
  verarbeiten soll.
- **Tools** / **Disable tools**: schränken das [Toolset](/features#toolset) ein,
  das Claude Desktop sieht. Kommagetrennte Tool-Namen (`read-clip` oder
  `ppal-read-clip`) und/oder Gruppen: `core`, `session`, `actions`, `live-set`,
  `track`, `scene`, `clip`, `device`, `advanced`, `read-only`. Wird ein Tool
  zurückgehalten, entfallen auch die [Skills](/features#skills), die es
  erklären, sodass jede Unterhaltung kleiner wird. `ppal-connect` bleibt immer
  erhalten.

::: info Diese Einstellungen gehören nur zur Erweiterung

Sie gelten nur für Claude Desktop: Die [Chat-Oberfläche](/guide/chat-ui) und
alle anderen verbundenen MCP-Clients behalten ihre eigenen Einstellungen.

Bei den drei Checkboxen gilt das in beide Richtungen: **Small model mode**,
**Direct Live API** und **JSON output** sind hier aus, solange du sie nicht hier
einschaltest. Wenn du sie im Setup-Tab des Geräts einschaltest, ändert das
nichts daran, was Claude Desktop sieht. Bei **MIDI notation**, **Tools** und
**Disable tools** ist es anders: Lässt du eines davon leer, folgt die
Erweiterung dem Gerät.

:::

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh im
[Leitfaden zur Fehlerbehebung](/support/troubleshooting) nach.
