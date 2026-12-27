---
title: "Anwendungsbeispiele: Ableton Live mit KI steuern"
description:
  "Was du Producer Pal sagen kannst: Beispiel-Prompts zum Erkunden deines
  Live-Sets, für Spuren, MIDI-Bearbeitung, Arrangement und Samples."
sourceHash: "d033dcd785ec853d"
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

> connect to ableton

Wenn Ableton Live oder das Max-for-Live-Gerät von Producer Pal nicht laufen,
sagt dir die KI das. Sobald es läuft, sag „try again“ oder starte eine neue
Unterhaltung.

### Sieh dir an, was es kann {#see-what-it-can-do}

Lass es dir von der KI selbst erzählen:

> what are all the things you can do with your Ableton Live tools?

### Schau dich in deinem Set um {#look-around-your-set}

Hier wird nichts generiert. Producer Pal liest nur:

> what's in my Live Set?

> what devices are on the bass track, and how are they set?

> which clips are in scene 3?

### Lass die KI Producer Pal einrichten {#let-the-ai-set-up-producer-pal}

Wenn du dich mit `npx producer-pal` oder der Claude-Desktop-Erweiterung
verbindest, kann die KI das [Remote Script](/guide/remote-script) für dich
installieren:

> connect to ableton and set up Producer Pal for me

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

> save this to the project context: this track is a 140bpm neurofunk tune in F
> minor. "Reese" is the main bass track and its patch should never be
> retriggered mid-phrase. Keep the intro sparse.

> add to the project context: the arrangement is intro (1-16), drop (17-48),
> breakdown (49-64)

Der Projektkontext reist mit dem Live-Set. Er wird im Gerät gespeichert, also
ist er da, wenn du das Projekt morgen wieder öffnest.

Für Dinge, die für alles gelten, was du machst, nimm stattdessen den globalen
Kontext:

> remember globally: I work in 4-bar loops, I hate hard-quantized hi-hats, and I
> never want you to touch my master chain

Dann, Tage später, in einer neuen Unterhaltung:

> what do you know about this project?

::: tip Projekt vs. global

„Die Kick bleibt in diesem Stück four-on-the-floor“ ist Projektkontext. „Ich
arbeite immer in a-Moll“ ist global. Wenn du es auch in deinem nächsten Set
haben willst, ist es global.

:::

Die KI schreibt auch von sich aus [Gedächtniseinträge](/guide/context#memory),
wenn sie deine Vorlieben erkennt, und du kannst sie darum bitten:

> remember that I like my snares layered with a clap about 10ms late

## Spuren und Geräte aufbauen {#build-tracks-and-devices}

Bau eine Signalkette im Gespräch auf:

> create a MIDI track called "Synth Lead"

> add a Wavetable instrument to it

> set the filter cutoff to 800 Hz and add an Echo after it

> mute that track and set its color to purple

Producer Pal kennt die nativen Geräte von Live, einschließlich
[gerätespezifischer Steuerungen](/features/tools#ppal-update-device) für Drift,
Wavetable, Simpler, Meld, Compressor, EQ Eight, Hybrid Reverb, Roar und Spectral
Resonator.

## Mit Samples arbeiten {#work-with-samples}

Durchsuche Audio aus deiner Bibliothek und nutze es:

> show me available drum samples

> find me a rhodes loop

> create an audio clip using that kick sample on the Drums track

> pitch shift it up 5 semitones and loop it

## Bearbeite, was schon da ist {#edit-what-you-already-have}

Meistens generierst du keinen Part, sondern korrigierst den, der schon da ist.
All das arbeitet mit vorhandenem MIDI und nutzt
[Transforms](/features/midi-notation#transforms):

**Groove und Timing:**

> add swing to the closed hats

> that's a little too much, lower the amount of swing

> quantize the hats to the 16th note grid, but leave the kick alone

**Dynamik:**

> add a crescendo to the hats in the last two beats of the last bar

> slightly randomize the snare velocities

> apply a velocity LFO to the hats

**Artikulation:**

> cut all the note durations in half

> apply legato to the melody

Das funktioniert mit jedem MIDI-Clip (Drums, Melodien, Akkorde) und kann Noten
gezielt nach Tonhöhe oder Zeitbereich auswählen.

## Automatisieren {#automate}

Braucht das [Remote Script](/guide/remote-script). Um Automation zu schreiben,
brauchst du Live 12.4 oder neuer. Mehr unter
[Clip-Automation](/guide/automation).

> fade the volume of the pad clip in over the first four bars

> sweep the Auto Filter's frequency on the bass clip up across all eight bars

> read the automation on the clip in track 2, scene 1

## Rückgängig und Wiederholen {#undo-and-redo}

Braucht das [Remote Script](/guide/remote-script). Fast jede Anfrage ist in Live
ein einziger Rückgängig-Schritt
([einige sind zwei](/support/known-issues#undo-redo-behavior)):

> undo that

> undo the last three things you did

> actually, redo it

Der Verlauf von Live enthält auch deine eigenen Bearbeitungen, daher kann ein
Rückgängig etwas zurücknehmen, das du selbst gemacht hast.

## Audio in MIDI umwandeln {#turn-audio-into-midi}

Braucht das [Remote Script](/guide/remote-script). Live erkennt die Noten und
legt sie auf eine neue MIDI-Spur:

> convert the drum loop to MIDI

> turn the vocal clip into a melody on a new MIDI track

> convert the chord sample on track 3 to harmony

## Arrangieren {#arrange}

Bau die Songstruktur in der Arrangement-Ansicht auf:

> copy the session drum loop to the arrangement at bar 17 and repeat it to bar
> 48

> duplicate that clip to bar 13

> split the clip at bar 9

> add a locator called "drop" at bar 17

Producer Pal arbeitet sowohl in der Session-Ansicht als auch in der
Arrangement-Ansicht. Nutze die Session für Jams und Ideen und wechsle dann für
die Songstruktur ins Arrangement, oder fang direkt im Arrangement an, wenn dir
das lieber ist.

## Parts generieren {#generate-parts}

Wenn die KI doch MIDI schreiben soll, sei konkret. Je besser du beschreibst, was
du willst, desto besser das Ergebnis:

> in the chords track, generate a 4-chord progression of whole notes

> generate a bassline to go along with that chord progression

> I like that, make some variations

> it's pretty repetitive, can you add some drum fills on the last few beats?

Stell in deinem Live-Set eine Skala und Tonart ein, dann hält sich Producer Pal
beim Generieren von Akkorden, Bass und Melodien daran, oder sag ihm einfach,
welche Skala es verwenden soll.

### Melodische Entwicklung {#melodic-development}

Bau aus einer einfachen Idee Variationen mit skalenbewusster Transposition:

> extend the 2-bar melody into an 8-bar melody by copying the bars so each
> repetition can be edited independently

> in the 3rd and 4th bar, raise the pitches by one scale step. In the 5th and
> 6th, raise by three scale steps, and raise the final repetition by four scale
> steps

Das ergibt eine Melodie, die über die Wiederholungen hinweg durch die Skala
steigt, ein gängiger Weg, Spannung und einen Bogen in einer Phrase zu erzeugen.

### Mehrere Patterns auf einem Instrument schichten {#layering-multiple-patterns-on-one-instrument}

Du kannst mehrere MIDI-Spuren auf dasselbe Instrument routen, für komplexe oder
polyrhythmische Patterns:

- **Geschichtete Drums**: Erstelle ein Kick-Pattern, sag „layer another track
  onto the drums“, füge dort Snares hinzu und dann eine weitere Ebene für
  Hi-Hats. Starte verschiedene Clip-Kombinationen für dynamische Arrangements.
- **Polyrhythmen**: Mach ein Pattern mit 3 Takten, schichte eine weitere Spur
  darauf und bitte um einen Clip mit 4 Takten in der neuen Spur. Die beiden
  verschieben sich gegeneinander in einem Zyklus von 12 Takten.

## In einem vollen Set arbeiten {#work-in-a-full-set}

In einem Set, in dem schon viel drin ist, sag, wohin neue Parts sollen und was
unangetastet bleiben soll.

### Um Stems herum remixen {#remix-around-stems}

Leg die Stems des Songs zuerst auf eigene Audio-Spuren:

> build a new version of the chorus around the vocal stem. put new drums and
> bass under it, on new tracks

Die KI kann Abschnitte der Stems an neue Stellen kopieren, ihre Tonhöhe
verschieben und MIDI um sie herum schreiben. Producer Pal zerlegt keinen Song in
Stems und erkennt weder Tonart noch Tempo aus Audio. Bring die Stems also selbst
mit und nenne ihm beides, oder stell beides in deinem Set ein.

### Einen Part in einer Gruppe hinzufügen {#add-a-part-inside-a-group}

> add a new MIDI track for a sub bass inside my bass group

Die neue Spur kommt vor eine Spur, die schon in der Gruppe ist, deshalb kann sie
nicht die letzte Spur der Gruppe sein. Producer Pal
[kann vorhandene Spuren nicht in eine Gruppe verschieben](/features/limitations#tracks-can-t-be-grouped-or-ungrouped).

### Zwei Versionen nebeneinander ausprobieren {#try-two-versions-side-by-side}

> make a copy of my vocal track without its clips, put a chopped version on it,
> and mute the copy

Das Original behält die vollständigen Vocals. Die Kopie behält die Geräte der
Spur, und die Kopie einer gruppierten Spur bleibt in der Gruppe. Wechsle mit den
An/Aus-Schaltern der Spuren zwischen ihnen.

### Einen Übergang an einem Locator bauen {#build-a-transition-at-a-locator}

Setz einen Locator dort, wo der Übergang beginnen soll, und nutze dann seinen
Namen:

> starting at the locator called "transition", build an 8-bar transition into
> the next section on new tracks, using pieces of the vocal

Ein Locator-Name funktioniert anstelle einer Taktnummer. Sag, wie lang der
Übergang werden soll, sonst wird er womöglich länger als erwartet. In einem Set,
in dem die Taktart wechselt,
[sind die Positionen im Arrangement falsch](/features/limitations#time-signature-changes-aren-t-visible).

### Die Arbeit auf Agents aufteilen {#split-the-work-between-agents}

> we need a second version of this song. give drums, music and vocals each to a
> separate agent, each on its own tracks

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
lang wird (sag einfach wieder „connect to ableton“), und leg alles, was es wert
ist, behalten zu werden, im [Projektkontext oder Gedächtnis](/guide/context) ab,
damit eine neue Unterhaltung informiert startet, statt dass du alles neu
erklären musst.

**Setz Reasoning sparsam ein.** Bei besonders komplexen Aufgaben können
„extended thinking“ oder „high reasoning effort“ helfen, meist ist das aber
übertrieben und verbraucht Nutzungslimits schneller.

Die vollständige Funktionsreferenz findest du auf der
[Funktionsseite](/features), bekannte Einschränkungen unter
[Einschränkungen](/features/limitations).
