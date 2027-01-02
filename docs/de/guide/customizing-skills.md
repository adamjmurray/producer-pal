---
title: Skills anpassen
description:
  Überschreibe oder kürze die eingebauten Skills von Producer Pal, die der KI
  Musikmachen in Ableton Live beibringen. Spar Tokens oder pass sie an deinen
  Workflow an.
sourceHash: "6afd892ef9aee9ba"
---

# Skills anpassen {#customizing-skills}

Die **Producer Pal Skills** sind die Anweisungen, die die KI beim Verbinden
erhält: wie sie Noten schreibt, Clips bearbeitet, Instrumente baut, deine
Library durchsucht und mit Ableton Live arbeitet. Externe MCP-Clients (wie
Claude Desktop) bekommen sie im Ergebnis von `ppal-connect`, und die eingebaute
[Chat-Oberfläche](/guide/chat-ui) nutzt sie in jedem Gespräch.

::: warning Nicht dasselbe wie der Agent Skill

Hier heißen zwei verschiedene Dinge „Skills“. Die **Producer Pal Skills**, um
die es auf dieser Seite geht, sind Anweisungen, die das Modell nach dem
Verbinden bekommt. Der [**Agent Skill**](/guide/skills) ist ein
Integrationspaket, das einem Coding-Agent überhaupt erst beibringt, wie er sich
verbindet. Wenn du die Skills unten anpasst, änderst du, was jeder Client lernt,
auch Coding-Agents, die den Agent Skill nutzen.

:::

Du kannst jeden Teil davon überschreiben, und da jeder Teil der Skills in jedem
Gespräch Tokens kostet, kürze die Teile, die du nie nutzt. Kürzen ist einer von
mehreren Hebeln; [Optimieren](/guide/optimizing) behandelt sie alle und sagt,
welcher sich am meisten lohnt.

## Wie die Skills zusammengesetzt werden {#how-skills-are-assembled}

Die Skills setzen sich aus benannten **Fragmenten** zusammen. Das Dokument
**Full skills (standard)** ist nichts als eine Liste von `@include`-Direktiven,
eine pro Abschnitt, in Lesereihenfolge:

```
@include "./transforms-core.md"

@include "./library.md"

@include "./devices.md"
```

Jedes Fragment lässt sich einzeln überschreiben oder ganz abschalten. Wenn du
eines überschreibst, ersetzt deine Version die eingebaute; jedes Fragment, das
du _nicht_ überschreibst, folgt weiter den eingebauten Versionen von Producer
Pal, während sie sich von Release zu Release verbessern.

Die Fragmente sind danach geschnitten, was du tatsächlich tust, sodass du einen
ganzen Bereich weglassen kannst, den du nie nutzt:

| Fragment                                         | Was es vermittelt                                                                                                                                                            |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `standard`                                       | Das Standard-Skills-Dokument: die Liste der `@include`-Zeilen unten                                                                                                          |
| `basic`                                          | Das viel kürzere Dokument für den Small Model Mode                                                                                                                           |
| `time-and-values`                                | Beats, Notenwerte, bar\|beat-Positionen, Clip-Längen und Tonhöhennamen (C3=60)                                                                                               |
| `transforms-core`                                | Noten auswählen und Werte für sie festlegen                                                                                                                                  |
| `transforms-editing`                             | Einen Clip bearbeiten, der schon Noten hat: wie `notes` zusammenführt, `preTransforms`, `quantizeGrid` (nur update-clip)                                                     |
| `transforms-expressions`                         | Transform-Variablen, mathematische Funktionen, Swing und Quantisierung                                                                                                       |
| `transforms-generative`                          | ratchet/repeat/split/merge und die Wellenformen, die einen Wert über einen Clip hinweg modulieren                                                                            |
| `transforms-basic`                               | In einen Clip zusammenführen und Noten mit `preTransforms` löschen; im Small Model Mode die ganze Transform-Anleitung                                                        |
| `library`                                        | Ergebnisse der Library-Suche nutzen: einen Tag-Treffer am Ordner der Datei gegenprüfen und ein Ergebnis in einen Clip oder einen Simpler laden                               |
| `devices`                                        | Gerätepfade, VST/AU-Grenzen und Plug-ins, die mit [voller Kontrolle](/guide/plugins) hinzugefügt wurden                                                                      |
| `plugins-and-max-devices`                        | VST/AU-Plug-ins, Max-for-Live-Geräte und Presets laden; wird nur gesendet, solange das [Remote Script](/guide/remote-script) von Producer Pal läuft                          |
| `devices-write`                                  | Wie Parameterwerte beim Schreiben einrasten, Simpler- und Drum-Rack-Instrumente bauen, Samples laden und MIDI-CCs über CC Control erreichen                                  |
| `specialized-devices`                            | Die zusätzlichen Regler, die bestimmte native Geräte bieten (Drift, Wavetable, EQ Eight…)                                                                                    |
| `clip-listening`                                 | Wann ein Clip angehört und wann er mit dem PPal Analyzer oder Code gemessen werden soll; wird nur gesendet, solange [Sample Audio](/features/tools#sample-audio) an ist      |
| `audio-analysis`                                 | Spuren mit dem PPal Analyzer messen, für Tipps zum Mixing; wird nur gesendet, solange das [Remote Script](/guide/remote-script) von Producer Pal läuft                       |
| `arrangement`                                    | Was eine Position im Arrangement bedeutet: Taktart des Songs vs. Taktart des Clips                                                                                           |
| `arrangement-write`                              | Clips auf der Arrangement-Zeitleiste verschieben und teilen, und Take-Lanes                                                                                                  |
| `arrangement-basic`                              | Was eine Take-Lane ist und wie ein Pfad sie benennt, im Small Model Mode                                                                                                     |
| `automation`                                     | Automations-Hüllkurven von Clips lesen; wird nur gesendet, solange das [Remote Script](/guide/remote-script) von Producer Pal läuft                                          |
| `automation-write`                               | Automations-Hüllkurven von Clips schreiben und Audio-Clips in eine neue Spur umwandeln, mit derselben Bedingung für das Remote Script                                        |
| `object-paths` / `object-paths-basic`            | Spuren und Szenen per Pfad ansprechen: `t0`, `s0`, `rt0`, `mt`, die `+`-Schreibweisen, die etwas erzeugen, und wie eine Zahl, die du nennst, einem davon zugeordnet wird     |
| `working-with-live`                              | Gewohnheiten für Session und Arrangement, Wiedergabe, die Reihenfolge voneinander abhängiger Aufrufe und allgemeine Tipps zum Musikmachen                                    |
| `context-standard` / `context-basic`             | [Kontext & Gedächtnis](/guide/context): die Projekt-, die globale und die Gedächtnis-Ebene                                                                                   |
| `history`                                        | Rückgängig und Wiederholen mit dem Manage-Tool: was ein Schritt ist, und dass die KI sagt, was sie rückgängig macht, und vorher fragt, falls du selbst etwas bearbeitet hast |
| `getting-help`                                   | Was die KI dir sagt, wenn eine Anfrage außerhalb der Möglichkeiten von Producer Pal liegt                                                                                    |
| `getting-help-basic`                             | Die Audio-Grenzen, die man offen ansprechen sollte, im Small Model Mode                                                                                                      |
| `barbeat-standard` / `barbeat-basic`             | Die Anleitung zur bar\|beat-Notennotation (Standardnotation)                                                                                                                 |
| `barbeat-standard-write` / `barbeat-basic-write` | Die bar\|beat-Syntax, die nur zum _Schreiben_ von Noten dient: Wiederholungen, Klammern, Takte kopieren, Beispiele                                                           |
| `stark-standard` / `stark-basic`                 | Die Anleitung zur stark-Notennotation                                                                                                                                        |
| `stark-standard-write` / `stark-basic-write`     | Stark-Akkordsymbole (`Am`, `G7`, `Ebm7`), nur bei der Eingabe, da das Zurücklesen die einzelnen Noten liefert                                                                |
| `midi-json`                                      | Die Anleitung zur midi-json-Notennotation                                                                                                                                    |

::: warning Fragmentnamen in 2.1.0 geändert

Die `core-*`-Fragmente (`core-transforms`, `core-devices`,
`core-context-standard`, …) wurden neu in die Liste oben aufgeteilt, und
`midi-json-standard` / `midi-json-basic` wurden zu einem einzigen `midi-json`
zusammengefasst. Wenn du eines davon angepasst hast, wird seine Datei in
`~/.producer-pal/skills/` nicht mehr verwendet. Producer Pal warnt davor in der
Ansicht **Preview** der Skills und im Max-Fenster. Kopiere deine Änderungen in
das neue Fragment, das diesen Inhalt jetzt abdeckt, und lösche die alte Datei.

Auch die Notations-Anleitungen wurden zweigeteilt: Die `-write`-Fragmente oben
wurden aus `barbeat-standard`, `barbeat-basic`, `stark-standard` und
`stark-basic` herausgelöst. Eine Überschreibung eines dieser Fragmente wird
weiterhin geladen, enthält aber eine Kopie des Inhalts zum Schreiben, der jetzt
separat mitkommt, sodass das Modell ihn doppelt liest. Producer Pal markiert das
am Fragment selbst im Skills-Editor und auch in der Ansicht **Preview**. Lösche
die doppelten Abschnitte aus deiner Überschreibung oder überschreib auch das
zugehörige `-write`-Fragment.

:::

## Fragmente bearbeiten {#editing-fragments}

**In der Chat-Oberfläche:** Öffne den [Kontext-Editor](/guide/context) (die
Schaltfläche **Context** in der Kopfzeile) und wechsle zum Tab **Skills**. Wähle
ein Fragment aus dem Dropdown. Sie sind nach Dateinamen aufgelistet
(`devices.md`), also dem Namen, den ihre `@include`-Zeile verwendet, mit Titel
und Erklärung des Fragments daneben. Es zeigt zunächst den Standard von Producer
Pal, und sobald du hineintippst, wird daraus deine eigene Überschreibung, die
beim Tippen automatisch gespeichert wird. Der Papierkorb-Button setzt ein
Fragment zurück und löscht deine Überschreibung. Die Checkbox **Include** neben
dem Dropdown nimmt ein Fragment ganz aus den Skills heraus. Im Dropdown markiert
✕ ein abgeschaltetes Fragment, ✎ ein angepasstes und ⚠ eines, dessen eingebaute
Version sich geändert hat, seit du es übernommen hast. **Preview** zeigt die
fertig zusammengesetzten Skills genau so, wie die KI sie bekommt. Screenshots
findest du unter [Kontext & Gedächtnis](/guide/context#skills).

**Auf der Festplatte:** Überschreibungen sind einfache Markdown-Dateien in
`~/.producer-pal/skills/`, benannt nach dem Fragment (`devices.md`,
`standard.md`, …). Dass die Datei existiert, ist die Überschreibung; lösche die
Datei, um zurückzusetzen. Ein Fragment wird durch eine Zeile `enabled: false` im
Frontmatter dieser Datei abgeschaltet. Ein abgeschaltetes Fragment ohne
Überschreibung ist also eine Datei, die nur Folgendes enthält:

```
---
enabled: false
---
```

Bearbeite sie mit einem beliebigen Editor. Die Chat-Oberfläche und externe
MCP-Clients übernehmen Änderungen beim nächsten Gespräch.

### Die `@include`-Direktive {#the-include-directive}

Im Dokument **Full skills** wird eine Zeile wie:

```
@include "./devices.md"
```

durch dieses Fragment ersetzt (deine Überschreibung, falls vorhanden, sonst die
eingebaute Version). Ein paar Regeln:

- `{notation}` in einem Namen wird durch die aktive Notation ersetzt, z. B. wird
  `@include "./{notation}-standard.md"` standardmäßig zu `barbeat-standard.md`
  aufgelöst.
- **Includes lassen sich nicht verschachteln.** Nur das Dokument Full skills
  darf Fragmente einbinden; ein `@include` innerhalb eines Fragments wird mit
  einer Warnung übersprungen. Deshalb stimmt „lösch diese Zeile, spar diese
  Tokens“: Eine Zeile ist immer genau ein Fragment.
- Ein Include, das ein nicht existierendes Fragment nennt, wird zu nichts
  aufgelöst, mit einer Warnung, damit ein Tippfehler (oder ein durch ein Update
  umbenanntes Fragment) deine Skills nicht unbemerkt kürzt.
- Du kannst eigene Dateien einbinden: Leg `my-style.md` in
  `~/.producer-pal/skills/` und füge `@include "./my-style.md"` zum Dokument
  Full skills hinzu.
- Unterordner funktionieren: Eine Datei unter
  `~/.producer-pal/skills/drums/backbeat.md` wird als
  `@include "./drums/backbeat.md"` eingebunden.
- Namen sind auf den Skills-Ordner beschränkt, ein Verweis kann ihn also nicht
  mit `..`, `~` oder einem führenden `/` verlassen.

## Nicht benötigte Skills kürzen {#trimming-skills-you-don-t-need}

::: tip Ein Tool abzuschalten kürzt schon seine Skills

Die Fragmente sind entlang der Tools geschnitten. Schaltest du ein Tool ab,
fällt das Fragment, das es erklärt, automatisch weg, egal wo du es abgeschaltet
hast: im Tab Tools der [Chat-Oberfläche](/guide/chat-ui#tools) (pro Preset und
pro Subagent) oder in der Tool-Liste, mit der ein externer MCP-Client
konfiguriert ist. Schalte die Library-Suche ab, und die Library-Anleitung fehlt
in den Skills dieses Gesprächs. Auch die Richtung zählt: Ein Gespräch, das Clips
lesen, aber nicht erstellen oder ändern kann, behält das bar\|beat-Notenformat
und lässt die Syntax weg, die nur zum Schreiben von Noten dient. Greif zum
manuellen Kürzen unten für Bereiche, die wegfallen sollen, während du das Tool
behältst.

:::

Wenn du einen ganzen Bereich von Producer Pal nie nutzt, entferne seine
Anleitung: Wähle das Fragment im Tab Skills und entferne den Haken bei
**Include**. Alles, was du behältst, folgt weiter den eingebauten Versionen, und
wenn du ein Fragment abschaltest, bleibt jede Überschreibung erhalten, die du
dafür geschrieben hast. Setz den Haken wieder, und es ist zurück.

| Wenn du nie…                                                            | Schalte ab                                                                                                                                                                      |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ratchets, Echos oder Wellenform-Modulation nutzt                        | `transforms-generative`                                                                                                                                                         |
| Noten bearbeitest, löschst oder entfernst, die schon in einem Clip sind | `transforms-editing`                                                                                                                                                            |
| Swing, Quantisierung oder Mathematik auf Notenwerte anwendest           | `transforms-expressions` **und** `transforms-generative`                                                                                                                        |
| Transforms nutzt, um Noten/Audioparameter zu bearbeiten                 | `transforms-core` **und** die anderen `transforms-`-Fragmente; der Bereich gehört zusammen                                                                                      |
| Lives Library mit der KI durchsuchst                                    | `library`                                                                                                                                                                       |
| Drift, Wavetable, EQ Eight… mit der KI bearbeitest                      | `specialized-devices`                                                                                                                                                           |
| Simpler- oder Drum-Rack-Instrumente mit der KI baust                    | `devices-write`                                                                                                                                                                 |
| Geräte überhaupt mit der KI anfasst                                     | `devices`, `devices-write`, `plugins-and-max-devices` **und** `specialized-devices`                                                                                             |
| die KI Clips verschieben oder Takes im Arrangement aufnehmen lässt      | `arrangement-write`                                                                                                                                                             |
| mit der KI in der Arrangement-Ansicht arbeitest                         | `arrangement` **und** `arrangement-write`                                                                                                                                       |
| Projekt-/globalen Kontext oder Gedächtnis nutzt                         | `context-standard`                                                                                                                                                              |
| neue MIDI-Noten anforderst, sie aber trotzdem zurücklesen willst        | die Schreibhälfte für deine Notation und deinen Modus (z. B. `barbeat-standard-write`, `stark-basic-write`); midi-json hat keine, da es in beide Richtungen dasselbe Format ist |
| überhaupt MIDI-Noten schreibst oder bearbeitest                         | die Notations-Anleitung für deine Notation, samt Schreibhälfte (z. B. `barbeat-standard` **und** `barbeat-standard-write`)                                                      |

Dieselben Kürzungen von Hand: Überschreibe das Fragment **Full skills
(standard)** und lösche die `@include`-Zeile eines Fragments. Das ist der Weg,
wenn du außerdem Abschnitte umsortieren oder eigene hinzufügen willst, und die
einzige Möglichkeit, die Full-skills-Dokumente selbst zu kürzen. Sie haben keine
Checkbox **Include**, denn schaltet man eines ab, hätte die KI gar keine Skills
mehr.

::: warning Manche Fragmente brauchen ein anderes

Einige Fragmente vermitteln ein Vokabular, dessen Syntax woanders steht. Die
anderen Transform-Anleitungen bauen alle auf `transforms-core` auf; behältst du
`transforms-generative` ohne es, kennt die KI `ratchet()` und die Wellenformen,
aber nicht die Form eines Transforms, und das ist schlimmer, als alle
wegzulassen. `devices-write`, `plugins-and-max-devices` und
`specialized-devices` liegen auf dieselbe Weise innerhalb von `devices`, ebenso
`arrangement-write` innerhalb von `arrangement` und `automation-write` innerhalb
von `automation`. Auch die Schreibhälfte jeder Notation liegt innerhalb ihrer
eigenen Anleitung: `barbeat-standard-write` innerhalb von `barbeat-standard`,
`stark-basic-write` innerhalb von `stark-basic` und so weiter. Deshalb sind die
Zeilen oben vom Spezifischsten zum Allgemeinsten geordnet und sagen, welche
Fragmente zusammengehören.

`time-and-values` reicht am weitesten: Es definiert die Einheiten, in denen
alles andere zählt, dazu die Oktav-Konvention (C3 = MIDI 60). Die
bar|beat-Anleitung, `transforms-core`, `devices` und `working-with-live` stützen
sich alle darauf, also lass es am besten an.

Wenn du doch ein Fragment weglässt, das ein anderes braucht, sagt Producer Pal
Bescheid: Die Ansicht **Preview** der Skills zeigt eine Warnung, und das
Max-Fenster auch.

:::

::: tip Prüf das Ergebnis

Nutze nach dem Bearbeiten die Ansicht **Preview** im Tab Skills, um das
zusammengesetzte Dokument zu sehen, und starte ein neues Gespräch, damit die
Änderung wirkt. Die Vorschau steht standardmäßig auf **Enabled tools only**, der
gefilterten Ansicht, die ein Chat bekommt; entferne den Haken, um das ganze
Dokument zu sehen, also das, was ein externer MCP-Client mit allen Tools
bekommt.

:::

::: warning Was das Überschreiben des Full-skills-Dokuments einfriert

Wenn du `standard` überschreibst, friert _die Liste selbst_ auf dem Stand deiner
Kopie ein: Fügt ein künftiges Release ein neues Fragment hinzu, enthält dein
Dokument es erst, wenn du zurücksetzt oder es neu übernimmst. Die Fragmente, die
du weiter per `@include` einbindest, sind nicht betroffen; sie lösen weiterhin
zu den neuesten eingebauten Versionen auf. Um zu ändern, was ein Abschnitt
_sagt_, überschreib dieses Fragment statt des Full-skills-Dokuments.

:::

::: details Small Model Mode

Der Small Model Mode nutzt das Dokument `basic`, das schon stark gekürzt ist: Es
bindet die Notations-Anleitung samt Schreibhälfte, `object-paths-basic`,
`transforms-basic`, `arrangement-basic`, das Kontext-Fragment und
`getting-help-basic` ein und schreibt eine kurze Liste allgemeiner Regeln direkt
hinein. Um ihn anzupassen, überschreib auf dieselbe Weise `basic` (oder die
`*-basic`-Fragmente für Notation, Objektpfade, Transforms, Arrangement, Kontext
und Hilfe).

:::
