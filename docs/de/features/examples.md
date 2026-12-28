---
title: "Anwendungsbeispiele: Ableton Live mit KI steuern"
description:
  "Was du Producer Pal sagen kannst: Beispiel-Prompts zum Erkunden deines
  Live-Sets, für Spuren, MIDI-Bearbeitung, Arrangement und Samples."
sourceHash: "f35767a14ac4966e"
---

# Anwendungsbeispiele {#usage-examples}

Producer Pal ist ein Assistent für das Live-Set, an dem du gerade arbeitest. Es
kann MIDI von Grund auf schreiben, aber das ist der kleinste Teil dessen, was es
tut. Es liest auch dein Set, richtet Spuren und Geräte ein, bearbeitet, was
schon da ist, arrangiert Clips und findet Samples.

Was du sagen kannst, sobald du [Producer Pal installiert](/installation) hast:

## Hier anfangen {#start-here}

### Mit Ableton verbinden {#connect-to-ableton}

Beginne einen Chat zum Beispiel so:

> verbinde dich mit Ableton

Wenn Ableton Live oder das Max-for-Live-Gerät von Producer Pal nicht laufen,
sagt dir die KI das. Sobald es läuft, sag „versuch es noch mal“ oder starte eine
neue Unterhaltung.

### Sieh dir an, was es kann {#see-what-it-can-do}

Lass es dir von der KI selbst erzählen:

> was kannst du mit deinen Ableton-Live-Tools alles machen?

### Schau dich in deinem Set um {#look-around-your-set}

Hier wird nichts generiert. Producer Pal liest nur:

> was ist in meinem Live-Set?

> welche Geräte sind auf der Bass-Spur, und wie sind sie eingestellt?

> welche Clips sind in Szene 3?

### Lass die KI Producer Pal einrichten {#let-the-ai-set-up-producer-pal}

Wenn du dich mit `npx producer-pal` oder der Claude-Desktop-Erweiterung
verbindest, kann die KI das [Remote Script](/guide/remote-script) für dich
installieren:

> verbinde dich mit Ableton und richte Producer Pal für mich ein

Sie fragt nach, bevor sie das Gerät zu deinem Live-Set hinzufügt, und du musst
Live neu starten und **Producer Pal** als Bedienoberfläche auswählen. Siehe
[Remote Script](/guide/remote-script#install-by-asking-the-ai).

## Projektkontext einrichten {#set-up-project-context}

Das ist das Wirkungsvollste, was du tun kannst, und das, was man am leichtesten
überspringt. Producer Pal merkt sich Dinge in [drei Ebenen](/guide/context):
**Projektkontext** (was dieses Set ist), **globaler Kontext** (was du immer
willst) und **Gedächtnis** (was die KI über dich gelernt hat). Beide Kontexte
werden bei jeder Unterhaltung mitgeschickt, dazu ein Index der
Gedächtniseinträge, die die KI vollständig liest, wenn sie relevant sind. So
kennt die KI dein Projekt von Anfang an, statt nachzufragen.

Du kannst sie im [Kontext-Editor](/guide/context#the-context-editor) von Hand
schreiben oder es der KI einfach sagen:

> speichere das im Projektkontext: dieser Track ist ein Neurofunk-Stück mit 140
> BPM in f-Moll. „Reese“ ist die Haupt-Bass-Spur, und ihr Patch darf nie mitten
> in einer Phrase neu getriggert werden. Halte das Intro sparsam.

> füge zum Projektkontext hinzu: das Arrangement ist Intro (1-16), Drop (17-48),
> Breakdown (49-64)

Der Projektkontext reist mit dem Live-Set. Er wird im Gerät gespeichert, also
ist er da, wenn du das Projekt morgen wieder öffnest.

Für Dinge, die für alles gelten, was du machst, nimm stattdessen den globalen
Kontext:

> merk dir global: ich arbeite in 4-Takt-Loops, ich hasse hart quantisierte
> Hi-Hats, und du sollst nie meine Master-Kette anfassen

Dann, Tage später, in einer neuen Unterhaltung:

> was weißt du über dieses Projekt?

::: tip Projekt vs. global

„Die Kick bleibt in diesem Stück four-on-the-floor“ ist Projektkontext. „Ich
arbeite immer in a-Moll“ ist global. Wenn du es auch in deinem nächsten Set
haben willst, ist es global.

:::

Die KI schreibt auch von sich aus [Gedächtniseinträge](/guide/context#memory),
wenn sie deine Vorlieben erkennt, und du kannst sie darum bitten:

> merk dir, dass ich meine Snares gern mit einem Clap schichte, der etwa 10 ms
> später kommt

## Spuren und Geräte aufbauen {#build-tracks-and-devices}

Bau eine Signalkette im Gespräch auf:

> erstelle eine MIDI-Spur namens „Synth-Lead“

> füge ihr ein Wavetable-Instrument hinzu

> stell den Filter-Cutoff auf 800 Hz und füge danach ein Echo hinzu

> schalte die Spur stumm und färbe sie lila

Producer Pal kennt die nativen Geräte von Live, einschließlich
[gerätespezifischer Steuerungen](/features/tools#ppal-update-device) für Drift,
Wavetable, Simpler, Meld, Compressor, EQ Eight, Hybrid Reverb, Roar und Spectral
Resonator.

## Mit Samples arbeiten {#work-with-samples}

Durchsuche Audio aus deiner Bibliothek und nutze es:

> zeig mir verfügbare Drum-Samples

> such mir einen Rhodes-Loop

> erstelle auf der Drums-Spur einen Audio-Clip mit diesem Kick-Sample

> transponiere ihn um 5 Halbtöne nach oben und loope ihn

## Bearbeite, was schon da ist {#edit-what-you-already-have}

Meistens generierst du keinen Part, sondern korrigierst den, der schon da ist.
All das arbeitet mit vorhandenem MIDI und nutzt
[Transforms](/features/midi-notation#transforms):

**Groove und Timing:**

> füge den geschlossenen Hi-Hats Swing hinzu

> das ist etwas zu viel, nimm den Swing etwas zurück

> quantisiere die Hats auf das 16tel-Raster, aber lass die Kick in Ruhe

**Dynamik:**

> füge den Hats in den letzten zwei Schlägen des letzten Takts ein Crescendo
> hinzu

> randomisiere die Velocitys der Snare leicht

> wende ein Velocity-LFO auf die Hats an

**Artikulation:**

> halbiere alle Notenlängen

> spiel die Melodie legato

Das funktioniert mit jedem MIDI-Clip (Drums, Melodien, Akkorde) und kann Noten
gezielt nach Tonhöhe oder Zeitbereich auswählen.

## Automatisieren {#automate}

Braucht das [Remote Script](/guide/remote-script). Um Automation zu schreiben,
brauchst du Live 12.4 oder neuer. Mehr unter
[Clip-Automation](/guide/automation).

> blende die Lautstärke des Pad-Clips über die ersten vier Takte ein

> fahr die Frequenz des Auto Filter im Bass-Clip über alle acht Takte nach oben

> lies die Automation des Clips in Spur 2, Szene 1

## Rückgängig und Wiederholen {#undo-and-redo}

Braucht das [Remote Script](/guide/remote-script). Fast jede Anfrage ist in Live
ein einziger Rückgängig-Schritt
([einige sind zwei](/support/known-issues#undo-redo-behavior)):

> mach das rückgängig

> mach die letzten drei Dinge rückgängig, die du getan hast

> ach, stell es doch wieder her

Der Verlauf von Live enthält auch deine eigenen Bearbeitungen, daher kann ein
Rückgängig etwas zurücknehmen, das du selbst gemacht hast.

## Audio in MIDI umwandeln {#turn-audio-into-midi}

Braucht das [Remote Script](/guide/remote-script). Live erkennt die Noten und
legt sie auf eine neue MIDI-Spur:

> wandle den Drum-Loop in MIDI um

> mach aus dem Vocal-Clip eine Melodie auf einer neuen MIDI-Spur

> wandle das Akkord-Sample auf Spur 3 in Harmonie um

## Arrangieren {#arrange}

Bau die Songstruktur in der Arrangement-Ansicht auf:

> kopiere den Drum-Loop aus der Session bei Takt 17 ins Arrangement und
> wiederhole ihn bis Takt 48

> dupliziere den Clip auf Takt 13

> teile den Clip bei Takt 9

> füge bei Takt 17 einen Locator namens „Drop“ hinzu

Producer Pal arbeitet sowohl in der Session-Ansicht als auch in der
Arrangement-Ansicht. Nutze die Session für Jams und Ideen und wechsle dann für
die Songstruktur ins Arrangement, oder fang direkt im Arrangement an, wenn dir
das lieber ist.

## Parts generieren {#generate-parts}

Wenn die KI doch MIDI schreiben soll, sei konkret. Je besser du beschreibst, was
du willst, desto besser das Ergebnis:

> generiere in der Akkord-Spur eine Folge aus 4 Akkorden in ganzen Noten

> generiere eine Bassline, die zu dieser Akkordfolge passt

> gefällt mir, mach ein paar Variationen

> das ist ziemlich repetitiv, kannst du auf den letzten paar Schlägen ein paar
> Drum-Fills einbauen?

Stell in deinem Live-Set eine Skala und Tonart ein, dann hält sich Producer Pal
beim Generieren von Akkorden, Bass und Melodien daran, oder sag ihm einfach,
welche Skala es verwenden soll.

### Melodische Entwicklung {#melodic-development}

Bau aus einer einfachen Idee Variationen mit skalenbewusster Transposition:

> erweitere die Melodie von 2 Takten auf 8 Takte, indem du die Takte kopierst,
> damit jede Wiederholung einzeln bearbeitet werden kann

> hebe im 3. und 4. Takt die Tonhöhen um eine Skalenstufe an. Im 5. und 6. um
> drei Skalenstufen, und die letzte Wiederholung um vier Skalenstufen

Das ergibt eine Melodie, die über die Wiederholungen hinweg durch die Skala
steigt, ein gängiger Weg, Spannung und einen Bogen in einer Phrase zu erzeugen.

### Mehrere Patterns auf einem Instrument schichten {#layering-multiple-patterns-on-one-instrument}

Du kannst mehrere MIDI-Spuren auf dasselbe Instrument routen, für komplexe oder
polyrhythmische Patterns:

- **Geschichtete Drums**: Erstelle ein Kick-Pattern, sag „lege eine weitere Spur
  auf die Drums“, füge dort Snares hinzu und dann eine weitere Ebene für
  Hi-Hats. Starte verschiedene Clip-Kombinationen für dynamische Arrangements.
- **Polyrhythmen**: Mach ein Pattern mit 3 Takten, schichte eine weitere Spur
  darauf und bitte um einen Clip mit 4 Takten in der neuen Spur. Die beiden
  verschieben sich gegeneinander in einem Zyklus von 12 Takten.

## In einem vollen Set arbeiten {#work-in-a-full-set}

In einem Set, in dem schon viel drin ist, sag, wohin neue Parts sollen und was
unangetastet bleiben soll.

### Um Stems herum remixen {#remix-around-stems}

Leg die Stems des Songs zuerst auf eigene Audio-Spuren:

> bau eine neue Version des Refrains um den Vocal-Stem herum. Leg neue Drums und
> einen neuen Bass darunter, auf neuen Spuren

Die KI kann Abschnitte der Stems an neue Stellen kopieren, ihre Tonhöhe
verschieben und MIDI um sie herum schreiben. Producer Pal zerlegt keinen Song in
Stems und erkennt weder Tonart noch Tempo aus Audio. Bring die Stems also selbst
mit und nenne ihm beides, oder stell beides in deinem Set ein.

### Einen Part in einer Gruppe hinzufügen {#add-a-part-inside-a-group}

> füge in meiner Bass-Gruppe eine neue MIDI-Spur für einen Sub-Bass hinzu

Die neue Spur kommt vor eine Spur, die schon in der Gruppe ist, deshalb kann sie
nicht die letzte Spur der Gruppe sein. Producer Pal
[kann vorhandene Spuren nicht in eine Gruppe verschieben](/features/limitations#tracks-can-t-be-grouped-or-ungrouped).

### Zwei Versionen nebeneinander ausprobieren {#try-two-versions-side-by-side}

> mach eine Kopie meiner Vocal-Spur ohne ihre Clips, leg eine gechoppte Version
> darauf und schalte die Kopie stumm

Das Original behält die vollständigen Vocals. Die Kopie behält die Geräte der
Spur, und die Kopie einer gruppierten Spur bleibt in der Gruppe. Wechsle mit den
An/Aus-Schaltern der Spuren zwischen ihnen.

### Einen Übergang an einem Locator bauen {#build-a-transition-at-a-locator}

Setz einen Locator dort, wo der Übergang beginnen soll, und nutze dann seinen
Namen:

> bau ab dem Locator namens „Übergang“ auf neuen Spuren einen Übergang von 8
> Takten in den nächsten Abschnitt, mit Stücken aus den Vocals

Ein Locator-Name funktioniert anstelle einer Taktnummer. Sag, wie lang der
Übergang werden soll, sonst wird er womöglich länger als erwartet. In einem Set,
in dem die Taktart wechselt,
[sind die Positionen im Arrangement falsch](/features/limitations#time-signature-changes-aren-t-visible).

### Die Arbeit auf Agents aufteilen {#split-the-work-between-agents}

> wir brauchen eine zweite Version dieses Songs. Gib Drums, Musik und Vocals
> jeweils einem eigenen Agent, jeden auf eigenen Spuren

Dafür brauchst du eine KI-App, die mehrere Agents gleichzeitig ausführen kann,
zum Beispiel einen Coding-Agent, oder die experimentellen
[Subagents](/features#subagents) der Chat-Oberfläche. Producer Pal übernimmt
ihre Änderungen nacheinander, eine große Änderung lässt die anderen also warten.
Eine neue Spur verschiebt die Positionen der Spuren danach, also lass die neuen
Spuren erstellen, bevor du die Arbeit verteilst.

## Tipps {#tips}

**Mach immer Backups und speichere oft.** Lass die KI nicht auf einen
ernsthaften Song los, der dir wichtig ist, ohne vorher eine Sicherungskopie
gespeichert zu haben. Producer Pal kann Dinge überschreiben und löschen. Wenn du
gut vorankommst, speichere, bevor du es verlierst.

**Halte das Kontextfenster klein.** Starte neue Unterhaltungen, wenn ein Chat
lang wird (sag einfach wieder „verbinde dich mit Ableton“), und leg alles, was
es wert ist, behalten zu werden, im
[Projektkontext oder Gedächtnis](/guide/context) ab, damit eine neue
Unterhaltung informiert startet, statt dass du alles neu erklären musst.

**Setz Reasoning sparsam ein.** Bei besonders komplexen Aufgaben können
„extended thinking“ oder „high reasoning effort“ helfen, meist ist das aber
übertrieben und verbraucht Nutzungslimits schneller.

Die vollständige Funktionsreferenz findest du auf der
[Funktionsseite](/features), bekannte Einschränkungen unter
[Einschränkungen](/features/limitations).
