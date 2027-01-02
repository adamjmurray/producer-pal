---
title: Funktionen
description:
  Alle Funktionen von Producer Pal, dem Ableton MCP-Server, der KI in Ableton
  Live bringt, mit 22 Tools für Spuren, MIDI- und Audio-Clips, Geräte und
  Arrangements.
sourceHash: "2bcd1478bfab0677"
---

# Funktionen {#features}

Producer Pal ist ein Ableton MCP-Server, mit dem jede KI dein Live-Set lesen,
erstellen und bearbeiten kann. Sag der KI, was du willst, und sie nutzt über 20
Tools, um mit Spuren, Clips, Geräten und dem Arrangement zu arbeiten.

Es funktioniert mit praktisch jeder KI, darunter die
[integrierte Chat-Oberfläche](/guide/chat-ui), Desktop-Apps wie
[Claude Desktop](/installation/claude-desktop) und
[ChatGPT](/installation/chatgpt-app), Kommandozeilen-Tools und Web-Apps.
Coding-Agents können statt MCP den portablen [Agent Skill](/guide/skills)
nutzen, und die [REST-API](/guide/rest-api) stellt dieselben Tools über
einfaches HTTP bereit, ganz ohne KI dazwischen.

[Los geht's →](/installation)

## Was es kann {#what-it-can-do}

- **Spuren und Mixing**: MIDI-, Audio- und Return-Spuren hinzufügen; Gain, Pan,
  Sends, Routing, Monitoring, Mute/Solo/Arm, Namen und Farben einstellen.
  [Spur-Tools →](/features/tools#track-tools)
- **MIDI-Clips**: Noten in einer für Sprachmodelle gebauten
  [Textnotation](#custom-music-notation) schreiben und bearbeiten, mit
  Velocity-Bereichen, Wahrscheinlichkeit und komplexen Rhythmen, und sie dann
  mit [Transformationen](#transforms) umformen.
  [Clip-Tools →](/features/tools#clip-tools)
- **Audio-Clips**: Samples platzieren, Gain, Tonhöhe und Warp-Einstellungen
  festlegen, den Bereich anpassen und sie auf der Timeline anordnen. Producer
  Pal verwaltet Audio, kann es aber nicht hören; siehe
  [Einschränkungen](/features/limitations). Es kann
  [die Quelldatei eines Clips senden](/features/tools#sample-audio), und zwar an
  eine KI, die hören kann, und mit einem [PPal Analyzer](#ppal-analyzer) auf
  einer Spur kann es [den Klang messen](/features/tools#ppal-read-track), um
  Tipps zum Mixing zu geben. [Clip-Tools →](/features/tools#clip-tools)
- **Arrangement**: Clips auf der Timeline platzieren, verschieben, teilen und
  duplizieren, Locators hinzufügen und alternative Versionen auf
  [Take-Lanes](#take-lanes) stapeln. [Clip-Tools →](/features/tools#clip-tools)
- **Automation**: Hüllkurven für Mixer- und Geräteparameter in Clips zeichnen,
  mit Rampen, Sprüngen und Kurven. Bei Arrangement-Clips schreibt es die
  Automation der Spur über den Bereich des Clips, mit Einschränkungen. Braucht
  das [Remote Script](/guide/remote-script); siehe
  [Clip-Automation](/guide/automation) und
  [Einschränkungen](/features/limitations).
- **Session-Ansicht**: Szenen erstellen, das gerade Laufende in einer neuen
  Szene festhalten und einer Szene ein eigenes Tempo und eine eigene Taktart
  geben. [Szenen-Tools →](/features/tools#scene-tools)
- **Geräte und Instrumente**: native Instrumente und Effekte von Live hinzufügen
  und steuern, Drum Racks und Simpler-Instrumente aus Samples bauen, Geräte in
  Racks verschieben und Makro-Variationen steuern. VST/AU-Plug-ins von
  Drittanbietern lassen sich mit [voller Kontrolle](/guide/plugins) hinzufügen,
  sodass jeder Parameter steuerbar ist (Remote Script und Live 12.4+); bei einem
  Plug-in, das Live schon geladen hat, ist ein Mapping-Schritt nötig, siehe
  [Einschränkungen](/features/limitations).
  [Geräte-Tools →](/features/tools#device-tools)
- **Bibliothek**: den Browser von Live nach Name oder Tag durchsuchen, seine
  Kategorien durchstöbern, Samples nach Ähnlichkeit zu einem Ausgangssample
  sortieren und installierte Plug-ins auflisten (Live 12.4+). Ordner, die du im
  Browser von Live unter Orte hinzufügst, werden ebenfalls durchsucht.
  [Bibliothek →](/features/tools#ppal-library)
- **Wiedergabe**: die Wiedergabe in Session oder Arrangement starten und
  stoppen, Clips und Szenen starten, Loop-Punkte setzen und zu Locators
  springen. [Wiedergabe →](/features/tools#ppal-playback)
- **Projekteinstellungen und Überblick**: jede Spur und Szene mit einem Aufruf
  lesen, mit der Anzahl der Clips pro Spur; Tempo, Taktart und Skala ändern.
  [Live-Set-Tools →](/features/tools#live-set-tools)
- **Kontext & Gedächtnis**: Projektnotizen, globale Vorlieben und ein
  Gedächtnis, das die KI beim Arbeiten aufbaut.
  [Kontext & Gedächtnis →](/guide/context)

Jedes Tool mit seiner vollständigen Parameterliste:
**[Tool-Referenz →](/features/tools)**

Was es nicht kann (Audio erkennen oder erzeugen, Taktartwechsel sehen, Spuren
gruppieren): **[Einschränkungen →](/features/limitations)**

### PPal Analyzer {#ppal-analyzer}

Ein Begleitgerät (Audioeffekt), das eine Spur misst, während Live spielt: Pegel,
Stereobreite, Phase und Frequenzbalance. Die KI nutzt die Werte für Tipps zum
Mixing und fragt, bevor sie eines hinzufügt. Standardmäßig bleibt es das letzte
Gerät auf der Spur und misst so alle anderen mit.
[Read Track →](/features/tools#ppal-read-track)

## MIDI-Notation {#custom-music-notation}

Producer Pal gibt der KI statt roher MIDI-Notendaten eine textbasierte
Musiknotation zum Komponieren, damit sie „Takt 3, Schlag 2“ in die richtige
Position im Clip oder auf der Timeline des Arrangements übersetzen kann. Wird
von [Create Clip](/features/tools#ppal-create-clip),
[Update Clip](/features/tools#ppal-update-clip) und
[Read Clip](/features/tools#ppal-read-clip) verwendet.

Drei Notationen stehen zur Wahl. Die Geräteeinstellung legt den Standard fest,
und ein Client kann ihn
[pro Anfrage überschreiben](/guide/rest-api#per-request-notation):

- **[`bar|beat`](/features/midi-notation#bar-beat)**: der Standard. Kompakt und
  ausdrucksstark: Tonhöhen sind Namen (`C3`, `F#4`), Zeit ist `bar|beat` (`1|1`,
  `2|3`), Dauern sind Notenwerte (`n/4`, `n/8`), dazu kommen Velocity-Bereiche,
  Wahrscheinlichkeit und das Kopieren von Takten.
- **[MIDI JSON](/features/midi-notation#midi-json)**: Noten als kompaktes
  JSON-Array. Die genaueste Notation und für Coding-Agents am einfachsten zu
  erzeugen und zu parsen.
- **[Stark](/features/midi-notation#stark)**: eine wörtliche Notation, die sich
  verlustfrei hin und zurück übersetzen lässt, mit Akkordsymbolen und
  ereignisbasierten Drum-Zeilen, gut geeignet für kleine und lokale Modelle.

[Zur vollständigen Anleitung zur Notation →](/features/midi-notation)

## Transformationen {#transforms}

Wende über [Create Clip](/features/tools#ppal-create-clip),
[Update Clip](/features/tools#ppal-update-clip) und
[Duplicate](/features/tools#ppal-duplicate) komplexe Änderungen mit
mathematischen Ausdrücken auf Clips an. Transformationen funktionieren in jeder
Notation gleich. Wenn du mehrere Clips auf einmal aktualisierst oder
duplizierst, gilt ein Transformations-String für jeden Clip bzw. jede Kopie. Für
Variationen pro Clip nutzt du im String Arithmetik mit `clip.index` oder
`clipseq()`:

- **MIDI-Noten transformieren**: Velocity, Tonhöhe, Timing, Dauer,
  Wahrscheinlichkeit
- **Audio-Clips transformieren**: Gain, Tonhöhe
- **Formen**: LFO-Wellenformen (`sin`, `cos`, `tri`, `saw`, `square`), Rampen,
  Kurven, Zufallswerte in beliebigen Bereichen, Auswahl aus Wertemengen (z. B.
  Akkordtöne)
- **Kontextvariablen**: Zugriff auf die Notenreihenfolge (`note.index`) und
  Clip-Metadaten (`clip.duration`, `clip.index`, `clip.position`) in Ausdrücken
- **Selektoren**: bestimmte Tonhöhenbereiche (z. B. `C3:`, `C3-C5:`) oder
  Zeitbereiche (z. B. `1|1-2|4:`) ansprechen, oder beides in beliebiger
  Reihenfolge (z. B. `C3 1|1-2|4:` oder `1|1-2|4 C3:`)

[Zur vollständigen Anleitung zu Transformationen →](/features/midi-notation#transforms)

## Pfade {#paths}

Alles in deinem Live-Set hat eine kurze Adresse, gezählt ab 0: `t2` ist die
dritte Spur, `t2/s3` ein Clip-Slot, `s3` eine Szene, `rt0` die erste
Return-Spur, `mt` die Main-Spur, `t1/d0` ein Gerät und `t1/d0/pC1` ein
Drum-Rack-Pad. Beim Lesen steht neben jeder ID ein Pfad, und die Schreib-Tools
akzeptieren Pfade, sodass die KI direkt mit dem arbeiten kann, was sie gerade
gelesen hat, statt es erneut nachzuschlagen.

Ein Arrangement-Clip wird über eine Position auf der Timeline angesprochen:
`t0[5|1]` ist der Clip, der auf Spur 0 bei Takt 5 spielt, auch wenn er früher
beginnt, und `t0/l1[5|1]` der auf ihrer zweiten [Take-Lane](#take-lanes). Eine
Position kann statt Takten auch einen Locator nennen, `t0[loc:Chorus]`, und
trifft dann auch dann noch die richtige Stelle, wenn du diesen Abschnitt
verschiebst.

Ein `+` steht für eine Stelle, die es noch nicht gibt, zum Erstellen oder
Verschieben: `t+` hängt eine Spur an, `s+` eine Szene, `rt+` eine Return-Spur,
und tiefer im Pfad `t0/d+` ein Gerät, `t0/d0/c+` eine Rack-Chain und `t0/l+`
eine Take-Lane.

Ein Gerät lässt sich auch über seine Art benennen: `t0/inst` ist das Instrument
der Spur, egal wo es sitzt, und `t0/afx0` / `t0/mfx0` ihr erster Audioeffekt
bzw. MIDI-Effekt.

## Take-Lanes {#take-lanes}

Die Take-Lanes in Live stapeln alternative Versionen eines Arrangement-Clips an
derselben Position, und nur der aktive Take spielt. So kannst du Variationen
anhören, ohne die Timeline zu überladen.

- Eine Lane ist Teil des Pfads: `t2/l0` ist die erste Take-Lane der dritten
  Spur. Ein einfaches `t2` ist die Haupt-Lane. Die KI kann Clips auf Lanes
  erstellen, Kopien stapeln und Clips zwischen Lanes und Spuren verschieben.
- Einschränkungen: Producer Pal legt bis zu 10 Take-Lanes pro Spur an, und die
  API von Live kann Clips auf Take-Lanes nicht entfernen. Klappe in Live den
  Take-Lane-Pfeil im Spurkopf auf, um sie zu sehen.

Alle Details stehen in der [Tool-Referenz](/features/tools#take-lanes).

## Steuerung über das Netzwerk {#network-control}

Steuere Ableton Live von einem anderen Computer in deinem lokalen Netzwerk,
indem du [eine Geräteeinstellung](/installation/remote-access#local-networks)
einschaltest. Für Fernsteuerung von überall nutzt du
[Web-Tunnel](/installation/remote-access#web-tunnels).

## Small Model Mode {#small-model-mode}

Passt Producer Pal an weniger leistungsfähige KI-Modelle an, indem es
vereinfachte [Skills](#skills) zurückgibt und fortgeschrittene Parameter und
Tools aus den Tool-Schemas entfernt (zum Beispiel
[Manage](/features/tools#ppal-manage)). Das ist laufende Forschung und
Entwicklung mit dem Ziel, [lokale Modelle](/installation/choose-local) für eine
vollständig offline laufende, kostenlose und private Nutzung brauchbar zu
machen. Aktiviere ihn im [Setup-Tab des Geräts](/guide/device#behavior) (der
Standard, den MCP-Clients übernehmen), in den Einstellungen der
[Chat-Oberfläche](/guide/chat-ui) oder für einen einzelnen MCP-Client mit dem
[Flag `--small-model-mode`](/guide/npx-cli#flags). Auch eine einzelne Anfrage
kann ihn [überschreiben](/guide/rest-api#per-request-small-model-mode). Er senkt
außerdem die Kosten einer Unterhaltung am stärksten; die Abwägung findest du
unter [Optimieren](/guide/optimizing#small-model-mode).

## Ein Toolset auswählen {#toolset}

Du musst nicht jedes Tool laufen lassen. Lässt du eines weg, entfallen sein
Schema _und_ der Teil der [Skills](#skills), der es erklärt. Ein kleineres
Toolset macht also jede Unterhaltung günstiger: `read-only` allein verkleinert
Schemas und Skills um etwa 65 %. Das lohnt sich, wenn du immer nur einen Teil
von Producer Pal nutzt oder ein
[kleines/lokales Modell](/installation/choose-local) verwendest, das mit einer
kurzen Tool-Liste besser zurechtkommt. Die Zahlen und die anderen Stellschrauben
findest du unter [Optimieren](/guide/optimizing).

::: info Die Tools zählen

Producer Pal hat standardmäßig **22 Tools** eingeschaltet. Zwei weitere sind
experimentell und standardmäßig aus:
[Direct Live API](/features/tools#ppal-live-api) und [Subagent](#subagents). Die
Chat-Oberfläche zählt alle 24 und zeigt daher `22/24`. Andere KI-Apps sehen nur
die eingeschalteten Tools: 22, oder 23 mit eingeschalteter Direct Live API.
Subagent gibt es nur in der Chat-Oberfläche.

:::

Wo du das einstellst, hängt vom Client ab:

- **[Chat-Oberfläche](/guide/chat-ui#tools)**: der Tools-Tab, pro Unterhaltung
  und pro [Preset](/guide/chat-ui#presets).
- **MCP-Clients über [`npx producer-pal`](/guide/npx-cli#toolset)**: die Flags
  `--tools` und `--disable-tools`. Führe `npx producer-pal@latest --list-tools`
  aus, um die Gruppennamen und die Tools zu sehen, die dein Gerät gerade
  anbietet.
- **[Claude Desktop](/installation/claude-desktop)**: die Einstellungen
  **Tools** und **Disable tools** der Erweiterung.
- **[REST-API](/guide/rest-api#per-request-toolset)**: der Header
  `x-producer-pal-disabled-tools`, pro Anfrage. Diesen sendet auch das Flag
  `--disable-tools` des [Agent Skills](/guide/skills).

All das gilt pro Client: Schränkst du das Toolset eines Clients ein, bleiben die
Chat-Oberfläche und alles andere unberührt, und dasselbe gilt für die
[Header für Notation und Small Model Mode](/guide/rest-api#per-request-settings),
die mitgeschickt werden. Jeder der oben genannten Clients behält `ppal-connect`,
denn darüber verbindet sich die KI und erhält die Skills. Nur mit dem reinen
Header kannst du es weglassen.

## Subagents {#subagents}

In der [Chat-Oberfläche](/guide/chat-ui#subagents) kann die KI eine
abgeschlossene Aufgabe an einen untergeordneten Assistenten übergeben, der im
selben Live-Set arbeitet: das Arrangement eines Songs planen, dann jeden Teil
delegieren und die Ergebnisse prüfen. Unabhängige Aufgaben laufen parallel, und
ein Subagent kann Folgeaufgaben bekommen, statt durch einen neuen ersetzt zu
werden.

Es geht dabei genauso um Kosten und Kontext wie um Tempo: Das Protokoll eines
Workers gelangt nie in die Hauptunterhaltung, nur seine endgültige Antwort, und
jeder Worker kann ein günstigeres Modell mit einem kleineren Toolset nutzen als
der Assistent, der ihn anleitet. Genau für diese Kombination gibt es
[Presets](/guide/chat-ui#presets): ein benanntes Paket aus Anbieter, Modell,
Toolset und Notation, wobei eines als das Preset festgelegt wird, mit dem
Subagents laufen. Das ist experimentell und standardmäßig aus.

[Subagents einrichten →](/guide/chat-ui#subagents)

## Skills {#skills}

Das [Connect-Tool](/features/tools#ppal-connect) gibt ein Skill-Set zurück, das
der KI beibringt, wie sie die [Notation](/features/midi-notation), die
[Transformationen](/features/midi-notation#transforms), die Gerätepfade und
andere Konventionen von Producer Pal nutzt. Externe MCP-Clients bekommen es im
Ergebnis von `ppal-connect`, und die integrierte
[Chat-Oberfläche](/guide/chat-ui) nutzt es in jeder Unterhaltung.

Der genaue Text hängt von der aktiven [Notation](/features/midi-notation) ab,
vom [Small Model Mode](#small-model-mode), davon, welche [Tools](#toolset)
eingeschaltet sind, und davon, ob das [Remote Script](/guide/remote-script)
läuft und [Sample Audio](/features/tools#sample-audio) eingeschaltet ist. Statt
ihn hier abzudrucken:

- **Lies sie** im [Skills-Tab](/guide/context#skills) der Chat-Oberfläche →
  **Preview**. Dort wird das ganze Dokument für jede Notation und Modellgröße
  zusammengestellt, mit deinen eigenen Überschreibungen. Ein ★ markiert die
  Kombination, die deine aktuellen Einstellungen nutzen, und eine Größenanzeige
  zeigt, was dich das pro Unterhaltung kostet.
- **Ändere sie**: Jedes Fragment lässt sich überschreiben oder weglassen. Siehe
  [Skills anpassen](/guide/customizing-skills).
- **Sieh dir den Quellcode an** in
  [`src/skills/`](https://github.com/adamjmurray/producer-pal/tree/main/src/skills)
  auf GitHub.

### Agent Skill (für Coding-Agents) {#agent-skill}

Nicht zu verwechseln mit den Skills oben: Ein **[Agent Skill](/guide/skills)**
ist die portable `SKILL.md`-Konvention, die Claude Code, Codex CLI und
Antigravity CLI gemeinsam nutzen. Producer Pal liefert einen mit: einen Ordner
zum Hineinkopieren, der die [REST-API](/guide/rest-api) steuert, sodass ein
Coding-Agent Ableton Live ganz ohne MCP-Client steuern kann.

Er bleibt ein schlanker Einstieg statt einer Kopie der Anleitung: Er sagt dem
Agent, zuerst [`ppal-connect`](/features/tools#ppal-connect) aufzurufen, das
dasselbe oben beschriebene Skill-Set zurückgibt. Neue Tools und Updates der
Skills landen automatisch in dieser Antwort, daher muss die `SKILL.md` nie
geändert werden.

[Agent Skill einrichten →](/guide/skills)
