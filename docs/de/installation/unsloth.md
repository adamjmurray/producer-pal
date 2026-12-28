---
description:
  Steuere Ableton Live offline im Chatfenster von Unsloth. Lade ein lokales
  Modell, füge Producer Pal als MCP-Server hinzu und passe es für kleine Modelle
  an.
sourceHash: "b1430a731cb08084"
---

# Unsloth {#unsloth}

Nutze Producer Pal komplett offline mit Unsloth, einer kostenlosen App, die
KI-Modelle auf deinen eigenen Computer lädt, dort ausführt und ein eigenes
Chatfenster hat. Lieber das Chatfenster von Producer Pal? Siehe
[Unsloth in der integrierten Chat-Oberfläche](./local-ai#unsloth).

<!--@include: ../_partials/local-app-warning.md-->

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Unsloth Desktop](https://unsloth.ai/docs/desktop)
- [Node.js 20+](https://nodejs.org/en/download)

Unsloth ist kostenlos, und Modelle auf deinem Computer auszuführen ebenfalls.

## Installationsschritte {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Kompatibles Modell installieren {#_1-install-a-compatible-model}

Lade in Unsloth unter **Model hub** ein Modell herunter, das Tools unterstützt.
Wenn dein Computer es schafft, funktionieren Qwen 3.8 Flash Next, Qwen 4 und
Inkling 2 Mini am besten. Kleinere Versionen von Qwen, Gemma oder Mistral
funktionieren auch. Wähle die Größe, die Unsloth für deinen Computer vorschlägt.

### 2. Producer Pal zu Unsloth hinzufügen {#_2-add-producer-pal-to-unsloth}

Klicke im Chatfeld auf **+** &rarr; **More** &rarr; **MCP**. Im Chatfeld
erscheint eine Schaltfläche **MCP**:

<img src="/img/unsloth-enable-mcp-servers.png" alt="MCP im Chatfeld von Unsloth einschalten" width="450"/>

Klicke auf **MCP** &rarr; **Manage MCP servers** und dann auf **Add server**:

<img src="/img/unsloth-manage-mcp-servers.png" alt="Manage MCP servers in Unsloth" width="550"/>

Trage ein:

- **Display name:** `Producer Pal`
- **Executable:** `npx`
- **Arguments:** füge mit **Add argument** `-y` und `producer-pal@latest` als
  zwei getrennte Argumente hinzu

<img src="/img/unsloth-add-mcp-server.png" alt="Producer Pal als MCP-Server in Unsloth hinzufügen" width="450"/>

So kann Unsloth vor Live starten und sagt dir, wenn Live oder das Gerät nicht
läuft.

Klicke auf **Test connection** und dann auf **Add server**. Producer Pal
erscheint eingeschaltet in der Liste:

<img src="/img/unsloth-mcp-server-list.png" alt="Producer Pal in der MCP-Serverliste von Unsloth" width="450"/>

Schließe die Liste, klicke erneut auf **MCP** und hake **Producer Pal** an:

<img src="/img/unsloth-enable-producer-pal-mcp.png" alt="Producer Pal im MCP-Menü von Unsloth angehakt" width="550"/>

::: warning Wichtig: Skills durchlassen

Unsloth zeigt der KI nur die ersten 16.000 Zeichen eines Tool-Ergebnisses. Beim
Verbinden lädt Producer Pal seine Skills, die länger sind, sodass der KI das
meiste davon entgeht. Öffne in Unsloth **Settings** &rarr; **Chat** und setze
**Tool output length** auf **128.000**:

<img src="/img/unsloth-tool-output-length.png" alt="Tool output length in den Chat-Einstellungen von Unsloth auf 128.000 gesetzt" width="650"/>

:::

::: tip Remote access oder LAN access eingeschaltet?

Dann startet Unsloth `npx` nicht. Starte zuerst Live mit dem Gerät und trage
stattdessen `http://localhost:3350/mcp` als URL des Servers ein.

:::

### 3. Producer Pal verwenden {#_3-start-using-producer-pal}

Lade dein Modell über die Modellauswahl im Chatfeld.

<!--@include: ../_partials/unsloth-context.md-->

Starte bei geöffnetem Live eine Unterhaltung und sag „verbinde dich mit
Ableton“.

Unsloth fragt vor jedem Tool-Aufruf nach. Klicke auf **Always allow**, damit es
für dieses Tool nicht mehr fragt:

<img src="/img/unsloth-mcp-permissions.png" alt="Unsloth fragt, ob ein Tool-Aufruf von Producer Pal erlaubt ist" width="550"/>

Damit es gar nicht mehr fragt, klicke auf die Freigabe-Schaltfläche im Chatfeld
(ein Schild, oder **Ask for approval** in einem breiteren Fenster) und wähle
**Run Automatically**. Das gilt für alle Tools, also mach es nur, wenn keines
deiner anderen Tools ohne Nachfrage Schaden anrichten könnte.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/unsloth-connected.png" alt="Unsloth mit Producer Pal verbunden" width="650"/>

### 4. Für dein Modell anpassen (empfohlen) {#_4-tune-it-for-your-model-recommended}

**Mach das erst nach Schritt 3,** wenn das Gerät in deinem Live-Set ist. Der
Modus für kleine Modelle blendet das Tool aus, das Producer Pal einrichtet.

Kleine Modelle kommen mit einer kurzen Tool-Liste und einfacheren Tools viel
besser zurecht, und diese Einstellungen lassen mehr Platz in einem kleinen
Kontextfenster. Überspring diesen Schritt, wenn dein Computer ein großes Modell
wie Qwen 3.8 Flash Next, Qwen 4 oder Inkling 2 Mini ausführen kann: Die
funktionieren ohne ihn besser.

Bearbeite Producer Pal unter **MCP** &rarr; **Manage MCP servers** und füge
diese Argumente hinzu, jedes in einem eigenen Feld (ein Flag und sein Wert sind
zwei getrennte Argumente):

<!--@include: ../_partials/small-model-flags.md-->

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## Tipps für lokale Modelle {#local-model-tips}

<!--@include: ../_partials/local-model-tips.md-->

## Fehlerbehebung {#troubleshooting}

- **Das Modell antwortet, nutzt Producer Pal aber nie:** Prüfe, ob **Producer
  Pal** unter **MCP** im Chatfeld angehakt ist, ob sein Schalter unter **Manage
  MCP servers** eingeschaltet ist und ob das Modell Tools unterstützt.

Wenn es nicht funktioniert, sieh dir die
[Anleitung zur Fehlerbehebung](/support/troubleshooting) an.
