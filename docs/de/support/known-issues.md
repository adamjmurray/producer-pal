---
description:
  Bekannte Fehler in Producer Pal für Ableton Live, mit Workarounds, wo es
  welche gibt. Rückgängig-Verhalten, Bibliothekssuche, Plug-in-Einstellungen und
  mehr.
sourceHash: "1e58ac06165c42d3"
---

# Bekannte Probleme {#known-issues}

Bekannte Fehler und Ecken und Kanten.

::: tip Suchst du, was Producer Pal nicht kann?

Clip-Hüllkurven, die bei manchen Verschiebungen verloren gehen, das Innenleben
von VST/AU-Plug-ins, das Erkennen oder Erzeugen von Audio und Pitch-Maps für
Drums sind **[Einschränkungen](/features/limitations)**: Grenzen des Designs,
keine Fehler, deshalb stehen sie nicht hier.

:::

## Verhalten von Rückgängig/Wiederholen {#undo-redo-behavior}

Wenn das [Remote Script](/guide/remote-script) installiert ist, ist jeder
Tool-Aufruf von Producer Pal, der das Set ändert, ein eigener
Rückgängig-Schritt. Cmd+Z / Ctrl+Z macht also einen nach dem anderen rückgängig.
Eine Nachricht an die KI kann mehrere Tool-Aufrufe auslösen und damit mehrere
Rückgängig-Schritte. Die KI kann auch selbst rückgängig machen und wiederholen
(das [Manage](/features/tools#ppal-manage)-Tool). Dabei nutzt sie Lives eigenen
Verlauf, der auch deine Änderungen in Live enthält. Ein Rückgängig kann also
etwas zurücknehmen, das du selbst gemacht hast.

Einige Tool-Aufrufe sind zwei Rückgängig-Schritte, weil Live die Änderungen
nicht zusammenfasst:

- Das Umwandeln einer Spur oder eines Drum-Pads (in ein Drum Rack, in eine
  eigene Spur oder ein Simpler, in Slices auf ein Drum Rack verteilt) in einem
  Aufruf, der auch etwas anderes ändert, etwa einen Namen. Das sind zwei
  Schritte für alles, was umgewandelt wird.
- Das Ändern eines Parameters eines [gehosteten Plug-ins](/guide/plugins), der
  einen der Automationsslots des Wrappers belegt.

Ohne das Remote Script fasst Live alle Änderungen über die Live API zu einem
einzigen Rückgängig-Schritt zusammen, bis du mit Lives Oberfläche interagierst
(klicken, tippen usw.). Wenn du Producer Pal also mehrere Anfragen schickst,
ohne dazwischen in Live zu klicken, kann Cmd+Z / Ctrl+Z alles auf einmal
rückgängig machen. Umgekehrt können aufwendigere Vorgänge auf mehrere
Rückgängig-Schritte verteilt werden, sodass du eventuell mehrmals Rückgängig
drücken musst. Das liegt an Lives eigenem Rückgängig-Modell, wie es die Live API
bereitstellt.

**Workaround:** Installiere das Remote Script. Ohne es solltest du dein Live-Set
vor großen Änderungen speichern und zwischen den Anfragen irgendwo in Lives
Oberfläche klicken, wenn du getrennte Rückgängig-Schritte willst.

## Aktueller Projektkontext kann beim Geräte-Upgrade verloren gehen (Geräte vor 2.1.0) {#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices}

Dein **Projektkontext** steckt im Producer-Pal-Gerät und wandert so mit deinem
Live-Set. Eine neuere `.amxd` startet als frisches, leeres Gerät, deshalb ging
er bei einem Upgrade früher verloren. Version 2.1.0 behebt das mit einer
Sicherung: `Producer Pal Project Context.md`, gespeichert in deinem
Live-Projektordner. Eine Datei, die sich alle Sets darin teilen. Sie wird
automatisch wiederhergestellt, wenn die KI nach dem Upgrade zum ersten Mal ein
Tool nutzt. Wenn du das Gerät über die KI aktualisierst (das
[Manage](/features/tools#ppal-manage)-Tool), wird es an Ort und Stelle ersetzt
und der Kontext bleibt erhalten.

**Bei einem Upgrade von einem Gerät vor 2.1.0 gibt es nichts
wiederherzustellen.** Diese Geräte haben nie eine Sicherung geschrieben. Kopiere
den Kontext aus dem alten Gerät, bevor du es ersetzt.

Die Sicherung wird (neu) geschrieben, sobald sich der Kontext durch einen
Tool-Aufruf von Producer Pal, einen Chat oder eine Bearbeitung im Gerät oder in
der Chat-Oberfläche ändert. Ab 2.1.0 kann eine ganz bestimmte Abfolge den
neuesten Kontext trotzdem ungesichert lassen:

1. Du änderst den Projektkontext,
2. speicherst das Set zum **ersten Mal** oder mit **Save As** in einen neuen
   Projektordner,
3. und ersetzt das Gerät später durch eine neuere Version, ohne dass Producer
   Pal dazwischen aktiv war.

Die Sicherung liegt im Ordner des Projekts, und erst dieses erste Speichern legt
den Ordner an. Ein Max-for-Live-Gerät kann nicht zuverlässig erkennen, wann das
Live-Set gespeichert wird. Producer Pal kann die Sicherung also nur schreiben,
während es ohnehin etwas tut: einen Tool-Aufruf, einen Chat oder eine
Bearbeitung des Kontexts. Wenn nach diesem ersten Speichern nichts den Kontext
berührt, wurde dort noch keine Sicherung geschrieben.

**Sicherheitshalber:** Nutze Producer Pal nach dem Speichern und vor dem Upgrade
einmal. Jeder Chat, jeder Tool-Aufruf und jede Bearbeitung des Kontexts schreibt
die Sicherung.

**Direkt nach einem Upgrade sieht das Kontextfeld leer aus.** Die
Wiederherstellung läuft, wenn die KI zum ersten Mal ein Tool nutzt. Bis du einen
Chat startest, steht also noch nichts darin. Starte den Chat, und deine Notizen
sind wieder da. Wenn du vorher etwas in das leere Feld tippst, bleibt das
Getippte erhalten, aber die Sicherung bleibt unangetastet, bis du das Gerät das
nächste Mal lädst.

**Falls der Kontext nach einem Upgrade doch fehlt:** Kopiere ihn aus dem alten
Gerät, bevor du es entfernst, oder öffne eine von Lives automatischen
Projektsicherungen (Live behält mehrere).

## Bibliothekssuche findet neue Plug-ins und Samples nicht {#library-search-misses-new-plug-ins-and-samples}

Live speichert neue Einträge in der Bibliothek, etwa ein Sample, das du gerade
hinzugefügt hast, an einem Ort, den Producer Pal erst lesen kann, wenn Live
beendet wird. Bis dahin findet `ppal-library` sie nicht, obwohl Lives Browser
sie anzeigt. Ein Plug-in, das du beim Namen nennst, wird trotzdem geladen.

Bei Plug-ins ist es anders, wenn das [Remote Script](/guide/remote-script)
läuft: Dann kommt die Plug-in-Liste aus Lives Browser und ist aktuell. Ohne das
Remote Script hat die Plug-in-Liste dieselbe Verzögerung wie Samples.

**Workaround:** Beende Live und öffne es neu. Ein Set neu zu öffnen reicht
nicht.

## Manche Plug-in-Einstellungen lassen sich nicht in ihren eigenen Einheiten setzen {#some-plug-in-settings-can-t-be-set-in-their-own-units}

Manche Plug-ins, etwa ValhallaFreqEcho, verraten Live nicht, was eine
Einstellung bei anderen Werten anzeigen würde. Für diese Einstellungen kann
Producer Pal die eigenen Einheiten des Plug-ins (Hz, ms, %) nicht verwenden und
setzt sie deshalb auf Lives interner Skala, meist 0 bis 1. Die KI sieht, was das
Plug-in für den aktuellen Wert anzeigt („250 ms“, „Free“), kann aber nicht
direkt einen Wert ansteuern: Sie setzt eine Zahl, liest, was das Plug-in
anzeigt, und korrigiert. Bis ein exakter Wert sitzt, kann es ein paar Versuche
dauern.

**Workaround:** Füge das Plug-in mit [voller Kontrolle](/guide/plugins) hinzu.
Dann werden seine Parameter in ihren eigenen Einheiten gesetzt.

## Eine Änderung im eigenen Fenster mancher Plug-ins wird eventuell nicht gespeichert {#a-change-made-in-some-plug-ins-own-window-may-not-be-saved}

Bei Audio Modeling SWAM Violin 3 oder Baby Audio Crystalline, Super VHS oder
Comeback Kid, hinzugefügt mit [voller Kontrolle](/guide/plugins), kann eine
Änderung, die du im eigenen Fenster des Plug-ins machst, fehlen, nachdem du das
Set neu öffnest oder das Gerät duplizierst. Diese Plug-ins brauchen einen
Moment, um die Einstellungen zu aktualisieren, die sie speichern. Änderungen,
die Producer Pal macht, bleiben erhalten.

**Workaround:** Bitte Producer Pal nach deiner Änderung, irgendeine Einstellung
dieses Plug-ins zu setzen. Das speichert alle seine Einstellungen.

## Ein Wert in der falschen Einheit kann ohne Warnung gesetzt werden {#a-value-in-the-wrong-unit-can-be-set-without-a-warning}

Bei einem Plug-in, das mit [voller Kontrolle](/guide/plugins) hinzugefügt wurde,
wird ein Wert in einer Einheit, die die Einstellung nicht anzeigt, meist
abgelehnt. Er kann aber durchrutschen, wenn die Einstellung keine Einheit zeigt,
die Producer Pal kennt: nur reine Zahlen, nur Notenlängen (`1/16`) oder eine
seltenere Einheit wie `bar`, `x` oder `oct`. Producer Pal richtet sich dann nur
nach der Zahl. Zum Beispiel wird `500 ms` bei einer Rate, die `1/4` und `32 bar`
anzeigt, als 500 der Einheit gesetzt, die die Einstellung verwendet, und landet
auf ihrem höchsten Wert.

Bei einer Einstellung, die nur reine Zahlen anzeigt, passiert das nur, wenn die
Zahl innerhalb ihres Bereichs liegt. Außerhalb des Bereichs wird der Wert
abgelehnt.

Die KI erfährt, auf welchem Wert sie gelandet ist. Lag die Zahl außerhalb des
Bereichs der Einstellung, erfährt sie das meist auch. Andernfalls, wie im
Beispiel, erfährt sie nicht, dass der Wert von dem abweicht, was du verlangt
hast.

**Workaround:** Verlange den Wert so, wie das Plug-in ihn anzeigt, etwa `1/8`.

## Ein Preset, das direkt nach automatisierter Wiedergabe gewählt wird, wird eventuell nicht gespeichert {#a-preset-picked-right-after-automated-playback-may-not-be-saved}

Das betrifft ein Plug-in, das mit [voller Kontrolle](/guide/plugins) hinzugefügt
wurde und automatisierte Parameter hat. Wenn du im eigenen Fenster des Plug-ins
während der Wiedergabe oder wenige Sekunden nach dem Stoppen ein Preset wählst,
kann Producer Pal die Änderung verpassen. Das passiert vor allem, wenn das
Preset keine anderen Parameter als die automatisierten bewegt. Das Preset
spielt, aber beim erneuten Öffnen des Sets ist das alte wieder da. Das Laden
eines Samples oder Wavetables kann auf dieselbe Weise verpasst werden.

**Workaround:** Warte nach dem Stoppen ein paar Sekunden, bevor du das Preset
wählst. Wenn du es schon gewählt hast, dreh danach an irgendeinem Regler im
Fenster des Plug-ins: Das speichert die Einstellungen des Plug-ins, samt Preset.

## Volle Kontrolle schlägt nach Collect All and Save fehl {#full-control-fails-after-collect-all-and-save}

Ein Plug-in mit [voller Kontrolle](/guide/plugins) hinzuzufügen kann in einem
Set fehlschlagen, das mit Lives **Collect All and Save** gespeichert wurde, mit
der Fehlermeldung, dass der Name des Wrappers „matches 2 devices“. Mit
eingeschalteter User-Library-Option (Lives Standard) kopiert Collect All and
Save die Wrapper-Geräte in den Projektordner, und Lives Browser listet dann
jeden Wrapper zweimal unter demselben Namen. Plug-ins, die schon im Set sind,
funktionieren weiter. Eine Lösung ist geplant.

**Workaround:** Stelle im Dialog von Collect All and Save **Files from User
Library** auf **No**. Dann enthält der Projektordner die Wrapper nicht, und wer
das Set von dir bekommt, braucht Producer Pal. In einem Set, das die Kopien
schon enthält, lösche sie nicht: Die Plug-ins, die schon im Set sind, verwenden
sie.

## Ein Set zwischen macOS und Windows zu verschieben ist mit voller Kontrolle ungetestet {#moving-a-set-between-macos-and-windows-is-untested-with-full-control}

Ein Set mit einem VST3-Plug-in, das mit [voller Kontrolle](/guide/plugins)
hinzugefügt wurde, ist nicht getestet, wenn es auf macOS gespeichert und auf
Windows geöffnet wird oder umgekehrt. Das Plug-in lädt eventuell nicht oder
verliert seine Einstellungen.

**Workaround:** Behalte eine Kopie des Sets, bevor du es auf dem anderen System
öffnest.

## Ein Plug-in aus einem eigenen Ordner kann mit seinen Standardwerten neu öffnen {#a-plug-in-from-a-custom-folder-can-reopen-at-its-defaults}

Ein Plug-in, das mit [voller Kontrolle](/guide/plugins) hinzugefügt wurde, kann
beim erneuten Öffnen des Sets mit seinen Standardeinstellungen zurückkommen. Das
passiert, wenn das VST3 des Plug-ins in Lives eigenem Plug-in-Ordner liegt und
zusätzlich ein VST2 desselben Plug-ins mit demselben Namen installiert ist. Beim
erneuten Öffnen wird statt des VST3 das VST2 geladen, und das kann die
Einstellungen des VST3 nicht lesen. Ein Plug-in, das du gerade installiert oder
verschoben hast, kann sich genauso verhalten, bis Live es erkennt, was einen
oder zwei Neustarts dauern kann.

Deine Einstellungen bleiben im Set gespeichert, bis du an diesem Plug-in etwas
änderst. Eine Änderung speichert über sie hinweg.

**Workaround:** Lege das VST3 des Plug-ins in den Standard-Plug-in-Ordner des
Systems.

## Lives Speicher wächst bei sehr langen Sessions {#live-s-memory-grows-over-very-long-sessions}

Jede Anfrage belegt ein winziges bisschen von Lives Speicher, den Live erst beim
Beenden wieder freigibt. Bei normaler Nutzung kommt das nie in die Nähe eines
Problems. Wir haben einmal erlebt, dass Live nach zweieinhalb Tagen
ununterbrochener automatisierter Tests der Speicher ausging und es abstürzte.

**Workaround:** Wenn du Live tagelang laufen lässt und Producer Pal viel nutzt,
beende Live ab und zu und öffne es neu. Ein Set neu zu öffnen reicht nicht.

## Claude Desktop speichert Tool-Definitionen zwischen {#claude-desktop-caches-tool-definitions}

Wenn du im Max-for-Live-Gerät eine Einstellung änderst, die die
Tool-Definitionen neu schreibt (**small model mode**, die
**[Notation](/features/midi-notation)** oder
**[Sample Audio](/features/tools#sample-audio)**), während Claude Desktop läuft,
verwendet Claude Desktop weiter die zuvor zwischengespeicherten Definitionen.
Wenn du Claude Desktop zum Beispiel mit eingeschaltetem small model mode
startest und ihn dann ausschaltest, bleibt Claude Desktop im small model mode
hängen. Stellst du die Notation auf Stark um, schreibt es weiter bar|beat.

**Workaround:** Beende Claude Desktop vollständig (nicht nur das Fenster
schließen) und starte es neu, oder geh zu Settings → Desktop app → Extensions →
Producer Pal → Configure und schalte den Schalter „Enabled“ aus und wieder ein.

## `npx` schlägt im Quellcode-Repository fehl {#npx-fails-inside-the-source-repository}

Das betrifft nur Leute, die mit einem Klon des
[Quellcode-Repositorys](https://github.com/adamjmurray/producer-pal) arbeiten.
Eine normale Installation ist nicht betroffen.

Wenn dein KI-Tool `npx -y producer-pal` mit dem Repository als
Arbeitsverzeichnis ausführt, findet `npx` die lokale `package.json`, die
ebenfalls `producer-pal` heißt, aber keinen Befehl hat, den `npx` ausführen
kann, und hört dort auf, statt das veröffentlichte Paket zu holen. Es beendet
sich sofort mit `could not determine executable to run`, und die KI meldet, dass
der MCP-Server die Verbindung beim Start geschlossen hat.

**Workaround:** Verwende `producer-pal@latest` in deiner MCP-Konfiguration.
Durch ein Versions-Tag löst `npx` den Namen über npm auf, statt die lokale
`package.json` zu nehmen. Andernfalls starte dein KI-Tool aus einem Ordner
außerhalb des Repositorys oder setze das Arbeitsverzeichnis des MCP-Servers
woandershin. Jedes Tool konfiguriert das anders, schau also in die
MCP-Dokumentation deines KI-Tools.

---

Wenn du auf weitere Probleme stößt, schau in der
[Liste offener Issues](https://github.com/adamjmurray/producer-pal/issues) nach,
ob es schon gemeldet wurde. Falls nicht,
[erstelle ein neues Issue](https://github.com/adamjmurray/producer-pal/issues/new/choose).
