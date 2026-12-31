---
title: Volle Plug-in-Kontrolle
description:
  Lass Producer Pal jeden Parameter eines VST3-, AU- oder VST2-Plug-ins lesen,
  setzen und automatisieren, ohne Zuweisung von Hand. Voraussetzungen und
  Grenzen.
sourceHash: "f0673d17b0689f38"
---

# Volle Plug-in-Kontrolle {#full-plug-in-control}

Live lässt Producer Pal nur an die Plug-in-Parameter heran, die du im
Configure-Modus von Hand zuweist (siehe
[Einschränkungen](/features/limitations#vst-au-plug-in-internals-can-t-be-controlled-directly)).
Ein Plug-in, das mit **voller Kontrolle** hinzugefügt wird, hat diese Grenze
nicht: Die KI kann jeden Parameter lesen, setzen und automatisieren, ohne
Zuweisung.

Dazu wird das Plug-in in einem Wrapper geladen, einem eigenen
Max-for-Live-Gerät, das mit Producer Pal installiert wird.

Bitte darum, wenn du ein Plug-in hinzufügst, etwa „füge Serum 2 mit voller
Kontrolle zur Bass-Spur hinzu“. Die KI nutzt es auch von sich aus, wenn du sie
bittest, die Parameter eines Plug-ins zu setzen oder zu automatisieren.

Der Haken liegt bei der Automation: Ein Parameter braucht einen der Slots des
Wrappers, bevor er automatisiert werden kann, und Live zeigt die
Automationsspuren als „Slot 001“ usw. statt mit dem Namen des Parameters an.
Siehe [Automation](#automation) unten.

## Was du brauchst {#what-you-need}

- Das [Remote Script](/guide/remote-script)
- Live 12.4 oder neuer
- Die beiden Wrapper-Geräte **PPal Plug-in Effect** und **PPal Plug-in
  Instrument**. Sie werden mit Producer Pal in deine User Library installiert.
  Fehlt eins, installiere es in der Chat-Oberfläche unter **Settings →
  Installation** oder bitte die KI, Producer Pal zu installieren. Es kann ein
  paar Sekunden dauern, bis Lives Browser sie sieht.

## Was funktioniert {#what-works}

- **Formate:** VST3-, AU- und VST2-Instrumente und -Effekte. Ist ein Plug-in in
  mehreren Formaten installiert, nutzt Producer Pal VST3, dann AU, dann VST2.
  Nenne ein Format beim Namen, um stattdessen dieses zu laden.
- **Jeder Parameter**, gelesen und gesetzt in den Einheiten des Plug-ins, als
  Zahl oder als der Text, den es anzeigt (`"1/16"`, `"-6 dB"`). Ein Wert, den
  das Plug-in nie anzeigt, oder einer in einer Einheit, die es nicht verwendet
  (`"500 ms"` bei einer Frequenz), wird abgelehnt, zusammen mit dem, was es
  anzeigt. Eine falsche Einheit kann bei Einstellungen, die bloße Zahlen oder
  Notenlängen anzeigen,
  [durchrutschen](/support/known-issues#a-value-in-the-wrong-unit-can-be-set-without-a-warning).
  Gibt ein Plug-in mehreren Parametern denselben Namen, nummeriert Producer Pal
  die Wiederholungen: „Attack“, „Attack (2)“.
- **Automation:** Die KI kann die Parameter des Plug-ins in Clips
  automatisieren. Siehe [Automation](#automation) unten.
- **Plug-in-Fenster:** Der Wrapper hat einen **Open Plug-in**-Button, der das
  eigene Fenster des Plug-ins öffnet. Wenn du das Gerät umbenennst, zeigt der
  Wrapper zusätzlich den Namen des Plug-ins neben dem Button an.
- **Speichern:** Die Einstellungen des Plug-ins werden mit deinem Set
  gespeichert, und eine duplizierte Spur oder ein dupliziertes Gerät behält sie.
- **Racks:** Ein Plug-in mit voller Kontrolle kann in einer Rack-Kette sitzen.
- **Latenz:** Live gleicht die Latenz des Plug-ins aus und passt sich an, wenn
  das Plug-in sie ändert.

## Grenzen {#limits}

- **Ein Plug-in, das schon in deinem Set ist, lässt sich nicht auf volle
  Kontrolle umstellen, und auch nicht zurück.** Lives API kann die Einstellungen
  eines normal geladenen Plug-ins weder lesen noch setzen, sie würden also nicht
  übernommen. Zum Umstellen speichere im eigenen Fenster des Plug-ins ein
  Preset, bitte die KI, das Plug-in auf die andere Art hinzuzufügen, lade das
  Preset im neuen und lösche das alte.
- **Ein Plug-in, das bei laufendem Live installiert wurde,** kann in Lives
  Browser auftauchen, bevor Lives Plug-in-Datenbank es kennt. Starte Live neu,
  um ein neues VST3- oder VST2-Plug-in mit voller Kontrolle hinzuzufügen.
- **Nur Stereo.** Live bekommt die ersten beiden Ausgänge eines
  Multi-Output-Instruments, und ein Effekt bekommt keinen Sidechain-Eingang.
- **Nur, was das Plug-in freigibt.** Producer Pal erreicht die Parameter, die
  ein Plug-in einem Host anbietet. Alles andere, auch das Laden der Presets des
  Plug-ins, gibt es nur im eigenen Fenster des Plug-ins.
- **Nicht unterstützt:** AUv3-Plug-ins, VST2-Shell-Plug-ins (etwa WaveShell von
  Waves) und AU-MIDI-Effekte.
- **Ignoriert ein Plug-in beim Öffnen des Sets seinen gespeicherten Zustand,**
  bleibt dieser Zustand erhalten, bis du das Plug-in änderst: Dann wird deine
  Änderung gespeichert und ersetzt den gespeicherten Sound. Klingt es falsch,
  öffne das Set erneut, bevor du etwas änderst.
- **Rückgängig** stellt den gesamten vorherigen Zustand des Plug-ins auf einmal
  wieder her, nicht einen Parameter nach dem anderen.
- **Einen Wert zu setzen, fährt den Parameter durch.** Um einen Wert in den
  Einheiten des Plug-ins zu setzen, bewegt Producer Pal den Parameter kurz durch
  seinen Bereich, um ihn zu finden. Das kann man hören, wenn gerade Sound durch
  das Plug-in läuft. Ein Button-Parameter wie „Next Preset“ würde auf jeden
  Schritt reagieren, deshalb sind [einige gesperrt](#blocked-parameters).
- **Ein Set teilen:** Die andere Person braucht Max for Live, das Plug-in und
  das Wrapper-Gerät. Lives **Collect All and Save** kopiert die Wrapper, die das
  Set verwendet, in seinen Projektordner, solange dort die Option für die User
  Library eingeschaltet ist (Lives Standard). Diese Kopien verhindern, dass in
  diesem Set neue Plug-ins mit voller Kontrolle hinzugefügt werden: siehe
  [Bekannte Probleme](/support/known-issues#full-control-fails-after-collect-all-and-save).

## Gesperrte Parameter {#blocked-parameters}

Manche Plug-ins, etwa die von Arturia, haben Parameter, die wie Buttons wirken:
nächstes Preset oder zu den Favoriten hinzufügen. Einen davon zu setzen, würde
ihn über 100-mal drücken, deshalb weigert sich Producer Pal, einen Parameter zu
setzen, der „preset“ im Namen hat.

Was gesperrt ist, kannst du in `~/.producer-pal/settings.json` ändern. Öffne die
Datei in einem Texteditor oder lege sie an, falls es sie noch nicht gibt, und
behalte alles, was schon darin steht:

```json
{
  "blockedPluginParams": ["preset", "randomize"]
}
```

- Ein Parameter ist gesperrt, wenn sein Name einen dieser Begriffe enthält, egal
  ob groß oder klein geschrieben.
- Deine Liste ersetzt die eingebaute, also lass `"preset"` darin, es sei denn,
  Preset-Parameter sollen gesetzt werden. Eine leere Liste (`[]`) sperrt nichts.
- Um eine Änderung zu übernehmen, klicke im Tab **Setup** des Geräts auf
  **Stop** und dann auf **Start**. Eine Liste, die sich nicht verwenden lässt,
  wird in der Max-Konsole gemeldet.
- Das braucht die Wrapper-Geräte aus Producer Pal 2.7.0 oder neuer.
- [Automation](#automation), die als einfache Werte von 0 bis 1 geschrieben ist,
  funktioniert weiterhin, weil dabei nicht nach dem Wert gesucht wird. Werte in
  den Einheiten des Plug-ins sind gesperrt.

## Automation {#automation}

Bitte Producer Pal, einen Parameter beim Namen zu automatisieren, etwa „fahr den
Cutoff über den Clip hinweg hoch“. Live kann nur seine eigenen Parameter
automatisieren, deshalb hat der Wrapper 128 Automations-Slots, und Producer Pal
weist jedem Parameter, den du automatisierst, einen davon zu. Du kannst auch
[selbst einen Slot zuweisen](#assign-a-slot-yourself-with-map). So oder so
kannst du seine Automationsspur von Hand bearbeiten.

- **Live zeigt Slot-Namen** wie „Slot 002“ in der Automationsauswahl, in den
  Köpfen der Automationsspuren, im Hüllkurven-Editor des Clips und auf Push. Um
  Automation von Hand zu zeichnen, schau ins Panel des Wrappers: Seine Regler
  zeigen die Slots jeweils 16 auf einmal (wähle eine Seite mit den Tabs), jeder
  beschriftet mit demselben Slot-Namen und dem Parameter, den er steuert.
- **Die Regler im Panel verhalten sich wie die des Plug-ins.** Ein Regler zeigt
  den aktuellen Wert des Parameters, egal was ihn bewegt hat, und wenn du einen
  drehst, änderst du den Parameter und seinen Slot. Regler für nicht zugewiesene
  Slots sind ausgegraut.
- **Alle 128 Slots stehen immer** in der Automationsauswahl.
- **Automationsspuren zeigen 0 bis 100 %**, nicht die Einheiten des Plug-ins.
- **Nenne Werte in den Einheiten des Plug-ins**, etwa „lass den Cutoff von 500
  Hz auf 2 kHz ansteigen“. Um herauszufinden, wo diese Werte liegen, bewegt
  Producer Pal den Parameter einen Augenblick und setzt ihn wieder zurück. Das
  kann man hören, wenn das Set gerade spielt.
- **Slots folgen dem Fenster des Plug-ins.** Drehst du dort an einem Regler oder
  lädst ein Preset, bewegt sich auch sein Slot in Live, sobald du aufhörst. Das
  rückgängig zu machen braucht zwei Schritte: Der erste stellt die Slots und das
  Plug-in zurück, der zweite scheint vielleicht nichts zu tun (er stellt den
  gespeicherten Zustand des Plug-ins wieder her). Ein Slot mit Automation behält
  seine Automation, und eine Änderung, während Live spielt, wird nicht in ihren
  Slot übernommen.
- **Während Live spielt**, wird eine Änderung an einem automatisierten Parameter
  im Fenster des Plug-ins möglicherweise erst mit dem Set gespeichert, wenn du
  bei gestopptem Live eine weitere Änderung machst. Ein Programmwechsel, während
  sich Automation bewegt, wird ein paar Sekunden nach dem Stoppen gespeichert,
  mit
  [einer Ausnahme](/support/known-issues#a-preset-picked-right-after-automated-playback-may-not-be-saved).

Diese Automation folgt denselben Regeln wie jede andere
[Clip-Automation](/guide/automation). Der Wrapper muss auf der Spur des Clips
selbst liegen.

### Einen Slot selbst mit Map zuweisen {#assign-a-slot-yourself-with-map}

1. Stoppe die Wiedergabe und klicke auf **Open Plug-in**, um das Fenster des
   Plug-ins zu öffnen.
2. Schalte **Map** im Panel des Wrappers ein.
3. Klicke auf einen Regler im Panel. Ein Rahmen zeigt, dass er auf ein
   Bedienelement wartet.
4. Bewege ein Bedienelement im Fenster des Plug-ins. Der Regler übernimmt diesen
   Parameter.

Der Regler wartet weiter. Hast du also das falsche Bedienelement erwischt,
bewege einfach ein anderes. Wenn du fertig bist, klicke auf einen anderen
Regler, um den nächsten Slot zuzuweisen, oder schalte **Map** aus. Lädst du ein
Preset, während ein Regler wartet, kann sich sein Parameter ebenfalls ändern.

Um einen Slot freizugeben, klicke bei eingeschaltetem **Map** auf seinen Regler
und dann auf das rote **X**. Seine Automation bleibt in Live, bewirkt aber
nichts, bis du den Slot wieder zuweist.

Ein Bedienelement, das schon einen Slot hat, wird nicht noch einmal gewählt. Die
Regler im Panel lassen sich nicht drehen, solange **Map** eingeschaltet ist.
