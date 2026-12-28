---
title: "Die Brücke: JSON über Patchkabel"
description:
  "Wie Producer Pal seinen Node.js-MCP-Server und die Live-API in einem
  Max-for-Live-Gerät verbindet: mit JSON über Max-Patchkabel."
sourceHash: "db698f6ef53ee7e2"
---

# Die Brücke: JSON über Patchkabel {#the-bridge-json-over-patch-cables}

[In Ableton Live ausgeführt](/how-it-works/running-inside-live) erklärt, _warum_
Producer Pal einen Node.js-Server und die vollständige API von Live in einem
Max-for-Live-Gerät vereint. Hier geht es darum, wie die beiden tatsächlich
miteinander reden: zwei getrennte JavaScript-Laufzeitumgebungen, die **JSON über
Max-Patchkabel** schicken.

## Zwei Laufzeitumgebungen in einem Gerät {#two-runtimes-in-one-device}

Im Producer-Pal-Gerät gibt es zwei JavaScript-Objekte, die im Max-Patch
miteinander verbunden sind:

- **`node.script`** führt `mcp-server.mjs` aus, den vollständigen
  **Node.js**-MCP-Server. Hier verbindet sich die KI, hier gibt es npm-Pakete
  und Netzwerkzugriff, aber **keinen** Zugriff auf die Live-API.
- **`v8`** führt `live-api-adapter.js` aus, eine JavaScript-Engine mit
  **direktem Zugriff auf die Live-API**, aber ohne Node.js, ohne npm und ohne
  Netzwerk.

Keines der beiden kann das andere direkt aufrufen. Das Einzige, was sie
verbindet, ist der Max-Patch selbst: **Patchkabel**, die Max-Nachrichten hin und
her transportieren. Jede Anfrage und jede Antwort ist also eine Max-Nachricht,
die über ein Kabel von einer Laufzeitumgebung zur anderen geht.

Eine Max-Nachricht ist eine Liste von „Atomen“ (Symbolen und Zahlen). Um einen
Tool-Aufruf über diese Leitung zu bringen, serialisiert Producer Pal alles zu
**JSON-Strings** und verschickt sie als Atome.

Hier ist der tatsächliche Patch der obersten Ebene:

![Der Haupt-Max-Patch von Producer Pal mit den verbundenen Objekten node.script und v8](/img/main-max-patch.png)

`node.script ./mcp-server.mjs` und `v8 ./live-api-adapter.js` liegen nahe der
Mitte, mit Patchkabeln dazwischen. Der Rest ist die Verkabelung für das Gerät
selbst: Die Objekte **`s ---…`** (send) und **`r ---…`** (receive) sind
kabellose Verbindungen zu den anderen Tabs des Geräts (**Context** und
**Setup**) und zur Statusanzeige des Servers (dem Subpatcher `p node-status`,
der als bpatcher angezeigt wird). Die eigentliche Brücke ist nur das Paar
`node.script` ↔ `v8`.

## Ein Hin- und Rückweg {#a-round-trip}

Wenn die KI ein Tool aufruft, nehmen die Daten diesen Weg:

1. **Node → V8 (Anfrage).** Der MCP-Server sendet eine Max-Nachricht:

   ```
   mcp_request  <requestId>  <toolName>  <argsJSON>  <contextJSON>
   ```

   Die `requestId` ist eine UUID, mit der die spätere Antwort dem wartenden
   Promise zugeordnet wird. Der Patch leitet diese Nachricht an den Handler
   `mcp_request()` des Objekts `v8` weiter.

2. **V8 erledigt die Arbeit.** Es parst das JSON, führt das Tool über die
   Live-API aus (Clips starten, Noten schreiben, Spuren auslesen, was auch immer
   verlangt wurde) und baut ein Ergebnisobjekt.

3. **V8 → Node (Antwort).** Es serialisiert das Ergebnis wieder zu JSON und
   schickt es als Nachricht `mcp_response` zurück. Der Server ordnet sie der
   ursprünglichen `requestId` zu und gibt sie an die KI weiter.

Vom Prinzip her einfach. Zwei Dinge machen es schwieriger, als es aussieht.

## Problem 1: Nachrichten haben eine Maximallänge {#problem-1-messages-have-a-maximum-length}

Ein einzelnes Atom einer Max-Nachricht kann nicht beliebig lang sein. Es gibt
eine feste Obergrenze von etwa **32.767 Bytes** UTF-8 (ein japanisches Zeichen
belegt 3, ein Emoji 4). Die meisten Antworten bleiben weit darunter: Das
standardmäßige [`compact`-Format](/guide/optimizing#keep-responses-compact) ist
auf Tokens optimiert, und die Lese-Tools liefern nur, was in der angefragten
`include`-Liste steht. Eine ausreichend große Abfrage kommt aber trotzdem dahin,
etwa ein Clip mit Tausenden Noten. Schickt man das als ein Atom, schneidet Max
es stillschweigend ab und die Nachricht ist kaputt.

Deshalb **zerlegt** die V8-Seite den JSON-String vor dem Senden in Stücke, die
klein genug sind, um die Leitung zu überstehen:

```
MAX_CHUNK_SIZE = 10000   // UTF-16 units: at most 30,000 bytes, whatever the text
MAX_CHUNKS     = 300     // up to ~3 MB per response
```

`planChunks()` schneidet das JSON von links nach rechts in Stücke (ohne je ein
Emoji zu halbieren) und schickt sie als **mehrere Atome in einer Nachricht**.
Der Empfänger fügt sie mit einem schlichten `join("")` wieder zusammen. Das
beruht auf einer Garantie von Max: Die Atome einer einzelnen Nachricht kommen
**in der Reihenfolge an, in der sie gesendet wurden**, also braucht es keine
Sequenznummern pro Stück.

Braucht eine Antwort doch einmal mehr als 300 Stücke (~3 MB), weigert sich
Producer Pal, einen kaputten Datenblock zu schicken. Stattdessen ersetzt es den
Inhalt durch einen klaren Fehler „response too large“. (Die Logik zum Zerlegen
findest du in
[`mcp-responses.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/shared/mcp-responses.ts).)

## Problem 2: Warnungen an die richtige Antwort hängen {#problem-2-getting-warnings-onto-the-right-response}

Das zweite Problem ist subtiler. Während ein Tool läuft, möchte der V8-Code die
KI vielleicht vor etwas warnen, etwa vor einem veralteten Parameter, den er noch
akzeptiert hat. Eine Warnung lässt den Aufruf nicht scheitern, sie muss die KI
also als Teil der Antwort erreichen.

Aber es gibt einen Haken: **Log- und Fehlerausgaben einer Laufzeitumgebung
wandern nicht durch Patchkabel.** Wenn das Objekt `v8` etwas in die Max-Konsole
schreibt, landet dieser Text im Max-Fenster. Er ist nicht Teil einer Nachricht,
die aus dem Objekt herauskommt. Warnungen müssen also gezielt gesammelt und **in
die Antwortnachricht eingefügt** werden, bevor sie zurück zu Node geht.

Der knifflige Teil ist, _in welche_ Antwort. Ein Tool-Aufruf ist nicht das
Einzige, was läuft: Parallele Tool-Aufrufe sind normal, und ein Teil der
internen Verwaltung von Producer Pal läuft erst, nachdem eine Antwort schon
rausgegangen ist. Eine Warnung, die an irgendeine gerade als Nächstes abgehende
Antwort angehängt wird, ist schlimmer als gar keine Warnung: Sie erzählt einer
Anfrage von einem Fehler, den eine andere gemacht hat.

Deshalb übergibt `emitWarning()` jede Warnung an die gerade laufende Anfrage,
die sie zwischenspeichert und an **ihre eigene** Antwort anhängt (siehe
[`v8-warning-capture.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/shared/max/v8-warning-capture.ts)).
V8 ist single-threaded, also läuft es auf ein paar Regeln hinaus, damit das auf
die richtige Anfrage zeigt: Eine Anfrage meldet sich nach jedem `await`, das sie
ausführt, wieder als aktuell an. Jedes Warten, bei dem eine andere Anfrage
laufen kann (ein Hin- und Rückweg zu Node oder eine kurze Pause), verlässt die
Anfrage und tritt beim Fortsetzen wieder ein. Und eine Anfrage, die schon
geantwortet hat, wird nie wieder aktuell. Wenn gerade nichts läuft, gibt es
keine Antwort zum Anhängen, also geht die Warnung stattdessen in die
Max-Konsole: ein echtes Publikum, und kein fremdes Tool-Ergebnis wird
verunreinigt.

Die Warnungen reisen **im JSON der Antwort** mit, in einer eigenen Liste
`warnings`, und werden deshalb zusammen mit allem anderen zerlegt. Nach dem
letzten Stück fügt V8 eine Markierung hinzu, die anzeigt, dass die Nachricht
vollständig ist:

```
$$___END_OF_CHUNKS___$$
```

Die vollständige Antwortnachricht, die wieder beim Node-Server ankommt, sieht
also so aus:

```
mcp_response  <requestId>  <chunk1> <chunk2> … <chunkN>   $$___END_OF_CHUNKS___$$
└─ message ─┘ └─ id ─────┘ └─ JSON, warnings included ──┘ └──── end marker ─────┘
```

Die Node-Seite nimmt sie dann auseinander:

- Alles **vor** der Markierung sind JSON-Stücke → zusammensetzen und
  `JSON.parse()`.
- Die **Liste `warnings`** kommt aus dem geparsten JSON → jede Warnung wird als
  Textblock `WARNING:` an die Antwort angehängt, Wiederholungen werden zu einer
  Anzahl `(xN)` zusammengefasst.

So werden Warnungen, die bei der Arbeit mit der Live-API entstehen, zu Text, den
die KI liest, statt zu Meldungen, die in der Max-Konsole verloren gehen. Die
Markierung dient außerdem als Integritätsprüfung: Fehlt sie, wirft der Empfänger
lautstark einen Fehler, statt eine fehlerhafte Nachricht zu parsen.

Das ist mehr Mechanik, als ein einzelner Prozess bräuchte, und genau das
ermöglicht es [einem Gerät](/how-it-works/running-inside-live), gleichzeitig
einen Node.js-Server und Steuerung von Live in Echtzeit anzubieten.
