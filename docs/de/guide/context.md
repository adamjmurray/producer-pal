---
title: Kontext & Gedächtnis
description:
  Bring Producer Pal dein Projekt und deinen Geschmack bei. Wie Projektkontext,
  globaler Kontext und Gedächtnis funktionieren und wie du sie bearbeitest.
sourceHash: "0635b3289384bb2d"
---

# Kontext & Gedächtnis {#context-memory}

Producer Pal merkt sich Dinge über deine Musik und über dich in drei Ebenen, die
in jeder Unterhaltung verfügbar sind:

| Ebene                | Beantwortet                       | Gespeichert                                                           |
| -------------------- | --------------------------------- | --------------------------------------------------------------------- |
| **Projektkontext**   | Was ist _dieses_ Live-Set?        | Im Max-for-Live-Gerät dieses Projekts; es reist mit dem Set mit       |
| **Globaler Kontext** | Was willst du immer?              | Auf deinem Computer, in `~/.producer-pal/context.md`                  |
| **Gedächtnis**       | Was hat die KI über dich gelernt? | Auf deinem Computer, eine Datei pro Fakt in `~/.producer-pal/memory/` |

`~` ist dein Benutzerordner, `~/.producer-pal` ist also:

- **macOS**: `/Users/you/.producer-pal`
- **Windows**: `C:\Users\you\.producer-pal`

In diesem Ordner liegen die Dateien hinter jeder Ebene. Du kannst ihn öffnen, um
sie direkt zu bearbeiten oder zu sichern.

Projektkontext und globalen Kontext schreibst du von Hand. Das Gedächtnis ist
das eigene Notizbuch der KI: Sie hält Fakten fest, während du arbeitest, und du
kannst sie bearbeiten. Die KI kann alle drei mit dem
[Context-Tool](/features/tools#ppal-context) bearbeiten.

Alle drei erreichen jeden Client (die eingebaute
[Chat-Oberfläche](/guide/chat-ui), externe MCP-Clients wie Claude Desktop und
die [REST-API](/guide/rest-api)), weil sie mit dem Ergebnis von `ppal-connect`
mitgeschickt werden, egal über welchen Weg es aufgerufen wurde.

## Der Kontext-Editor {#the-context-editor}

Der Editor hat einen Tab pro Ebene und zwei weitere Tabs, mit denen du anpasst,
wie die KI angewiesen wird. Du öffnest ihn über:

- Den Button **Context** im Kopfbereich der [Chat-Oberfläche](/guide/chat-ui)
- Den Button **Open Editor** im [Context-Tab](/guide/device#context-tab) des
  Geräts
- Den Link **Edit Context** neben dem Context-Tool in den Tools-Einstellungen
  der Chat-Oberfläche

Alle Tabs haben denselben Rahmen: Änderungen werden beim Tippen **automatisch
gespeichert** (im Kopfbereich steht „Saved“), eine Größenanzeige nennt die
Zeichenzahl und die ungefähren Token-Kosten, und die Buttons zum Importieren (⬆)
und Exportieren (⬇) lesen und schreiben Markdown-Dateien. Du kannst auch eine
`.md`-Datei auf den Editor ziehen. KI und Editor bleiben synchron: Schreibt die
KI, während du einen Tab offen hast, bietet ein Hinweisbanner an, neu zu laden.

## Project {#project}

<img src="/img/producer-pal-context-project.png" alt="Tab Project" width="700"/>

Notizen zum Live-Set, an dem du arbeitest: Genre und Tempo, wie das Arrangement
aufgebaut ist, welche Spur was macht und welche Regeln eingehalten werden
sollen.

Der Projektkontext wird im Producer-Pal-Gerät dieses Projekts gespeichert und
reist so mit dem Live-Set mit. Zusätzlich wird er in eine Datei in deinem
Live-Projektordner gespiegelt, damit er erhalten bleibt, wenn du das Gerät
löschst oder aktualisierst. Es ist derselbe Text wie im
[Context-Tab](/guide/device#context-tab) des Geräts; das Gerät zeigt ihn in
einem kleinen Feld, der Editor gibt ihm Platz.

Diese Spiegelung ist eine Datei `Producer Pal Project Context.md` (eine Datei,
die sich alle Sets im Ordner teilen). Sie wird wiederhergestellt, wenn die KI
zum ersten Mal ein Tool auf einem neuen Gerät verwendet. Sie ist eine Sicherung,
nicht die maßgebliche Quelle: Normalerweise rührst du sie nie an, und du kannst
sie gefahrlos löschen. (Anders als die beiden Ebenen unten ist das die einzige
Kontextdatei, die bei deinem Projekt liegt statt unter `~/.producer-pal`.) Sieh
dir an,
[wann ein Upgrade ihn trotzdem verlieren kann](/support/known-issues#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices).

Halte ihn beim Projekt, nicht bei dir. „Die Kick bleibt Four-on-the-Floor“
gehört hierher; „Ich arbeite immer in a-Moll“ gehört in Global.

## Global {#global}

<img src="/img/producer-pal-context-global.png" alt="Tab Global" width="700"/>

Notizen, die für alles gelten, was du machst: die Genres und Tempi, in denen du
arbeitest, deine Produktionsgewohnheiten, Konventionen, die die KI beachten
soll, und Dinge, die sie nie tun soll.

Der globale Kontext wird auf deinem Computer gespeichert. So begleitet er dich
von Projekt zu Projekt, und ein neues Live-Set startet schon mit deinen
Vorlieben.

::: tip Die KI kann keine der beiden Ebenen allein durch ihre eigene Änderung ersetzen

Wenn die KI Projektkontext oder globalen Kontext bearbeitet, schreibt sie das
ganze Dokument neu. Ein Modell, das nur seinen neuen Fakt schickt, würde also
alles andere damit ersetzen. Producer Pal überspringt einen Schreibvorgang, der
nichts vom Vorhandenen behält, und weist die KI an, den bestehenden Inhalt
zusammen mit ihrer Ergänzung erneut zu senden. Das ist eine Absicherung gegen
komplettes Ersetzen, keine Prüfung beim Zusammenführen: Ein Schreibvorgang, der
einen Teil deiner Notizen behält und den Rest verwirft, geht trotzdem durch.
Eine Ebene absichtlich zu leeren funktioniert weiterhin, im Editor oder indem du
die KI bittest, sie zu leeren.

:::

## Instructions {#instructions}

<img src="/img/producer-pal-context-instructions.png" alt="Tab Instructions" width="700"/>

Der System-Prompt für die eingebaute Chat-Oberfläche. Er bringt eine Vorgabe mit
(im Editor angezeigt, mit ihrer Größe), die der KI sagt, als Assistent für
Musikkomposition zu arbeiten und ihre Tools zu nutzen, statt dich nach Details
zu fragen, die sie selbst nachsehen könnte.

Fang einfach an zu tippen, um ihn dir anzupassen: Die erste Änderung macht aus
der Vorgabe deine eigene bearbeitbare Kopie, und der Papierkorb-Button setzt sie
auf die Vorgabe zurück. Nur die eingebaute Chat-Oberfläche verwendet das.
Externe Apps wie Claude Desktop oder Claude Code bringen ihren eigenen
System-Prompt mit.

::: warning Das ersetzt, statt zu ergänzen

Eigene Anweisungen ersetzen die Vorgabe vollständig. Wenn sich die KI weiter wie
der Assistent von Producer Pal verhalten soll, bearbeite die Vorgabe, statt sie
zu leeren und mit einer leeren Seite anzufangen. Um eine Vorliebe
_hinzuzufügen_, nutze stattdessen den globalen Kontext. Genau dafür ist er da.

:::

## Skills {#skills}

<img src="/img/producer-pal-context-skills.png" alt="Tab Skills" width="700"/>

Die **Producer Pal Skills** sind die Anweisungen, die die KI beim Verbinden
erhält: wie sie Noten schreibt, Clips bearbeitet, Instrumente baut und deine
Bibliothek durchsucht. Im Tab Skills kannst du jedes Fragment davon
überschreiben oder ganz weglassen. Im Dropdown wählst du ein Fragment; jedes ist
mit seinem Dateinamen aufgeführt, demselben Namen, den eine `@include`-Zeile
verwendet, und der Datei, in der deine Überschreibung gespeichert wird. Titel
und eine kurze Erklärung des Fragments stehen daneben. Jedes zeigt beim Öffnen
die Vorgabe von Producer Pal, und sobald du hineintippst, wird daraus deine
eigene Überschreibung. Die Checkbox **Include** neben dem Dropdown nimmt das
Fragment aus dem heraus, was die KI erhält, und behält deine Überschreibung für
den Fall, dass du es wieder einschaltest.

Angepasste Fragmente sind im Dropdown mit ✎ markiert, mit ✕, wenn sie
ausgeschaltet sind, und mit ⚠, wenn sich die eingebaute Version in einem neueren
Producer-Pal-Release geändert hat, nachdem du sie kopiert hast (deine
Überschreibung gilt weiterhin; die Markierung sagt dir nur, dass sie jetzt
veraltet ist). ⚠ markiert außerdem ein Fragment, dessen Datei nicht gelesen
werden kann (öffne es, um zu sehen, warum), und eine ältere Überschreibung, die
Text wiederholt, den Producer Pal inzwischen in einem eigenen Fragment schickt,
sodass die KI ihn doppelt liest (öffne es, um zu sehen, wie du das behebst).

Sobald du ein Fragment angepasst hast, stellt **Show default** die eingebaute
Version neben deine Überschreibung, damit du siehst, was du geändert hast:

<img src="/img/producer-pal-context-skills-customized.png" alt="Ein angepasstes Skills-Fragment" width="700"/>

- **Your override** (links) ist bearbeitbar und speichert automatisch
- **Default** (rechts) ist die eingebaute Version, mit **Copy**, um ihren Text
  zu kopieren, und **Hide**, um wieder auf eine Spalte zu wechseln
- Der Papierkorb-Button neben „Your override“ setzt das Fragment zurück und
  löscht die Überschreibung

Der Augen-Button am Ende der Bedienzeile zeigt, was die KI tatsächlich erhält:
das ganze zusammengesetzte Dokument für eine bestimmte Notation und Modellgröße,
mit deinen Überschreibungen. Das oben angepasste Bibliotheksfragment erscheint
hier an seiner Stelle, genau dort, wo es eingebunden wird:

<img src="/img/producer-pal-context-skills-preview.png" alt="Skills-Vorschau" width="700"/>

Das Abzeichen ★ markiert die Kombination, die deine aktuellen Einstellungen
verwenden, und die Größenanzeige zeigt, warum Kürzen wichtig ist: Alles hier
wird in jeder Unterhaltung gesendet. **Enabled tools only** lässt die Abschnitte
weg, die kein eingeschaltetes Tool nutzen würde, und genau das bekommt eine neue
Unterhaltung; nimm das Häkchen heraus, um einen Abschnitt zu lesen, dessen Tools
gerade aus sind. Der Button `< >` wechselt zurück zum Bearbeiten.

Unter [Skills anpassen](/guide/customizing-skills) erfährst du, wie die
Fragmente zusammenhängen und wie du ganze Bereiche weglässt, die du nie
brauchst.

## Memory {#memory}

<img src="/img/producer-pal-context-memory.png" alt="Tab Memory" width="700"/>

Das Gedächtnis ist das eigene Notizbuch der KI über dich, über Projekte hinweg.
Den globalen Kontext schreibst du als einen Textblock; das Gedächtnis dagegen
ist eine Liste kleiner Fakten, die die KI aufschreibt, sobald sie sie lernt („du
willst Hi-Hats nie hart quantisiert“), gespeichert als eine Datei pro Fakt.

Jeder Eintrag hat drei Teile:

- **Name**: ein kurzer Slug und der Dateiname in `~/.producer-pal/memory/`
- **Beschreibung**: ein einzeiliger Erinnerungsanker
- **Memory**: der Fakt selbst

Nur die **Namen und Beschreibungen** werden der KI in jeder Unterhaltung als
Index geschickt. Einen vollständigen Eintrag liest sie nur, wenn die
Beschreibung nahelegt, dass er relevant ist. So bleibt ein wachsendes Gedächtnis
günstig: Hundert Fakten kosten hundert Zeilen, nicht hundert vollständige Texte.

::: tip Schreib Beschreibungen als Anker, nicht als Titel

Die Beschreibung ist das _Einzige_, was die KI immer sieht, also muss sie sagen,
wann die Erinnerung wichtig ist. „Mag keine starr quantisierten Hi-Hats; will
Swing“ ist ein Nachschlagen wert. „Hi-Hat-Kram“ nicht.

:::

Mit **New memory** fügst du selbst einen Eintrag hinzu, mit einem Klick auf
einen Eintrag bearbeitest du ihn, und mit dem Papierkorb-Button löschst du ihn.
Wenn du einen Eintrag umbenennst, wird auch seine Datei umbenannt.

::: details Gedächtnis im Small model mode

Der [Small model mode](/features#small-model-mode) schaltet das Gedächtnis ab:
Der Index wird nicht gesendet, und die KI kann nur Projektkontext und globalen
Kontext lesen und schreiben. Kleinere Modelle kommen mit weniger beweglichen
Teilen besser zurecht, und den Schritt, Erinnerungen bei Bedarf zu laden,
überspringen sie gern.

:::

## Was die KI beim Verbinden sieht {#what-ai-sees-when-it-connects}

Beim Verbinden werden die drei Ebenen der Reihe nach an das Ergebnis angehängt:
dein Projektkontext, dann dein globaler Kontext, dann der Gedächtnis-Index.
Skills und die Kontextebenen werden alle vorab gesendet (ebenso deine eigene
Systemanweisung in der eingebauten Chat-Oberfläche). Wenn eine Unterhaltung also
begonnen hat, bevor du etwas geändert hast, starte eine **neue Unterhaltung**,
damit die Änderung greift.

Damit die KI eine Ebene nicht liest, leere sie. Damit die KI in keine davon
_schreibt_, schalte das Context-Tool aus (die Checkbox **Context** in den
[Tools-Einstellungen](/guide/chat-ui#tools) der Chat-Oberfläche; andere
MCP-Clients haben ihren eigenen Weg, ein Tool zu deaktivieren).
