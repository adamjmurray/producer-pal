---
title: Remote Script
description:
  Installiere, aktiviere, aktualisiere und entferne das Remote Script von
  Producer Pal für Clip-Automation, Rückgängig und das Laden von Plug-ins in
  Ableton Live.
sourceHash: "51b765b2e393a261"
---

# Remote Script {#remote-script}

Das Remote Script ist ein kleines Bedienoberflächen-Skript für Ableton, das in
Live läuft und mit dem Producer-Pal-Gerät zusammenarbeitet. Installiere es als
Teil der normalen Einrichtung. Es bringt:

- **Clip-Automation**: Automation in Clips lesen und schreiben (Lautstärke,
  Panorama, Sends, Geräteparameter) mit
  [Update Clip](/features/tools#ppal-update-clip). Arrangement-Clips lassen sich
  schreiben, aber nicht zurücklesen. Das Schreiben erfordert Live 12.4 oder
  neuer. Siehe [Clip-Automation](/guide/automation).
- **Rückgängig und Wiederholen**: Jede Anfrage ist ein Rückgängig-Schritt in
  Live, sodass Cmd+Z / Ctrl+Z genau diese Anfrage zurücknimmt
  ([bei einigen sind es zwei](/support/known-issues#undo-redo-behavior)). Die KI
  kann auch mit dem Tool [Manage](/features/tools#ppal-manage) rückgängig machen
  und wiederholen. Lives Verlauf enthält auch deine eigenen Bearbeitungen, daher
  kann ein Rückgängig etwas zurücknehmen, das du selbst gemacht hast.
- **Plug-ins und Max-for-Live-Geräte**: Lade VST/AU-Plug-ins und
  Max-for-Live-Geräte über ihren Namen, etwa „füge Pro-Q 4 zur Bass-Spur hinzu“.
  Die KI findet sie mit dem Tool [Library](/features/tools#ppal-library). Ohne
  das Skript fügt [Create Device](/features/tools#ppal-create-device) nur Lives
  eigene Geräte hinzu. Auch die [volle Plug-in-Steuerung](/guide/plugins)
  braucht es. Ist ein Plug-in in mehreren Formaten installiert, lädt sein Name
  zuerst das VST3, dann das AU, dann das VST2. Für ein anderes Format gib der KI
  seinen Pfad in Lives Browser an, etwa `Plug-Ins/AUv2/FabFilter/Pro-Q 4`.
- **Presets**: Erstelle ein Gerät oder Rack aus einem Preset (`.adv` oder
  `.adg`), auch Drum Kits aus deinen Packs, oder lade mit
  [Update Device](/features/tools#ppal-update-device) ein Preset auf ein Gerät.
  Ein Preset für ein anderes Gerät oder ein Rack ersetzt das Gerät, und seine
  Automation geht verloren.
- **Audio zu MIDI**: Lives Befehle
  [Convert to New MIDI Track](https://www.ableton.com/en/manual/converting-audio-to-midi/).
  Jeder erstellt eine neue MIDI-Spur mit einem Instrument und einem Clip mit den
  Noten, die Live erkennt: **drums** übernimmt den Rhythmus von ungestimmtem,
  perkussivem Audio (Kick, Snare und Hi-Hat landen in einem Drum Rack),
  **melody** die Tonhöhen von monofonem Audio wie einer Stimme oder einem
  Soloinstrument, und **harmony** die Tonhöhen von polyfonem Audio wie Akkorden
  oder einem kompletten Mix.
- **Weitere Geräteeinstellungen**: die Pitch-Bend-Bereiche von Simpler und
  welche Rack-Makros zugewiesen sind.
- **Producer Pal zu einem neuen Set hinzufügen**, von einem Coding-Agent oder
  der Erweiterung für Claude Desktop aus. Dafür muss außerdem das Gerät in
  deiner User Library liegen (siehe unten).

Es läuft unter macOS und Windows. Es lauscht auf `http://127.0.0.1:3349` oder
auf dem nächsten freien Port (3351 bis 3358), wenn etwas anderes, etwa ein
zweites Live, ihn schon belegt. Producer Pal findet es in beiden Fällen.

## Installation über die Chat-Oberfläche {#install-from-the-chat-ui}

Klicke im Main-Tab des Geräts auf **Finish installation…**. Oder öffne die
[Chat-Oberfläche](/guide/chat-ui) mit **Open Chat UI** und gehe zu **Settings →
Installation**.

<img src="/img/producer-pal-chat-settings-remote-script-pre-install.png" alt="Der Installation-Tab vor der Installation: der User-Library-Ordner, das Gerät noch nicht in der User Library und das Remote Script nicht installiert" width="500"/>

1. **Bestätige deinen User-Library-Ordner.** Producer Pal liest ihn aus Lives
   Browser-Datenbank oder Einstellungen aus oder findet ihn am Standardort. Ist
   er falsch oder fehlt er, füge den Pfad selbst ein: Live zeigt ihn unter
   **Einstellungen → Library → Location of User Library**.
   - macOS: `~/Music/Ableton/User Library`
   - Windows: `C:\Users\you\Documents\Ableton\User Library`
2. **Max-for-Live-Gerät:** Klicke auf **Copy** (oder **Update copy**), um das
   Producer-Pal-Gerät nach
   `<User Library>/Presets/MIDI Effects/Max MIDI Effect/Producer_Pal.amxd` zu
   kopieren. Eine Kopie dort reicht für alle deine Projekte und ermöglicht es
   einem Coding-Agent oder der Erweiterung für Claude Desktop, Producer Pal zu
   einem neuen Projekt hinzuzufügen.
3. **Remote Script für die Bedienoberfläche:** Klicke auf **Install** (oder
   **Update**). Das Skript wird nach
   `<User Library>/Remote Scripts/Producer_Pal` geschrieben und ersetzt jede
   ältere Kopie.

### Das laufende Gerät gegen die Kopie in der User Library tauschen {#swap-the-running-device-for-the-user-library-copy}

Dein Live-Set merkt sich, aus welcher Datei sein Gerät geladen wurde, daher
bleibt ein aus Downloads geladenes Gerät an diese Datei gebunden. Sobald das
Remote Script läuft und die Kopie in der User Library dieselbe oder eine neuere
Version ist, klicke auf der Karte des Max-for-Live-Geräts auf **Swap**. Die
Verbindung zur KI bricht kurz ab, während das neue Gerät startet. **Speichere
danach dein Live-Set**, damit es weiter die Kopie aus der User Library
verwendet.

### Die Erinnerung {#the-reminder}

Der Main-Tab des Geräts zeigt **Finish installation…**, solange die Kopie in der
User Library fehlt oder älter ist, das Remote Script fehlt oder veraltet ist,
oder ein Begleitgerät (etwa ein [Plug-in-Wrapper-Gerät](/guide/plugins)) fehlt
oder veraltet ist. Die Erinnerung bleibt verborgen, solange **Update available**
angezeigt wird. Zum Abschalten entferne in **Settings → Installation** das
Häkchen bei **Warn when installation is incomplete**.

## Installation per Anfrage an die KI {#install-by-asking-the-ai}

Wenn du `npx producer-pal` oder die Erweiterung für Claude Desktop nutzt, bitte
die KI: „verbinde dich mit Ableton“. Sie installiert das Skript mit dem Tool
[Manage](/features/tools#ppal-manage) (sie findet deine User Library oder fragt
dich danach) und nennt dir die Schritte unten. Das klappt schon, bevor das Gerät
läuft, und wird im [Modus für kleine Modelle](/features#small-model-mode) nicht
angeboten. Die vollständige Einrichtung findest du unter
[Claude Desktop](/installation/claude-desktop).

## In Live aktivieren {#enable-it-in-live}

Ein frisch installiertes Skript **läuft noch nicht**:

<img src="/img/producer-pal-chat-settings-remote-script-post-install.png" alt="Der Installation-Tab nach der Installation mit Installed (not running) und den Schritten Enable it in Live" width="500"/>

1. **Starte Live neu.** Live sucht nur beim Start nach Remote Scripts.
2. Gehe zu **Einstellungen → Link, Tempo & MIDI** und setze einen freien
   **Bedienoberfläche**-Slot auf **Producer Pal**. Lass **Input** und **Output**
   auf **None**. Das Skript nutzt kein MIDI, deine anderen Bedienoberflächen
   funktionieren also weiter.

<img src="/img/producer-pal-remote-script-control-surface-setup.png" alt="Lives Einstellungen, Tab Link, Tempo & MIDI, mit Bedienoberfläche 1 auf Producer Pal und Input und Output auf None" width="500"/>

## Prüfen, ob es läuft {#check-it-s-working}

Klicke nach dem Neustart von Live im Installation-Tab auf **Check again** (oder
**Refresh**). Er zeigt die installierte Version und ob Live sie ausführt.
„Running“ bedeutet, dass Live das Skript geladen hat und es auf seinem Port
antwortet:

<img src="/img/producer-pal-chat-settings-remote-script-running.png" alt="Der Installation-Tab mit dem Gerät in der User Library und dem Remote Script installiert und in Live laufend" width="500"/>

Steht dort installiert, aber nicht laufend, hast du entweder den Neustart
übersprungen, oder der Bedienoberfläche-Slot ist nicht gesetzt.

## Aktualisieren {#updating}

Ist das installierte Skript älter als das in deinem Producer-Pal-Build, bietet
der Tab ein **Update** an. Klicke darauf und starte Live dann neu. Deine
Bedienoberfläche-Einstellung bleibt erhalten.

Ist das installierte Skript neuer als dein Producer-Pal-Gerät, bietet der Tab
stattdessen **Downgrade to match** an.

Dafür musst du die Einstellungen nicht öffnen. Der Kopf der Chat-Oberfläche
zeigt **(script update)**, wenn das installierte Skript nicht zu deinem
Producer-Pal-Build passt, und **(restart Live)**, wenn Live noch eine andere
Version ausführt als die installierte. Ein Klick auf einen der beiden Hinweise
öffnet den Installation-Tab. Der Hinweis verschwindet, sobald Live das
installierte Skript ausführt.

## Deinstallieren {#uninstalling}

Es gibt noch keinen Button zum Deinstallieren, entferne es also von Hand:

1. Setze in Live diesen **Bedienoberfläche**-Slot zurück auf **None**.
2. Lösche den Ordner `Remote Scripts/Producer_Pal` aus deiner User Library.
3. Starte Live neu.

## Hinweise {#notes}

- **Nur lokal.** Das Skript lauscht auf `127.0.0.1`, daher kann nichts außerhalb
  deines Computers es erreichen. Außerdem lehnt es Anfragen von Webseiten in
  deinem Browser ab.
- **Die erste Plug-in-Liste ist langsam.** Live durchsucht deine Plug-in-Ordner,
  wenn es zum ersten Mal danach gefragt wird.
