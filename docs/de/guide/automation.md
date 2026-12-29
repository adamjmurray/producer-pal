---
title: Clip-Automation mit KI in Ableton Live
description:
  Lass Producer Pal Lautstärke, Panorama, Sends und Geräteparameter in Session-
  und Arrangement-Clips automatisieren. Was es kann, was nicht und wie du
  fragst.
sourceHash: "b009c416f260e44a"
---

# Clip-Automation {#clip-automation}

Producer Pal kann Automation in deinen Clips lesen und schreiben: im Mixer
**Lautstärke**, **Panorama** und **Sends** sowie **Geräteparameter**. Sag
einfach in normalen Worten, was du willst, etwa „blende das Pad über die ersten
vier Takte ein“.

Dafür brauchst du das [Remote Script](/guide/remote-script). Zum Schreiben von
Automation brauchst du außerdem Live 12.4 oder neuer. In Live 12.3 funktionieren
Lesen und Löschen trotzdem.

## Session-Clips {#session-clips}

Ein Session-Clip enthält seine eigene Automation (Clip-Hüllkurven). Producer Pal
kann sie lesen, schreiben und löschen, und sie wandert mit, wenn du den Clip
duplizierst.

Beim Lesen erfährst du, wenn die Hüllkurven eines nicht gewarpten Audio-Clips
nicht abgespielt werden und wenn ein Clip Hüllkurven hat, die Producer Pal nicht
sehen kann (Modulation, Gain oder MIDI-CC).

## Arrangement-Clips {#arrangement-clips}

Du kannst auch in Arrangement-Clips Automation schreiben. Im Arrangement gehört
Automation zur _Spur_, nicht zum Clip. Deshalb schreibt Producer Pal die
Automationsspur der Spur genau über die Länge des Clips. Daraus folgt einiges:

- **Es kann die Punkte nicht zurücklesen oder löschen.** Lives API zeigt die
  Arrangement-Automation einer Spur nicht (Producer Pal kann erkennen, welche
  Parameter eine Automationsspur haben). Um sie zu ändern, schreib sie neu: Das
  überschreibt die Automationsspur über die Länge des Clips. Nach dem Ende des
  Clips kehrt sie zu ihrem alten Wert zurück.
- **Die Automation bleibt auf der Spur.** Wenn du den Clip verschiebst, bleibt
  die Automation, wo sie war. Automatisiere das Arrangement zuletzt, wenn sich
  die Clips nicht mehr bewegen.
- **Der Clip bekommt eine neue ID.** Der Clip selbst (Noten, Audio,
  Einstellungen) bleibt erhalten.
- **Schalte vorher Lock Envelopes aus.** Ist **Options > Lock Envelopes** an,
  lässt Live die Automation, wo sie ist, und Producer Pals Schreibvorgänge
  erreichen die Spur nicht. Producer Pal sagt Bescheid, wenn es das erkennen
  kann, aber das kann es nicht immer: Wenn scheinbar nichts passiert, prüf diese
  Einstellung. Dasselbe gilt, wenn du einen automatisierten Session-Clip ins
  Arrangement kopierst.

Wenn du einen automatisierten Session-Clip ins Arrangement kopierst, wird seine
Automation ebenfalls auf die Spur geschrieben, über die Länge der Kopie. Für
jeden Parameter, den der Clip automatisiert, ersetzt das, was die
Automationsspur dort enthielt. Die Automationsspuren anderer Parameter und die
Automationsspur außerhalb dieses Bereichs bleiben erhalten. Ist die Kopie länger
als der Clip, wiederholt sich seine Automation, so wie bei der Wiedergabe.

### Überschriebene Automation {#overridden-automation}

Wenn du einen Parameter von Hand bewegst oder einen neuen Wert für einen
Parameter mit Arrangement-Automation verlangst, ignoriert Live die ganze
Automationsspur, bis du **Re-Enable Automation** drückst. Producer Pal sagt
Bescheid, wenn ein Schreibvorgang das auslöst. Wenn du eine neue Hüllkurve
schreibst, wird die Automation des Parameters automatisch wieder aktiviert.

Mehr dazu:
[Arrangement-Automation ersetzt die Automationsspur über dem Clip](/features/limitations#arrangement-automation-replaces-the-lane-over-the-clip)
und
[Manche Verschiebungen verwerfen Clip-Hüllkurven](/features/limitations#some-moves-drop-clip-envelopes).

## Plug-ins mit voller Kontrolle {#hosted-plug-ins}

Auch Parameter eines Plug-ins, das mit [voller Kontrolle](/guide/plugins)
hinzugefügt wurde, lassen sich automatisieren. Live zeigt sie unter allgemeinen
Slot-Namen wie „Slot 002“. Siehe
[Volle Plug-in-Kontrolle: Automation](/guide/plugins#automation).

## Ausdruck pro Note (MPE) {#mpe}

Producer Pal kann eine einzelne Note eines Akkords biegen, drücken oder gleiten
lassen, während die anderen bleiben, wie sie sind. Dafür nutzt es den **PPal MPE
Adapter**, einen Max-for-Live-MIDI-Effekt mit eigenen Bend-, Pressure- und
Slide-Parametern für jede Tonhöhe. Die Kurven sind ganz normale Clip-Automation
auf diesen Parametern.

Neben dem Remote Script und Live 12.4 brauchst du:

- **Ein Instrument, das MPE unterstützt**, etwa Wavetable, auf derselben Spur
  hinter dem Adapter. Die KI kann den Adapter für dich hinzufügen.
- **Den Adapter in deiner User Library.** Er wird mit Producer Pal installiert.
  Fehlt er, installiere ihn in der Chat-Oberfläche über **Settings →
  Installation** oder bitte die KI, Producer Pal zu installieren.
- **Einen passenden Bend-Bereich.** Die **Bend Range** des Adapters (1 bis 48
  Halbtöne, standardmäßig 48) muss dem Bend-Bereich pro Note des Instruments
  entsprechen, sonst landen Bends auf der falschen Tonhöhe.

Gut zu wissen:

- **Eine Kurve gehört zu einer Tonhöhe, nicht zu einer Note.** Sie formt jede
  Note dieser Tonhöhe im Clip, solange sie läuft. Wenn du die Noten
  transponierst, bleiben die Kurven auf den alten Tonhöhen.
- **Sie ist dafür gedacht, MPE zu ergänzen, das schon in den Noten steckt**,
  aufgenommen mit einem Controller oder in Live gezeichnet. Producer Pal kann
  dieses MPE nicht sehen oder bearbeiten, und
  [manche Notenänderungen entfernen es](/features/limitations#replacing-a-note-removes-its-mpe).
  Die Kurven des Adapters sind nicht in den Noten gespeichert, daher bleiben sie
  bei Notenänderungen unberührt.
- **Wenn du den Clip auf eine andere Spur kopierst, gehen die Kurven verloren**,
  wie bei jeder Geräteautomation. Wenn du die ganze Spur duplizierst, bleiben
  sie erhalten.
- **Das Timing ist nicht samplegenau.** Die Werte werden alle 10 ms
  aktualisiert.

## Probier mal {#try-asking}

- „Lies die Automation des Clips auf Spur 2, Szene 1.“
- „Blende die Lautstärke des Pad-Clips über die ersten vier Takte ein.“
- „Fahr die Frequenz des Auto Filter im Bass-Clip über alle acht Takte nach
  oben.“
- „Schwenk den Hi-Hat-Clip langsam von links nach rechts.“
- „Füge im letzten Takt des Gesangs-Clips ein Anschwellen auf Send 1 hinzu.“
- „Lösch die Lautstärke-Automation in diesem Session-Clip.“
- „Bieg nur die oberste Note dieses Akkords über den ersten Takt zwei Halbtöne
  nach oben.“
- „Füge dem E3 im Pad-Clip ein langsames Anschwellen des Drucks hinzu.“

## So wird es geschrieben {#how-it-s-written}

Für Neugierige: Die KI schreibt jede Automationszeile als Parameter plus eine
Liste von Punkten und nutzt dabei dieselben `bar|beat`-Positionen wie bei Noten.
Punkte werden so verbunden:

| Verbinder | Bedeutung                                                                                           |
| --------- | --------------------------------------------------------------------------------------------------- |
| `/`       | gerade Rampe zum nächsten Punkt                                                                     |
| `_`       | Wert halten, dann am nächsten Punkt springen                                                        |
| `~N`      | gekrümmte Rampe, `N` von -1 bis 1: bei positivem Wert über der Geraden, bei negativem Wert darunter |

Zum Beispiel steigt `1|1 0 / 3|1 0.8 _ 4|1 0.2 ~0.5 5|1 1` über zwei Takte von 0
auf 0.8, hält das bis Takt 4, springt auf 0.2 und steigt dann in einer Kurve bis
Takt 5 auf 1.

- **Ein einfacher Wert ist ein Rohwert**, meist 0 bis 1, nicht die Einheiten,
  die Live anzeigt (Hz bei einem Filter, ein Prozentwert). Mixer-Lautstärke 0.85
  entspricht 0 dB. Panorama reicht von -1 (ganz links) bis 1 (ganz rechts).
- **Ein Wert in Klammern ist das, was Live anzeigt**:
  `1|1 (-12 dB) / 3|1 (0 dB)`, `(2 kHz)` oder eine Option mit Namen wie
  `(High-pass)`. Eine Rampe zwischen zwei solchen Werten ist trotzdem eine
  Gerade in Rohwerten und wirkt in Lives Einheiten daher eventuell nicht gerade.
- **Modulationsrad, Pitch Bend und andere MIDI-CCs** werden über Lives
  MIDI-Effekt CC Control automatisiert, der vor dem Instrument liegt. Seine
  Werte nutzen den MIDI-Bereich (0 bis 127, Pitch Bend -64 bis 64), nicht 0
  bis 1.
- **Jede Zeile ersetzt die ganze Hüllkurve dieses Parameters.** In einem
  Session-Clip löscht eine leere Zeile sie.
- **In einem Arrangement-Clip** ist Takt 1 dort, wo der Clip beginnt. Die Punkte
  laufen einmal über den Clip, egal wie er loopt.
- **Session-Audio-Clips müssen gewarpt sein.** Ein nicht gewarpter Audio-Clip
  kann keine Hüllkurven abspielen, daher wird das Schreiben abgelehnt, bis Warp
  eingeschaltet ist. Arrangement-Clips brauchen das nicht, weil ihre Automation
  auf der Spur liegt.

Die Tool-Einstellungen sind `include: ["envelopes"]` bei
[Read Clip](/features/tools#ppal-read-clip) und `envelopes` bei
[Update Clip](/features/tools#ppal-update-clip). Hüllkurven lesen funktioniert
nur bei Session-Clips.
