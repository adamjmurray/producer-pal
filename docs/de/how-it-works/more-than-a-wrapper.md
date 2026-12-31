---
title: Mehr als ein Wrapper für die Live-API
description:
  Producer Pal ist keine dünne Durchreiche zur Ableton Live API. Es glättet ihre
  Ecken und Kanten und ergänzt Fähigkeiten, die die API gar nicht bietet.
sourceHash: "919abb722945c4e4"
---

# Mehr als ein Wrapper für die Live-API {#more-than-a-live-api-wrapper}

Die meisten Projekte, die eine KI mit Ableton Live verbinden, sind **dünne
Wrapper**: Sie übernehmen die Live-API mehr oder weniger unverändert und leiten
ihre Aufrufe an das Modell weiter. Das ist schnell gebaut, aber jede Ecke und
Kante einer maschinennahen, zehn Jahre alten API landet bei der KI, und die KI
gibt diese Reibung an dich weiter.

Producer Pal wird seit Anfang 2025 verfeinert. Jedes Mal, wenn die KI über eine
umständliche Schnittstelle, einen verwirrenden Wert oder eine fehlende Funktion
stolperte, wurde diese Kante geglättet. So sieht das in der Praxis aus.

## Farben als `#RRGGBB` {#colors-as-rrggbb}

Fragst du die Live-API nach der Farbe einer Spur oder eines Clips, bekommst du
eine Zahl zurück, etwa `16711680`. Um eine Farbe zu setzen, übergibst du
ebenfalls eine Zahl. Es ist ein **gepackter 24-Bit-Integer**: Rot, Grün und Blau
bekommen je ein Byte (`0x00RRGGBB`). Für eine C++-Engine völlig logisch. Niemand
denkt _„knallrot“_ und greift zu `16711680`.

Producer Pal verwendet die **`#RRGGBB`-Hex-Syntax**, die jeder aus CSS kennt,
und erledigt die Bit-Rechnung auf beiden Seiten der Grenze
([`live-api-extensions.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/live-api-adapter/live-api-extensions.ts)):

```js
// Live API integer → "#RRGGBB"
const r = (colorValue >> 16) & 0xff;
const g = (colorValue >> 8) & 0xff;
const b = colorValue & 0xff;

// "#RRGGBB" → Live API integer
this.set("color", (r << 16) | (g << 8) | b);
```

Du kannst also _„mach die Drums dunkellila“_ verlangen, und es funktioniert
einfach.

Einen Haken gibt es. Live hat nur eine **feste Palette mit 70 Farbfeldern**,
deshalb ist die Farbe, die du verlangst, nicht immer die, die du bekommst. Lives
eigenes Einrasten wählt seltsame Farbfelder (ein Lila kann als Pinkrot landen),
deshalb wählt Producer Pal vor dem Schreiben das Farbfeld, das am ähnlichsten
aussieht. Ein dünner Wrapper gibt eine andere Zahl zurück und lässt die KI
ratlos zurück. Producer Pal schreibt die Farbe, auf der es gelandet ist, in das
Ergebnis genau dieses Clips
([`landed-color.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/helpers/landed-color.ts)):

```json
{
  "id": "123",
  "path": "t0/s0",
  "color": "#FF3636",
  "detail": "color #FF0000 is not in Live's palette; landed as #FF3636"
}
```

## Geräteregler in echten Einheiten {#device-knobs-in-real-units}

Farben lassen sich sauber übersetzen: ein Integer rein, ein Hex-String raus.
Geräteparameter sehen nach demselben Problem aus und sind es dann doch nicht.

Fragst du die Live-API nach dem **Drive** eines Saturator, bekommst du `0.5`.
Keine Dezibel: eine rohe Zahl zwischen 0 und 1, die über eine Kurve, die Live
nirgends beschreibt, auf den angezeigten Bereich von -36 bis +36 dB abgebildet
wird. Es gibt kein `set_display_value`, um die Zahl zu schreiben, die du
eigentlich willst. Live stellt dir einen Rohwert _zwar_ dar (`str_for_value`),
aber das geht nur lesend: Es beantwortet _„wie sähe `0.53` aus?“_, nie _„welcher
Rohwert zeigt `2.3 dB`?“_

Also stellt Producer Pal die erste Frage immer wieder, bis die zweite
beantwortet ist. Eine binäre Suche durchläuft den Rohbereich und ruft bei jedem
Schritt Lives eigene Darstellung auf, bis sie den verlangten Anzeigewert
eingegrenzt hat
([`param-display-search.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/device/update/helpers/params/param-display-search.ts)).

Damit kommst du nah heran. Für einen exakten Treffer braucht es drei weitere
Details, und jedes davon war zuerst ein echter Bug:

**Ziel auf die Mitte eines Schritts, nicht auf seinen Rand.** Ein angezeigter
Wert ist kein Punkt im Rohbereich, sondern ein Fenster. Bei diesem Saturator
deckt `2.3 dB` die Rohwerte `0.5312505` bis `0.5326385` ab, etwa ein
Siebenhundertstel des Reglerwegs. Die Suche läuft auf den _Rand_ dieses Fensters
zu, und Live rastet danach alles, was du schreibst, auf seine eigene Auflösung
ein (bestenfalls 32-Bit-Float). Jede dieser kleinen Verschiebungen reicht, um
dich ins Nachbarfenster zu kippen, und beim Zurücklesen zeigt der Regler `2.2`.
Deshalb findet eine zweite Suche den gegenüberliegenden Rand des Fensters, und
Producer Pal schreibt die Mitte: `0.5319450`, so weit von beiden Rändern
entfernt wie möglich.

**Runde auf den nächsten erreichbaren Schritt.** Lives Anzeigeauflösung ist
nicht gleichmäßig. Derselbe Drive-Regler bewegt sich bis 10 dB in Schritten von
0,1 dB und darüber in Schritten von 1 dB, also ist `10.5 dB` ein Wert, den Live
nie anzeigt, egal was du schreibst. Wer ihn verlangt, bekommt 10 oder 11, je
nachdem, was näher liegt, statt immer abgerundet.

**Prüfe, ob das Schreiben überhaupt angekommen ist.** Übergibst du Live einen
Wert außerhalb des Bereichs eines Parameters, begrenzt Live ihn nicht. Es
_ignoriert_ dich stillschweigend und lässt den Regler, wo er war. Deshalb setzt
Producer Pal eine Zahl jenseits des Bereichs auf das nächstgelegene Ende und
sagt der KI, dass es das getan hat. Und jeder geschriebene Parameter wird danach
zurückgelesen, sodass einer, der trotzdem nicht übernommen wurde, das auch
meldet
([`param-writing.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/device/helpers/param-writing.ts)):

> param "Drive" was not changed. It still reads "0.0 dB". Live ignores a value
> outside the parameter's range.

### Was „der Bereich“ überhaupt ist {#what-the-range-even-is}

Beim Zurücklesen eines Parameters gibt es eine eigene Version des Problems.
`min` und `max` der API sind roh, `0` und `1`, und das sagt der KI nichts
darüber, was sie verlangen darf. Eine Eigenschaft für die Einheit gibt es auch
nicht: dB, Hz, ms, Halbtöne, `%` werden alle aus dem Text der dargestellten
Beschriftung abgeleitet.

Dann gibt es Regler, die an einem Ende aufhören, ein Zahlenstrahl zu sein.
**Release** beim Glue Compressor läuft von `0.1` bis `1.2` und zeigt dann
**`A`** für Auto. **Ratio** beim Compressor beginnt bei **`inf : 1`**, bevor
daraus `1`, `2`, `4` wird. Nimmt man diese Beschriftungen als Enden des
Bereichs, verschwinden die Zahlen; ignoriert man sie, wird eine echte
Einstellung unerreichbar.

Deshalb findet Producer Pal heraus, wo die Zahlen tatsächlich aufhören, meldet
das als Bereich und nennt den Ausreißer separat
([`param-numeric-range.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/device/helpers/params/param-numeric-range.ts)):

```json
{
  "name": "Release",
  "value": 0.6,
  "min": 0.1,
  "max": 1.2,
  "alsoAccepts": "A"
}
```

Die KI sieht jetzt den ganzen Regler: die Zahlen, zwischen denen sie
interpolieren kann, und das eine Wort, das sie beim Namen verlangen muss.

## Clips im Arrangement teilen {#splitting-clips-in-the-arrangement}

In Lives Oberfläche drückst du **⌘E**, um einen Clip in zwei zu teilen. Die
Live-API bietet **überhaupt keine Teilen-Operation**. Es gibt kein `split_clip`,
und die Eigenschaften, mit denen man das nachbauen würde, sind abgeriegelt:

- Du kannst die Länge eines Clips nicht ändern, indem du sein `end_time`
  schreibst. Die Umwege, die einen Clip doch in der Länge ändern, lassen ihn ein
  einzelner Clip bleiben; keiner davon schneidet ihn in zwei.
- Du kannst keinen Audio-Clip _im Arrangement_ mit einer bestimmten Länge
  erzeugen. `Track.create_audio_clip` nimmt eine Position, aber keine Länge; nur
  `ClipSlot.create_audio_clip` in der Session-Ansicht lässt sich nachträglich in
  der Länge anpassen.
- Der eine Hebel, der Clips tatsächlich verändert, nämlich einen neuen Clip so
  abzulegen, dass er einen bestehenden **überlappt**, kürzt nur von den
  **Rändern** her. Überlappt ein neuer Clip die _Mitte_ eines bestehenden,
  schneidet Live an der Überlappung ab und **verwirft alles danach**. Es teilt
  nicht in ein „davor“ und ein „danach“. (Diese Einschränkungen sind in den
  Projektnotizen
  [Arrangement-Operations](https://github.com/adamjmurray/producer-pal/blob/main/dev/live-api/arrangement-operations/README.md)
  dokumentiert, mühsam erarbeitet durch Ausprobieren am echten Verhalten von
  Ableton.)

Also baut Producer Pal das Teilen aus der einen Grundoperation, die
_tatsächlich_ zuverlässig funktioniert: Randkürzung durch einen überlappenden
Clip, sorgfältig angewendet
([`arrangement-splitting.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/arrangement/arrangement-splitting.ts)):

1. **Das Original duplizieren**, in einen „Parkbereich“ weit hinter deinem
   eigentlichen Material, wo nichts damit kollidieren kann.
2. **Jedes Segment zuschneiden**, aus Kopien dieses Clips: Genau an der Grenze
   wird ein kurzer **temporärer Clip** abgelegt, Lives Randkürzung übernimmt den
   Schnitt, danach wird der temporäre Clip gelöscht.
3. **Jedes fertige Segment verschieben**, zurück an seine endgültige Stelle im
   Arrangement.
4. **Die Spur danach neu einlesen**, weil die Live-API Clip-Referenzen ungültig
   macht, sobald du anfängst zu duplizieren und zu löschen.

Für einen Clip, der bei den Beats 4 und 8 geteilt wird:

```
Original:   |=================|   beats 0-16
            0    4    8      16

Result:     |===|             segment 0  (right-trimmed in place)
                 |===|        segment 1  (duplicated, trimmed both sides, moved)
                      |======| segment 2  (left-trimmed, moved)
```

### Die generierte stille WAV-Datei {#the-generated-silent-wav-file}

Um den Rand eines **Audio**-Clips zu kürzen, braucht Producer Pal einen
temporären Audio-Clip, den es an der Grenze ablegen kann, und Live erzeugt
keinen Audio-Clip ohne echte Audio-**Datei**, auf die er verweist. Einen „leeren
Audio-Clip“ gibt es nicht.

Also erzeugt Producer Pal selbst eine: eine winzige
[stille WAV-Datei](https://github.com/adamjmurray/producer-pal/blob/main/src/mcp-server/rpc/audio-files/silent-wav-generator.ts):
0,1 Sekunden Stille in 44,1 kHz, 16 Bit, mono, etwa 8,8 KB, einmal in ein
temporäres Verzeichnis geschrieben und wiederverwendet. Sie ist von Hand gebaut,
Byte für Byte (RIFF-Header, `fmt`-Chunk und ein `data`-Chunk, der einfach nur
aus Nullen besteht):

```js
const buffer = Buffer.alloc(44 + dataSize);
buffer.write("RIFF", 0);
// ... fmt chunk: PCM, 1 channel, 44100 Hz, 16-bit ...
buffer.write("data", 36);
// remaining bytes are already zero, i.e. silence
```

Der temporäre Clip existiert für einen Bruchteil eines Beats, bevor er gelöscht
wird, aber falls doch einmal etwas schiefginge und er _tatsächlich_ abgespielt
würde, bedeutet Stille: kein Ton. Seine einzige Aufgabe ist, **an einer Position
vorhanden zu sein**, damit Lives Randkürzung greift.

Der Node.js-Server erzeugt den Pfad der Datei, wenn das Gerät lädt, und reicht
ihn als `silenceWavPath` in jede Tool-Anfrage durch, sodass die Seite der
Live-API immer weiß, wo sie die Datei findet. MIDI-Clips brauchen nichts davon:
`create_midi_clip` erzeugt problemlos einen leeren Clip beliebiger Länge direkt
im Arrangement.

## Eine Funktion, die die API verschweigt {#a-feature-the-api-doesn-t-admit-to}

Jedes Objekt in der Live-API kann sich selbst beschreiben: Frag eine Spur nach
ihrer `info`, und sie meldet ihre Eigenschaften und Funktionen. Diese
Selbstbeschreibung ist zusammen mit Abletons Referenzdokumentation die
Landkarte, nach der fast jedes Tool gebaut wird. Die Karte einer Spur listet
`arm`, `mute`, `solo` und ihr Routing auf, aber **nicht** das Input-Monitoring:
den Schalter **In / Auto / Off**, der in Lives Mixer an jeder Spur sitzt. Er
fehlt in der Ausgabe der Introspektion _und_ in der
[offiziellen Dokumentation](https://docs.cycling74.com/apiref/lom/track/). Nach
allem, was die API dir signalisiert, lässt er sich schlicht nicht setzen.

Ich habe trotzdem gesucht und angefangen, plausible Eigenschaftsnamen zu raten.
`current_monitoring_state` stellte sich als echt heraus: Liest man sie, bekommt
man eine Zahl zurück (`0` = In, `1` = Auto, `2` = Off); schreibt man sie, ändert
sich das Monitoring der Spur tatsächlich. Sie ist nur nirgends aufgeführt. Diese
undokumentierte, per Introspektion unsichtbare Eigenschaft ist jetzt die
Einstellung `monitoringState` im update-track-Tool von Producer Pal.

Sie fehlt bis heute _immer noch_ in der Dokumentation und in der Reflection.
Beim Schreiben dieser Seite habe ich ein laufendes Live-Set noch einmal
abgeklopft: Sie funktioniert genau wie zuvor und bleibt für die Introspektion
unsichtbar.

## Eine Sprache für Musik, nicht nur für API-Aufrufe {#a-language-for-music-not-just-api-calls}

Die größte einzelne Investition in Producer Pal liegt komplett eine Ebene _über_
der Live-API: in der Notation, in der die KI tatsächlich komponiert.

Soll ein LLM MIDI direkt schreiben, muss es rohe Notendaten ausgeben: Tonhöhen
als Zahlen und Zeiten in abstrakten Beats, was fehleranfällig und unmusikalisch
ist. Deshalb gibt Producer Pal ihm stattdessen eigens entwickelte Notationen zum
Denken:

- **[`bar|beat`-Notation](/features/midi-notation#bar-beat)**: eine textbasierte
  Musiknotation, in der Zeit so gezählt wird, wie Musiker zählen (`1|1` = Takt
  1, Beat 1), Tonhöhen Namen sind (`C3`, `F#4`) und Dauern Notenwerte (`n/4`,
  `n/8`), abgebildet auf exakte Positionen in Clips und im Arrangement, in jeder
  Taktart. Sie ist der Standard, dazu kommen zwei Alternativen:
  [MIDI JSON](/features/midi-notation#midi-json) für Coding-Agents und
  [Stark](/features/midi-notation#stark) für kleine Modelle.
- **[Transforms](/features/midi-notation#transforms)**: eine kleine
  Ausdruckssprache, um Noten und Audio mit Mathematik zu _formen_: LFO-Formen,
  Rampen, zufällige Bereiche und Variation pro Note oder pro Clip, wobei ein
  einzelner String auf viele Clips gleichzeitig wirken kann.

Das sind vollwertige domänenspezifische Sprachen mit eigenen Grammatiken und
Parsern, so etwas baut niemand für einen dünnen Wrapper. Unter
[MIDI-Notation](/features/midi-notation) findest du die Notationen, ihre Vor-
und Nachteile und die Transforms-Sprache.

---

Die Live-API steckt voller solcher Fälle. Producer Pal fängt sie ab, damit das
Modell es nicht muss.

Wie die beiden Engines darunter diese Arbeit hin- und herreichen, erfährst du
unter [Die Brücke](/how-it-works/the-bridge).
