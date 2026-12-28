---
title: Warum keine Ableton-Extension?
description:
  Warum Producer Pal keine Ableton-Extension ist. Was das neue Extensions SDK
  heute kann und was nicht, und was sich ändern müsste.
sourceHash: "973d4ebfa256a819"
---

# Warum keine Ableton-Extension? {#why-not-an-ableton-extension}

Mit Abletons neuem **Extensions SDK** können Entwickler Live mit JavaScript
erweitern. Die Frage _„Wird es eine Producer-Pal-Extension geben?“_ ist also
berechtigt, und ich höre sie oft. Ich habe mir das mehr als einmal angesehen und
bin bei _noch nicht_ gelandet. Hier ist meine Begründung, damit du selbst
abwägen kannst.

::: tip KURZE ANTWORT

Stand heute kann das Extensions SDK einiges nicht, worauf Producer Pal
angewiesen ist: Es kann die Wiedergabe nicht starten und keine Clips und Szenen
starten, es sieht nur einen Teil des Live-Sets, und es kann sich zwischen den
Schritten nicht zuverlässig merken, welcher Clip welcher ist. Was es
_zusätzlich_ bietet (Rendern und Dateiimport), kann Producer Pal schon auf
anderem Weg. Und die Fähigkeit, auf die die meisten hoffen, „resample meinen
Synth zu Audio“, hat es überhaupt nicht.

Producer Pal läuft schon heute über **Max for Live** in Ableton, und das kann
all das bereits. Eine Extension würde also im Moment _weniger_ Möglichkeiten und
_mehr_ Installationsaufwand bedeuten, keinen Fortschritt.

:::

## Was eine „Extension“ überhaupt ist {#what-an-extension-even-is}

Eine Ableton-**Extension** ist ein kleines Programm in JavaScript, das Ableton
Live im Hintergrund ausführt, solange es geöffnet ist. Das Extensions SDK gibt
diesem Programm eine ausgewählte Reihe von Befehlen für die Arbeit mit einem
Live-Set: eine Spur erstellen, einen Clip umbenennen, ein Tempo auslesen und so
weiter.

Gedacht ist es für eine bestimmte Art von Aufgabe: **Stapelbearbeitung und
Offline-Verarbeitung, ausgelöst über Lives eigene Menüs**, etwa „benenne jeden
Clip nach einem Muster um“ oder „entferne die Stille aus dieser Audiodatei“.
Abletons Dokumentation sagt offen, dass Extensions nicht für Echtzeitsteuerung
gedacht sind, und die Befehle spiegeln das wider.

Producer Pal ist ein anderes Kaliber. Ein KI-Assistent muss tun, was du willst,
wann immer du es willst: auf Play drücken, eine Szene starten und über ein
langes Gespräch hinweg Dutzende Clips im Blick behalten. Genau da stößt das
Extension-Modell, so wie es heute ist, an seine Grenzen.

## Was das SDK nicht kann, Producer Pal aber braucht {#what-the-sdk-can-t-do-that-producer-pal-needs}

### Es kann die Wiedergabe nicht steuern {#it-can-t-control-playback}

Das SDK hat keinen Befehl, um die Wiedergabe zu starten oder zu stoppen oder um
einen Clip oder eine Szene zu starten. Producer Pal ist nicht nur ein Editor.
Vieles, was es nützlich macht, ist _„spiel das ab“_, _„starte den Refrain“_,
_„loope Takt 5-8“_. All das braucht eine Transportsteuerung, die das SDK derzeit
nicht bietet.

### Es sieht nur einen Teil des Live-Sets {#it-can-only-see-part-of-the-live-set}

Das SDK stellt eine handverlesene Auswahl an Eigenschaften bereit. Producer Pal
liest für seine Arbeit deutlich mehr: ob eine Spur scharfgeschaltet werden kann,
ob sie eine Gruppe ist, ihren Monitoring-Status, welcher Clip gerade läuft,
Taktarten und vieles mehr. Und es gibt keinen „Notausgang“, um etwas außerhalb
dieser Auswahl zu lesen oder zu setzen. Die Lücken lassen sich also kaum
umgehen.

### Es kann sich nicht zuverlässig merken, welcher Clip welcher ist {#it-can-t-reliably-keep-track-of-which-clip-is-which}

Wenn Producer Pal der KI sagt „hier ist Clip #42“, kommt die KI vielleicht viele
Schritte später auf genau diesen Clip zurück, nachdem du Clips verschoben,
Spuren hinzugefügt oder dein Set umgebaut hast. Producer Pal verlässt sich
darauf, dass Live jedem Objekt ein **festes Namensschild** gibt, das an ihm
hängen bleibt, egal wohin es wandert.

Das Extensions SDK funktioniert anders. Seine Referenzen sind eher wie
**Sitzplatznummern in einem Theater, die jedes Mal neu verteilt werden, wenn
jemand aufsteht**: Sobald ein Clip oder eine Spur sich bewegt, ändert sich die
Referenz, und die alte zeigt womöglich auf etwas anderes. Für einen schnellen,
einmaligen Menübefehl ist das kein Problem. Für eine KI, die sich über ein
Gespräch hinweg eine Karte deines ganzen Projekts merkt, wird es zur ständigen
Quelle von „Moment, welchen Clip meintest du?“-Verwechslungen.

### Es kann deine Sample-Ordner nicht durchsuchen {#it-can-t-browse-your-sample-folders}

Eine Extension _kann_ eine bestimmte Datei von einem beliebigen Pfad
importieren, weil Live das für sie erledigt und die Datei ins Projekt kopiert.
Was sie nicht kann, ist Dateien selbst **finden**: Ihr Code ist auf ihren
privaten Speicher und einen temporären Ordner beschränkt, ohne Möglichkeit,
deine Dokumente, deine Sample-Library oder sonst etwas aufzulisten oder zu
durchsuchen (und Ableton hat angekündigt, dass das heutige Berechtigungsmodell
zu einer strengeren Sandbox werden soll). Es gibt nicht einmal einen nativen
Dateiauswahldialog, du müsstest also selbst einen in einer Webview bauen. Die KI
könnte daher nicht deine Library durchstöbern und den passenden Loop auswählen;
bestenfalls würdest du sie von Hand auf bestimmte Dateien hinweisen. Producer
Pal durchsucht dagegen deine Live-Library, einschließlich aller Ordner, die du
im Browser von Live unter Orte hinzufügst, und verweist auf die Dateien an ihrem
Platz, statt sie zu kopieren.

## Was das SDK _kann_, Max for Live aber nicht, und wie ich das bewerte {#what-the-sdk-can-do-that-max-for-live-can-t-and-how-i-weigh-it}

Fairerweise: Das SDK bringt ein paar Dinge mit, die ein normales
Max-for-Live-Gerät nicht kann. So bewerte ich jedes davon:

| Das SDK bietet…                              | Meine Bewertung                                                                                                                                                       |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Eine Datei ins Projekt importieren**       | Producer Pal kann schon aus jeder Audiodatei auf der Festplatte Clips erstellen. „In den Projektordner kopieren“ ist eine nette Bequemlichkeit, keine neue Fähigkeit. |
| **Einen Audiobereich in eine Datei rendern** | Producer Pal hat für jeden Audio-Clip schon die Sample-Datei. Neu wäre nur das Bouncen eines beliebigen Zeitbereichs, gelegentlich praktisch, aber selten nötig.      |
| **Native Pop-up-Dialoge und Menüs**          | Die sind darauf ausgelegt, dass ein Mensch sich durch Lives Oberfläche klickt. Producer Pal wird über ein Gespräch gesteuert, das passt nicht so recht.               |
| **Gruppiertes Rückgängig**                   | Producer Pals [Remote Script](/guide/remote-script) macht schon jede Anfrage zu einem einzigen Rückgängig-Schritt. Das ist also keine neue Fähigkeit.                 |

### Worauf die meisten hoffen, und was das SDK noch nicht kann {#the-thing-people-most-hope-for-and-the-sdk-can-t-do-it-yet}

Wirklich spannend _wäre_ es, **ein MIDI-Instrument in Audio umzuwandeln**: einen
Synth resamplen, ein Drum Rack einfrieren, einen Part zu einem Sample bouncen.

Im Moment kann das SDK das nicht. Sein einziger Render-Befehl funktioniert nur
auf **Audio-Spuren** und nimmt den Klang nur _vor_ den Effekten der Spur auf. Es
gibt keine Möglichkeit, ein MIDI-Instrument zu rendern, und kein Einfrieren,
kein Flatten, kein Bouncen. (Das habe ich direkt im Code des SDK geprüft.) Der
überzeugendste Grund für eine Extension fehlt also noch. Ein Coding-Agent kann
das schon heute von außerhalb von Live, mit den
[begleitenden Audio-Skills](/guide/skills#companion-skills).

## „Aber könnte Producer Pal nicht beides nutzen?“ {#but-couldn-t-producer-pal-use-both}

Theoretisch ja. Du könntest eine Extension laufen lassen _und_ ein
Max-for-Live-Gerät für alles behalten, was die Extension nicht kann. Ich habe
mir angesehen, wie andere, die KI-Tools für Live bauen, das angegangen sind. Sie
sind an dieselben Grenzen gestoßen, und um wirklich etwas zu erreichen, schraubt
am Ende jeder ein **Max-for-Live-Gerät** neben die Extension, liest die
gespeicherte Projektdatei offline aus oder verzichtet einfach. Für sich genommen
ist die Extension nur ein Bote; die eigentliche Arbeit macht ein
Max-for-Live-Gerät (oder niemand).

Das sieht man auch in ihrem Code, du musst mir also nicht einfach glauben. Im
Quellcode eines Projekts steht, dass der Transport _„not supported by [the]
Ableton Extension API… no transport/view API yet“_ ist, und für Wiedergabe und
Taktart werden leere Werte zurückgegeben. Ein anderes beschreibt seine
Objektreferenzen als _„ephemeral… so the agent never holds them across turns“_,
also dasselbe Problem mit den neu verteilten Sitzplätzen, in eigenen Worten. Ein
paar davon haben sogar mit einer Max-for-Live-Brücke angefangen und beim Wechsel
zum SDK Fähigkeiten aufgegeben.

Producer Pal **ist bereits dieses Max-for-Live-Gerät**, und Max for Live kann
schon, was die Extension nicht kann: Wiedergabe, das vollständige Live-Set,
stabile Referenzen, deine Sample-Ordner. Eine Extension obendrauf würde nichts
Neues freischalten; sie wäre nur ein zweites Teil zum Installieren, mit dem
eingeschränkteren Teil vorne dran.
([Neugierig, wie das funktioniert? Hier ist die Motorhaube offen. →](/how-it-works/running-inside-live))

## „Würde eine Extension nicht mehr Leute erreichen?“ {#wouldn-t-an-extension-reach-more-people}

Das ist der verlockendste Grund, eine zu wollen: Eine Extension ohne Max for
Live würde doch sicher _jedem_ mit Live erlauben, Producer Pal zu nutzen? Das
habe ich auch angenommen, bis ich nachgesehen habe. Laut
[Abletons eigenen FAQ](https://www.ableton.com/live/extensions/) brauchen
Extensions **Live Suite** und sind „nicht in Live Standard, Intro oder Lite
verfügbar“.

Das ist dasselbe Publikum, das schon Max for Live nutzen kann, wenn nicht sogar
ein _kleineres_: Max for Live ist in Suite enthalten, lässt sich aber auch zu
**Live Standard** als kostenpflichtige Erweiterung dazukaufen. Das heutige
Producer Pal kann also theoretisch ein paar Leute erreichen, die eine Extension
nicht erreichen würde.

## Was meine Meinung ändern würde {#what-would-change-my-mind}

Das SDK wird schnell besser, und ich freue mich ehrlich, dass es das gibt. Ich
würde gern darauf aufbauen, sobald es Folgendes kann:

1. **Ein MIDI-Instrument zu Audio rendern** (Resample / Einfrieren / Bounce),
   das Stück, das eine Audio-Erweiterung lohnenswert machen würde.
2. **Stabile Referenzen auf Objekte halten**, die das Verschieben und Umbauen
   eines Sets überstehen. Genau das braucht eine KI, um über ein ganzes Projekt
   hinweg zu denken.

Solange nicht wenigstens eins davon kommt, würde dir eine Extension weniger
bieten, als Producer Pal schon kann. Deshalb ist das noch kein Schritt, den ich
gehen möchte. Ich verfolge es genau und aktualisiere diese Seite, wenn sich
etwas ändert.

## Hast du etwas gefunden, das ich übersehen habe? {#found-something-i-missed}

Durchaus möglich: Das SDK ist neu und entwickelt sich schnell, und ich würde
mich freuen, falsch zu liegen. Wenn du eine Fähigkeit entdeckt hast, die ich
übersehen habe, zeig sie mir gern.
[Abletons Extensions-Seite](https://www.ableton.com/live/extensions/) ist eine
gute Quelle zum Verlinken, und du kannst eine
[GitHub Discussion](https://github.com/adamjmurray/producer-pal/discussions)
starten oder auf [Discord](https://discord.gg/rmU3DSzgwH) Hallo sagen. Ich lese
jede Nachricht und passe meine Sicht an, wenn sich die Fakten ändern.
