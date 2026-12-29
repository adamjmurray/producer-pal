---
description:
  "Was jedes Bedienelement im Max-for-Live-Gerät von Producer Pal in Ableton
  Live macht: vom Main-Tab über Projektkontext bis zu Server und Notation."
sourceHash: "448b6b6f544da422"
---

# Max-for-Live-Gerät {#max-for-live-device}

Das Producer-Pal-Gerät ist ein MIDI-Effekt für Max for Live, der Ableton Live
mit KI verbindet, indem er ihr eine Schnittstelle zur Live API gibt.

## Main-Tab {#main-tab}

<img src="/img/device-main-tab.png" alt="Main-Tab" width="500"/>

- **Version** - Aktuelle Versionsnummer
- **Statusanzeige** - Zeigt „Producer Pal Running“ (grün), „Producer Pal
  Stopped“ (schwarz) oder „Producer Pal Error“ (rot), wenn beim Starten etwas
  schiefgelaufen ist.
- **Docs** - Link zu dieser Dokumentation
- **Open Chat UI** - Öffnet die eingebaute Chat-Oberfläche in deinem
  Standardbrowser. Schalte **Remote Control** (Setup-Tab) ein, um sie auch von
  anderen Computern in deinem Netzwerk zu erreichen, etwa für den
  [Zugriff vom Handy](/installation/remote-access#chat-from-a-phone-or-another-computer).
- **Finish installation…** - Erscheint, solange die Kopie des Geräts in der User
  Library, das Remote Script oder ein Begleitgerät fehlt oder veraltet ist.
  Öffnet den Tab [Installation](/guide/chat-ui#installation) der
  Chat-Oberfläche. Ausgeblendet, solange **Update available** angezeigt wird.
- **Update available** - Es gibt eine neuere Version. Das **×** blendet den
  Hinweis für diese Version aus (wie das **×** neben **(update)** in der
  Chat-Oberfläche).

Wenn du „Producer Pal Error“ siehst, klicke auf das Drei-Punkte-Menü oben rechts
im Gerät, wähle „Open Max Window“, scrolle bei Bedarf nach unten und suche nach
einer Fehlermeldung.

![Beispiel für einen Startfehler](/img/producer-pal-startup-error.png)

## Context-Tab {#context-tab}

<img src="/img/device-context-tab.png" alt="Context-Tab" width="500"/>

Der Context-Tab enthält deinen **Projektkontext**: Notizen zu diesem Live-Set
(Genre, Struktur, Spuraufteilung und die Regeln, an die sich die KI halten
soll), die in jedes Gespräch einfließen. Er wird im Producer-Pal-Gerät dieses
Projekts gespeichert, wandert also mit dem Live-Set mit, und in eine Datei in
deinem Live-Projektordner gespiegelt, sodass er das Löschen oder Aktualisieren
des Geräts übersteht. Die KI kann diese Notizen auch lesen und bearbeiten.

- **Kontext-Textfeld** - Deine projektspezifischen Notizen und Vorlieben
- **Open Editor** - Öffnet den Kontext-Editor in einer größeren Ansicht in
  deinem Webbrowser

Beispielnotizen:

- „Nutze bei den Drums außer der Kick immer Velocity-Bereiche“
- „Verwende gelegentlich Triolen-Rhythmen“
- „Verwende kräftige Harmonien mit einem Akkord pro Takt“

Damit die KI deinen Projektkontext nicht liest, leere das Textfeld. Damit sie
nicht hineinschreibt, schalte das Context-Tool aus. In der eingebauten
[Chat-Oberfläche](/guide/chat-ui) ist das die Checkbox **Context** in den
Tools-Einstellungen; andere MCP-Clients haben ihre eigene Art, ein Tool zu
deaktivieren.

::: tip Projektkontext ist eine von mehreren Ebenen

Der Projektkontext gehört zu diesem Live-Set. **Globaler Kontext** (Notizen, die
für alle deine Projekte gelten) und **Gedächtnis** (Fakten, die die KI bei der
Arbeit über dich festhält) werden stattdessen auf deinem Computer gespeichert.
Alle drei bearbeitest du im Kontext-Editor, demselben, den der Button **Open
Editor** öffnet. Siehe [Kontext & Gedächtnis](/guide/context).

:::

## Setup-Tab {#setup-tab}

<img src="/img/device-setup-tab.png" alt="Setup-Tab" width="500"/>

### Server {#server}

- **Statusleuchte** - Grün, solange der Server läuft
- **Start/Stop** - Steuert den Server, der die KI mit Live verbindet
- **Port** - Netzwerkport für Verbindungen (Standard: 3350, nur ändern, wenn
  eine andere App diesen Port nutzt). Wenn du ihn änderst, stelle auch deine
  Clients auf den neuen Port um: Verwende die neue URL direkt überall dort, wo
  eine Anleitung `http://localhost:3350` zeigt, und setze für die Bridge
  `npx producer-pal` die Umgebungsvariable `MCP_SERVER_ORIGIN` (z. B.
  `MCP_SERVER_ORIGIN=http://127.0.0.1:3400`), deren Standardwert
  `http://127.0.0.1:3350` ist.
- **Sample Audio** - Standardmäßig aus. Erlaubt KI-Apps, die mit Producer Pal
  verbunden sind, die Quelldatei eines Audio-Clips anzufordern. Bisher können
  nur wenige Apps und Modelle sie sich anhören: siehe
  [Sample audio](/features/tools#sample-audio). Wird für diesen Computer
  gespeichert, nicht im Live-Set. Die Chat-Oberfläche hat dieselbe Einstellung
  (Settings → Tools → Send sample audio to MCP clients).

### Global {#global}

Diese Einstellungen werden für diesen Computer gespeichert, nicht im Live-Set.

- **Installation Settings** - Öffnet die Chat-Oberfläche unter Settings →
  Installation, wo du das Gerät und das Remote Script installieren oder
  aktualisieren kannst. Siehe [Installation](/guide/chat-ui#installation).
- **Remote Control** - Standardmäßig aus: Nur dieser Computer kann sich
  verbinden, und [Web-Tunnel](/installation/remote-access#web-tunnels), die auf
  ihm laufen, funktionieren weiterhin. Schalte es ein, um dich von einem Handy
  oder einem anderen Computer in deinem Netzwerk zu verbinden. Dann kann jeder
  in diesem Netzwerk Live steuern, und es gibt kein Passwort, also nutze es nur
  in einem Netzwerk, dem du vertraust. Wirkt sofort, und das Öffnen eines Sets
  schaltet es nie ein. Die Chat-Oberfläche hat dieselbe Einstellung (Settings →
  Installation → Remote Control); sie schaltet es nur ein, wenn die
  Chat-Oberfläche unter `localhost` auf diesem Computer geöffnet ist.

### Behavior {#behavior}

Diese Einstellungen gehören zum Gerät, nicht zu einem einzelnen Gespräch: Sie
gelten gleichermaßen für die eingebaute [Chat-Oberfläche](/guide/chat-ui),
externe MCP-Clients und die [REST-API](/guide/rest-api).

- **Small Model Mode** - Verkleinert den Prompt für lokale/kleinere Modelle wie
  Unsloth, Ollama und Bionic
- **Notation** - Wie die KI Clip-Noten liest und schreibt:
  [`barbeat`](/features/midi-notation#bar-beat) (der Standard),
  [`midi-json`](/features/midi-notation#midi-json) oder
  [`stark`](/features/midi-notation#stark). Unter
  [MIDI-Notation](/features/midi-notation) steht, wofür sich jede eignet

Die KI lernt die Notation zu Beginn eines Gesprächs, deshalb wirkt ein Wechsel
der Notation erst in einem **neuen Gespräch** vollständig. Ein Chat, der in der
Chat-Oberfläche schon offen ist, liest und schreibt weiter die alte Notation.
Andere KI-Apps, die die Einstellung des Geräts nutzen, wechseln sofort, obwohl
die KI die alte Notation gelernt hat, also starte auch dort ein neues Gespräch.

### Debug {#debug}

Diagnose. Für den Alltag nicht nötig.

- **Direct Live API** - Aktiviert das optionale Tool
  [Direct Live API](/features/tools#ppal-live-api), das der KI direkten Zugriff
  auf das [Ableton Live Object Model](https://docs.cycling74.com/apiref/lom/)
  gibt, für Scripting, Debugging und um Lücken in den spezialisierten Tools von
  Producer Pal zu schließen
- **JSON Output** - Zeigt rohes JSON in den Tool-Antworten an
- **Verbose Logs** - Aktiviert ausführliches Logging in der Max-Konsole
