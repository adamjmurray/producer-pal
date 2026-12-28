---
description:
  Steuere Ableton Live offline im Chatfenster von Bionic / LM Studio. Wähle ein
  lokales Modell mit Tool-Unterstützung, füge Producer Pal hinzu und stimm es
  ab.
sourceHash: "7aff82b739820a2c"
---

# Bionic / LM Studio {#bionic-lm-studio}

Mit Bionic / LM Studio läuft Producer Pal komplett offline. Die kostenlose App
lädt KI-Modelle herunter, führt sie auf deinem eigenen Computer aus und hat ein
eigenes Chatfenster. Du nutzt lieber das Chatfenster von Producer Pal? Siehe
[Bionic / LM Studio in der integrierten Chat-Oberfläche](./local-ai#bionic-lm-studio).

<!--@include: ../_partials/local-app-warning.md-->

Diese Anleitung gilt für Bionic. Die ältere App LM Studio funktioniert auch:
Folge der MCP-Einrichtung von LM Studio und verwende dieselben Einstellungen.

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Bionic](https://lmstudio.ai/bionic)
- [Node.js 20+](https://nodejs.org/en/download)

Bionic ist kostenlos, und Modelle auf deinem Computer auszuführen ebenfalls. Du
brauchst kein LM-Studio-Konto.

## Installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Kompatibles Modell installieren {#_1-install-a-compatible-model}

Lade in Bionic unter Settings &rarr; Explore ein Modell herunter, etwa eine
aktuelle Version von Qwen, Inkling, Gemma, Mistral oder Nemotron. Wenn dein
Computer es schafft, nimm die größeren Varianten eines Modells.

Es muss Tools unterstützen. Deine heruntergeladenen Modelle findest du unter
Settings &rarr; Library, wo ein Hammer-Symbol die Modelle mit Tool-Unterstützung
kennzeichnet:

<img src="/img/bionic-tool-icon.png" alt="Das Hammer-Symbol kennzeichnet ein Modell, das Tools unterstützt" width="400"/>

### 2. Producer Pal zu Bionic hinzufügen {#_2-add-producer-pal-to-bionic}

Geh zu Settings &rarr; Connected Apps und klicke unter **Manual MCP server
setup** auf „+ Add custom MCP“:

<img src="/img/bionic-connected-apps.png" alt="Die Connected-Apps-Einstellungen von Bionic" width="650"/>

Trage ein:

- **Name:** `Producer Pal`
- **Connection:** **On this computer**
- **Command:** `npx`
- Schalte **Show advanced options** ein und füge dann mit **+ Add argument**
  `-y` und `producer-pal@latest` als zwei separate Argumente hinzu

<img src="/img/bionic-mcp-server-setup.png" alt="Producer Pal als eigenen MCP-Server in Bionic hinzufügen" width="650"/>

So kann Bionic vor Live starten und sagt dir Bescheid, wenn Live oder das Gerät
nicht läuft.

Klicke auf **Add MCP**. Producer Pal sollte als verbunden angezeigt werden, mit
einsatzbereiten Tools:

<img src="/img/bionic-mcp-server-connected.png" alt="Producer Pal in Bionic verbunden" width="650"/>

::: warning Bionic nach Änderungen an den MCP-Einstellungen neu starten

Ein neuer Server oder geänderte Argumente greifen eventuell erst, wenn du die
App neu startest.

:::

### 3. Producer Pal verwenden {#_3-start-using-producer-pal}

Bionic arbeitet in einem Projekt, das an einen lokalen Ordner gebunden ist. Leg
also mit **New Project** eines an, bevor du eine Unterhaltung beginnst. Für
Sessions mit Producer Pal empfiehlt sich ein leerer Ordner. Du kannst gern
Referenzdokumente hineinlegen, etwa allgemeine Anweisungen zu deinem Workflow
oder Details zu deinem bevorzugten Musikstil und deinen Produktionstechniken.

Öffne Live, beginne eine Unterhaltung und sag „verbinde dich mit Ableton“.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/bionic-success.png" alt="Bionic erfolgreich mit Producer Pal verbunden" width="700"/>

### 4. Für dein Modell abstimmen (empfohlen) {#_4-tune-it-for-your-model-recommended}

**Mach das erst nach Schritt 3,** wenn das Gerät in deinem Live-Set ist. Der
Modus für kleine Modelle blendet das Tool aus, das Producer Pal einrichtet.

Bionic hat keine Tool-Auswahl. Nur über die Argumente des MCP-Servers kannst du
einschränken, was Producer Pal anbietet, und kleine Modelle kommen mit einer
kurzen Tool-Liste viel besser zurecht. Dieselben Argumente schalten auch die
Einstellungen ein, mit denen ein lokales Modell Producer Pal leichter bedienen
kann:

<!--@include: ../_partials/small-model-flags.md-->

Bearbeite den Server unter Settings &rarr; Connected Apps und füge sie als
Argumente hinzu, jeweils ein Feld pro Argument. Ein Flag und sein Wert sind zwei
separate Argumente:

<img src="/img/bionic-mcp-server-settings.png" alt="Producer Pal in Bionic für ein kleines lokales Modell konfiguriert" width="650"/>

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## Tipps für lokale Modelle {#local-model-tips}

<!--@include: ../_partials/local-model-tips.md-->

### Fortgeschrittene Tipps {#advanced-tips}

- Verzichte auf `npx`, indem du **Connection** auf **Web address** mit der URL
  `http://localhost:3350/mcp` stellst. Dann müssen Live und das Gerät laufen,
  bevor Bionic sich verbindet (installiere das Gerät selbst), und die Verbindung
  wird nicht von selbst wiederhergestellt.
- Füge Tools wieder zu `--tools` hinzu, wenn dir Funktionen fehlen. Jedes Tool,
  das du hinzufügst, belegt in jeder Unterhaltung Platz.
- Folgenachrichten sind oft schneller als die erste: Das Modell verwendet Arbeit
  aus früheren Runden wieder.
- Lass Ableton Live auf einem anderen Computer in deinem lokalen Netzwerk laufen
  (schalte **Remote Control** im Setup-Tab des Geräts ein).
- Probiere bei einem GGUF-Modell die experimentelle Einstellung Flash Attention
  aus und stell die Quantisierung der K/V-Caches auf Q8 oder Q4.
- Wenn du weiter gehen willst,
  [pass die Skills von Producer Pal](/guide/customizing-skills) an dein Modell
  an. Wenn du ein Setup findest, das gut funktioniert, teile es in den
  [GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions).

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh im
[Leitfaden zur Fehlerbehebung](/support/troubleshooting) nach.
