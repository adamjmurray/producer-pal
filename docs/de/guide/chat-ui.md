---
description:
  "Anleitung zur Chat-Oberfläche von Producer Pal: KI-Chat im Browser für
  Ableton Live. Verlauf, Sprachmodus, Subagenten, Presets und Einstellungen."
outline: [2, 3]
sourceHash: "206185a3a3663b0d"
---

# Chat-Oberfläche {#chat-ui}

Die eingebaute Chat-Oberfläche ist ein Chat im Browser, der mit Producer Pal
mitgeliefert wird. Du musst keine weitere App installieren.

![Chat-Oberfläche](/img/producer-pal-chat.png)

## Erste Schritte {#getting-started}

1. Klicke im Tab „Main“ der [Geräteoberfläche](/guide/device) auf „Open Chat UI“
2. Richte deinen KI-Anbieter in den [Einstellungen](#settings) ein (sie öffnen
   sich beim ersten Mal automatisch). Bis dahin zeigt der Chat einen Button „Set
   up chat“, der sie wieder öffnet, und du kannst keine Nachrichten senden
3. Klicke auf „Quick Connect“, um dich mit Ableton Live zu verbinden

## Kopfzeile {#header-bar}

### Links {#left}

<img src="/img/producer-pal-chat-header-left.png" alt="Kopfzeile links" width="400"/>

- **Verlaufsleiste** - Blendet die Seitenleiste mit dem Gesprächsverlauf ein
  oder aus
- **Neues Gespräch** - Startet ein neues Gespräch
- **Lesezeichen-Stern** - Heftet das aktive Gespräch an
- **Logo, Titel & Version** - Zeigt einen Link „update“, wenn eine neuere
  Version verfügbar ist, und „script update“ oder „restart Live“, wenn das
  [Remote Script](/guide/remote-script#updating) aktualisiert werden muss oder
  Live neu starten muss, um die installierte Version zu laden
- **Verbindungsstatus** - Zeigt „Ready“, wenn eine Verbindung zu Ableton besteht

### Rechts {#right}

<img src="/img/producer-pal-chat-header-right.png" alt="Kopfzeile rechts" width="450"/>

- **Anbieter & Modell** - Klicke darauf, um die Verbindungseinstellungen zu
  öffnen
- **Anzahl der Tools** - Klicke darauf, um die Tool-Einstellungen zu öffnen
- **Modellgröße** - Zeigt den Modus „large model“ oder „small model“
- **Hilfe (?)** - Link zur Dokumentation. Du kannst sie (hier und in den
  Einstellungen) mit **Show help links** unter [Preferences](#preferences)
  ausblenden
- **Kontext** - Öffnet den [Kontext-Editor](/guide/context) in einer größeren
  Ansicht. Dort bringst du der KI dein Projekt (**Project**) und deine Vorlieben
  (**Global**) bei, passt ihren Systemprompt (**Instructions**) und ihre Skills
  (**Skills**) an und siehst nach, was sie sich über dich merkt (**Memory**).
  Mit dem Schließen-Button (✕) kehrst du zum Chat zurück
- **Einstellungen-Zahnrad** - Öffnet den Einstellungsdialog

## Gesprächsverlauf {#conversation-history}

<img src="/img/producer-pal-chat-history-panel.png" alt="Gesprächsverlauf" width="400"/>

Blende die Verlaufsleiste mit dem Leisten-Symbol in der Kopfzeile ein oder aus.
Auf dem Handy nimmt sie die volle Breite ein, auf größeren Bildschirmen
erscheint sie als Seitenleiste.

### Suche {#search}

Das Suchfeld filtert die Liste nach Titel, Nachrichtentext und
Sprachtranskripten. Lösche die Eingabe mit dem ✕, um wieder die ganze Liste zu
sehen.

### Lesezeichen {#bookmarks}

Markiere ein Gespräch mit einem Stern, um es im Bereich **Bookmarks** oben in
der Liste anzuheften. Gespräche mit Lesezeichen werden nie automatisch gelöscht,
wenn das Speicherlimit erreicht ist. Du kannst das Lesezeichen über den Stern in
der Kopfzeile oder in der Zeile des Gesprächs setzen und entfernen.

### Gespräche verwalten {#managing-conversations}

Jedes Gespräch in der Liste hat Aktionsbuttons, die erscheinen, wenn du mit der
Maus darüberfährst:

- **Rename** - Klicke auf das Stift-Symbol, um den Titel direkt zu bearbeiten
  (Enter zum Speichern, Escape zum Abbrechen)
- **Export** - Lädt ein einzelnes Gespräch als JSON-Datei herunter
- **Delete** - Entfernt das Gespräch aus dem Verlauf. Ein Banner „Undo“
  erscheint und bleibt, bis du es schließt, sodass du ein versehentliches
  Löschen rückgängig machen kannst (die letzten zehn werden behalten, das
  neueste zuerst).

Wenn du das Gespräch wechselst oder ein neues startest, während noch eine
Antwort gestreamt wird, bricht das diese Antwort ab, deshalb fragt Producer Pal
vorher nach. Die angefangene Antwort bleibt in jedem Fall in dem Gespräch, zu
dem sie gehört.

Gespräche werden in der eingebauten Datenbank deines Browsers (IndexedDB)
gespeichert, Einstellungen im Local Storage, API-Schlüssel
[verschlüsselt](#settings). All deine Daten liegen also in genau diesem Browser
und Benutzerprofil und sind nicht verfügbar, wenn du den Browser oder das Profil
wechselst. Mit [Export & Import](#export-import) kannst du Gespräche zwischen
Browsern übertragen.

Es werden bis zu 200 Gespräche gespeichert. Ist das Limit erreicht, werden die
ältesten Gespräche ohne Lesezeichen automatisch entfernt.

### Export & Import {#export-import}

Die Werkzeugleiste oben in der Verlaufsleiste hat Buttons für:

- **Export all** - Lädt alle Gespräche als eine einzige JSON-Datei herunter
- **Import** - Lädt Gespräche aus einer zuvor exportierten JSON-Datei. Neue
  Gespräche werden hinzugefügt, vorhandene werden aktualisiert, wenn die
  importierte Version neuer ist

Ein Hinweisbanner bestätigt das Ergebnis jedes Vorgangs.

Ein importiertes Gespräch behält den Systemprompt, mit dem es exportiert wurde.
Weicht dieser Prompt von deinem ab, zeigt das Gespräch eine Warnung mit dem
vollständigen Prompt, denn das Modell wird ihm folgen. Importiere nur Dateien,
denen du vertraust.

## Gespräche {#conversations}

![Gespräch](/img/producer-pal-chat-conversation.png)

In Gesprächen siehst du:

- **Deine Nachrichten** - Was du eingegeben hast
- **KI-Antworten** - Ergebnisse und Vorschläge der KI
- **Tool-Nutzung** - Eingeklappte Anzeigen, wenn die KI Tools von Producer Pal
  nutzt
- **KI-Denken** - Aufklappbare Bereiche, die den Denkprozess der KI zeigen (nur
  bei manchen KI-Modellen)

### Aufklappbare Gedanken {#expandable-thoughts}

Manche KI-Modelle geben „Gedanken“ aus. Wenn sie das tun, siehst du einen mit 💭
markierten Bereich mit der ersten Zeile des Gedankens. Klicke darauf, um den
Denkprozess der KI zu sehen:

![Aufklappbare Gedanken](/img/producer-pal-chat-expandable-thoughts.png)

### Bearbeiten, Wiederholen & Verzweigungen {#editing-retrying-branches}

Du kannst ein Gespräch überarbeiten, ohne den bisherigen Stand zu verlieren:

- **Bearbeite** eine Nachricht, die du gesendet hast: Fahre mit der Maus
  darüber, klicke auf das Stift-Symbol, ändere den Text und sende ihn. Klicke
  auf ✕ an einem angehängten Bild, um ohne das Bild zu senden, zum Beispiel wenn
  ein Modell, das keine Bilder lesen kann, immer wieder scheitert.
- **Wiederhole** eine KI-Antwort: Klicke auf das Symbol ↻, um eine andere
  Antwort zu erzeugen.

Beide Aktionen **verzweigen** das Gespräch: Producer Pal behält das Original und
beginnt ab dieser Stelle eine neue Version, sodass der bisherige Weg nie
verloren geht. Hat ein Gesprächsschritt mehr als eine Version, erscheinen
darunter **‹ n/m ›-Pfeile** (zum Beispiel „2 / 2“): beim Bearbeiten unter der
bearbeiteten Nachricht, beim Wiederholen unter der Antwort. Klicke darauf, um
zwischen den Versionen zu wechseln. Das Gespräch wechselt dann auf diesen Zweig
und scrollt zu der Stelle, an der er abzweigt.

Alle Zweige eines Gesprächs teilen sich **einen einzigen Eintrag** in der
[Verlaufsleiste](#conversation-history) (mit der zuletzt genutzten Version).
Häufiges Verzweigen überfüllt deinen Verlauf also nicht.

## Nachrichteneingabe {#message-input}

### Denkstufe {#thinking-toggle}

Der Button 🧠 neben dem Textfeld legt fest, wie viel die KI nachdenkt, bevor sie
antwortet. Klicke darauf, um eine Stufe zu wählen:

- **Default** - Die KI entscheidet
- **Off** - So wenig Nachdenken, wie das Modell zulässt
- **Minimal**, **Low**, **Medium**, **High**, **Extra high**, **Max** - Mehr
  Nachdenken, was langsamer ist und mehr Tokens verbraucht

Das Menü zeigt nur die Stufen, die das aktuelle Modell unterstützt. Balken
hinter dem Gehirn zeigen die Stufe an: keine Balken bedeuten Default, ein graues
Gehirn bedeutet Off. Unterstützt das Modell eine gespeicherte Stufe nicht, wird
die nächstgelegene Stufe verwendet, die es unterstützt. Bei Modellen ohne
Denk-Einstellung ist der Button ausgeblendet. Der Anbieter Custom
(OpenAI-compatible) bietet nur Default, Low, Medium und High an. Jede andere
gespeicherte Stufe gilt dort als Default.

Die Standard-Denkstufe für neue Gespräche legst du in den
[Verbindungseinstellungen](#connection) fest. Das Menü im Eingabebereich
überschreibt sie für einzelne Nachrichten.

### Textfeld & Senden {#text-area-send}

- **Textfeld** - Gib deine Nachricht ein (Shift+Enter für eine neue Zeile)
- **Send / Stop** - Sendet deine Nachricht oder stoppt eine laufende Antwort
- **📎 Bilder anhängen** - Hänge Bilder im Format PNG, JPEG, GIF oder WebP an
  (bis zu 10 pro Nachricht, je 5 MB). Große Bilder werden vor dem Senden auf
  1568 px an der längsten Seite verkleinert. Du kannst ein Bild auch einfügen
  oder auf das Textfeld ziehen. Über dem Eingabefeld erscheinen Vorschaubilder,
  jedes mit einem ✕ zum Entfernen, und ein Bild kann auch ganz ohne Text
  gesendet werden.

Das Textfeld ist ein Markdown-Editor, deshalb rücken **Tab** und **Shift+Tab**
ein und aus, statt den Fokus zu verschieben. Um es mit der Tastatur zu
verlassen, drücke **Escape** und dann **Tab**. Escape gibt Tab für ein paar
Sekunden an die Seite zurück. Mit **Ctrl+M** wird das dauerhaft: Drücke es
einmal, und Tab verschiebt immer den Fokus, drücke es noch einmal, um das
Einrücken zurückzuholen. Dieselben Tasten funktionieren im Kontext-, Memory- und
Skill-Editor.

### Nachrichtenwarteschlange {#message-queue}

Du musst nicht warten, bis die KI fertig ist. Schreib einfach weiter und drücke
**Send**, während sie arbeitet. Deine Nachrichten reihen sich dann in eine
Warteschlange ein und erscheinen als blasse Sprechblasen am Ende des Gesprächs.
Jede hat ein **✕**, mit dem du sie vor dem Senden entfernen kannst.

Sobald die aktuelle Antwort fertig ist, werden die Nachrichten aus der
Warteschlange zusammen als dein nächster Gesprächsschritt gesendet, in der
Reihenfolge, in der du sie hinzugefügt hast. Eine Nachricht in die Warteschlange
zu stellen, kann auch eine lange Antwort mit vielen Tool-Aufrufen unterbrechen,
damit die KI schneller auf das eingeht, was du als Nächstes gesagt hast.

**Stop** leert die Warteschlange zusammen mit der laufenden Antwort. Schlägt
eine Antwort fehl, bleiben deine Nachrichten in der Warteschlange erhalten (sie
gehen nicht verloren) und werden beim nächsten Senden mitgeschickt.

## Subagenten {#subagents}

Die KI kann eine abgeschlossene Teilaufgabe an einen untergeordneten Assistenten
übergeben, der im selben Live-Set arbeitet. Schalte das mit der experimentellen
Checkbox **Subagent** unter **Advanced** im [Tab Tools](#tools) ein, und wähle
mit **Subagent preset** im [Tab Presets](#presets), womit die Helfer laufen.

Jeder Subagent ist nummeriert und erscheint als eigene Karte im Transkript.
Klappe sie auf, um das Ergebnis zu sehen, das er zurückgemeldet hat, und klappe
die Karte darin auf, um sein vollständiges Arbeitsprotokoll zu sehen. Wenn die
KI mehrere unabhängige Teilaufgaben auf einmal delegiert, laufen die Subagenten
parallel.

![Parallele Subagenten](/img/producer-pal-chat-subagents.png)

Ein Subagent kann später weitere Arbeit bekommen, statt durch einen neuen
ersetzt zu werden. Die KI macht das von sich aus, wenn es sinnvoll ist. Die
Karte dieses Durchlaufs ist mit **resumed** markiert und trägt dieselbe
Subagenten-Nummer, denn es ist derselbe Subagent, der mit allem weitermacht, was
er schon getan hat und weiß. Wenn du eine Änderung an der Arbeit eines
Subagenten verlangst („die Bassline von Subagent 2 ist zu voll, dünn sie aus“),
reicht das meist, damit die KI diesen Subagenten weiterlaufen lässt, statt neu
anzufangen.

::: tip Fortsetzen ist die günstige Variante

Ein neuer Subagent muss von Grund auf eingewiesen werden und liest das Live-Set
erneut, bevor er anfangen kann. Beim Fortsetzen fällt das alles weg, deshalb
kostet Folgearbeit am selben Material viel weniger.

:::

Drückst du **Stop**, während ein Subagent arbeitet, bleibt seine Arbeit
erhalten. Die Karte zeigt **stopped** und behält das Arbeitsprotokoll bis zu
diesem Punkt, und die KI kann den Subagenten fortsetzen, um die Aufgabe zu Ende
zu bringen. Eventuell musst du sagen, welchen, denn ein Durchlauf, der gestoppt
wurde, bevor er sich zurückgemeldet hat, gibt der KI seine Nummer nicht weiter.

Begrenzt ein Anbieter die Anfragen eines Subagenten (Rate Limit), zeigt seine
Karte einen Countdown **rate limited**, und der Subagent versucht es von selbst
erneut, statt zu scheitern. Parallel laufende Subagenten teilen sich diese
Wartezeit: Stößt einer an ein Limit, zeigen die anderen **waiting** und
pausieren mit, statt den Anbieter mit weiteren Anfragen zu überhäufen.

## Sprachmodus {#voice-mode}

Producer Pal hat einen experimentellen Sprachmodus, mit dem du freihändig laut
mit der KI sprechen kannst. Er ist bei zwei Anbietern verfügbar, jeweils mit dem
API-Schlüssel dieses Anbieters:

- **OpenAI**: das Modell **GPT Realtime 2.1 (Voice)** oder das schnellere,
  günstigere **GPT Realtime 2.1 Mini (Voice)**
- **Google**: das Modell **Gemini 4 Live (Voice)**

Um in den Sprachmodus zu wechseln, öffne die [Einstellungen](#settings), wähle
den **Provider** und das Sprachmodell dieses Anbieters. Statt des
Chat-Eingabefelds erscheinen dann die unten beschriebenen Sprachsteuerungen.
Unter [Spracheinstellungen](#voice) findest du die Optionen für Stimme,
Lautstärke, Sprecherwechsel-Erkennung und (nur bei OpenAI) Geschwindigkeit.

> Sprache funktioniert in Chrome und anderen Chromium-Browsern wie Edge (Edge
> ist nicht getestet, funktioniert aber wahrscheinlich). Firefox unterstützt die
> Sprachübertragung von OpenAI nicht, das Sprachmodell von Google (Gemini)
> funktioniert aber in Firefox.

<img src="/img/producer-pal-chat-voice-mode.png" alt="Sprachmodus" width="500"/>

### Mit der KI sprechen {#talking-with-the-ai}

Die Steuerleiste unten im Sprachbildschirm funktioniert wie das
Chat-Eingabefeld, nur für Sprache:

- **Talk / Stop** - Der erste Klick verbindet mit Ableton und öffnet dein
  Mikrofon. **Stop** beendet die Sitzung. Änderungen an den
  [Spracheinstellungen](#voice) gelten nach dem nächsten Stop → Talk.
- **Statusanzeige** - Ein farbiger Punkt mit Beschriftung zeigt den aktuellen
  Zustand:
  - **Listening, go ahead** (grün) - Die Sitzung läuft und dein Mikrofon ist
    offen. Fang an zu sprechen.
  - **Thinking, wait** (gelb) - Das Modell bereitet eine Antwort vor.
  - **Assistant speaking, wait** (bernsteinfarben) - Der Assistent spricht.
  - Dazu **Connecting…**, **Muted**, **Idle** und **Error** für die übrigen
    Zustände.
- **Mute / Unmute** - Erscheint, solange die Verbindung besteht und zugehört
  wird. Schaltet dein Mikrofon stumm, ohne die Sitzung zu beenden.
- **Interrupt** - Erscheint, während der Assistent nachdenkt oder spricht.
  Bricht die aktuelle Antwort ab, damit du übernehmen kannst (das bisherige
  Transkript bleibt erhalten). Wenn du stattdessen einfach durch Sprechen
  unterbrechen willst, aktiviere [Barge-in](#voice-settings).
- **Stimmenanzeige** - Zeigt die aktive Stimme. Sie wird bernsteinfarben, wenn
  du die Stimme während einer Sitzung in den Einstellungen änderst, als
  Erinnerung, dass die Änderung nach dem nächsten Stop → Talk gilt.
- **Denkstufe** - Dasselbe Denk-Menü pro Sitzung wie im Chat. Nur bei OpenAI:
  Das Sprachmodell von Gemini hat keine Denk-Einstellung, deshalb ist das Menü
  dort ausgeblendet.

### Transkript {#transcript}

Über den Steuerelementen erscheint ein laufendes Transkript, gestaltet wie ein
Chat-Gespräch. Es ist schreibgeschützt: Gesprochene Gesprächsschritte lassen
sich nicht bearbeiten oder wiederholen, da der Ton nicht gespeichert wird.
Sprachgespräche werden zusammen mit den Chat-Gesprächen im
[Verlauf](#conversation-history) gespeichert, sodass du sie später wieder
aufrufen kannst.

### Rate Limits {#rate-limits}

Begrenzt OpenAI die Anfragen deines Kontos während einer Sitzung, zeigt ein
Fehlerbanner einen Countdown und versucht es nach dessen Ablauf von selbst
erneut. Nach fünf Versuchen in Folge hört es auf, und du kannst auf **Retry
now** klicken, um es noch einmal zu versuchen.

::: tip Stößt du an Rate Limits?

Sprachsitzungen senden bei jedem Gesprächsschritt den gesamten Gesprächskontext
an das Modell, einschließlich der Skills und Tool-Definitionen von Producer Pal.
Eine Sitzung mit viel Kontext kann deshalb schneller an Rate Limits stoßen. Wenn
das passiert, aktiviere [**Small model mode**](#connection): Er lädt einen
kompakten Skill-Satz und kürzt die Tool-Beschreibungen, was deutlich verringert,
was bei jedem Schritt gesendet wird. Der Nachteil: Es ist eine globale
Einstellung (sie gilt auch für den Text-Chat) und reduziert einige Tool-Details.
Lass sie also aus, wenn du sie nicht brauchst.

:::

## Einstellungen {#settings}

Die Einstellungen öffnen sich als Dialog über der Seite. Klicke auf **Close**
(oder **Cancel**), drücke Escape oder klicke daneben, um sie zu schließen (gibt
es ungespeicherte Änderungen, wackelt der Dialog als Erinnerung, zu speichern
oder abzubrechen). Du kannst die Einstellungen schließen, bevor der Chat
eingerichtet ist, zum Beispiel nachdem du nur den Tab **Installation** benutzt
hast. Der Chat ist eingerichtet, sobald du mit einem API-Schlüssel speicherst
(oder mit einem lokalen Anbieter oder einem eigenen Endpunkt mit URL).

Die Einstellungen werden in deinem Browser gespeichert, damit du die Einrichtung
nicht jedes Mal neu machen musst. API-Schlüssel werden verschlüsselt
gespeichert, liegen also nie als Klartext im Local Storage. Das ersetzt aber
keinen Schutz auf Betriebssystemebene, denn alles, was in deinem Browser Code
ausführt, kann sie trotzdem entschlüsseln. Wenn dir das Sorgen macht, nutze
einen privaten Browser oder lösche deine Einstellungen nach der Nutzung.

Wurde ein aktives Gespräch mit einem anderen Modell oder Anbieter gestartet als
den aktuellen Standardwerten, erscheint ein Hinweis, dass Änderungen nur für
neue Gespräche gelten.

Mehr dazu, wie du bestimmte KI-Anbieter einrichtest, findest du in der
[Installationsanleitung für KI mit der Chat-Oberfläche](/installation/chat-ui).

### Connection {#connection}

Im Tab Connection wählst und konfigurierst du deinen KI-Anbieter und dein
Modell:

<img src="/img/producer-pal-chat-settings-connection.png" alt="Verbindungseinstellungen" width="500"/>

- **Provider** - Wähle zwischen Google, Mistral, OpenAI, Anthropic, Unsloth
  (lokal), Ollama (lokal), Bionic / LM Studio (lokal), OpenRouter, Vercel AI
  Gateway oder Custom (OpenAI-compatible)
- **API Key** - Dein API-Schlüssel (für Cloud-Anbieter)
- **Test Connection** - Prüft vor dem Speichern, ob deine Anbieter-Einstellungen
  funktionieren
- **Model** - Wähle ein Modell oder gib einen eigenen Modellnamen ein
- **Thinking** - Standard-Denkstufe für neue Gespräche. Zeigt die Stufen, die
  das gewählte Modell unterstützt. Lässt sich auch pro Nachricht über das
  Denk-Menü im Eingabebereich überschreiben
- **Small model mode** - Kürzt die Tool-Beschreibungen, um bei lokalen Modellen
  Kontext zu sparen. Empfohlen für Unsloth, Ollama oder Bionic. Auf einem Handy
  oder einem anderen Computer gilt er nur für diesen Browser
  ([Fernzugriff](/installation/remote-access))

#### Einstellungen für lokale KI (Unsloth, Ollama, Bionic) {#local-ai-settings-ollama-bionic}

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Ollama-Einstellungen" width="500"/>

Mit **Test Connection** prüfst du, ob dein Server für lokale Modelle läuft und
unter der eingestellten URL erreichbar ist.

Lokale Modelle haben eine einstellbare URL. Nur Unsloth braucht einen
API-Schlüssel: Erstelle ihn in Unsloth unter **Settings** &rarr; **API &
Deploy**.

- **URL** - Serveradresse (Standard: `http://localhost:8888` für Unsloth,
  `http://localhost:11434` für Ollama, `http://localhost:1234` für Bionic)
- **Model** - Wähle aus den Modellen, die der Server heruntergeladen hat
  (geladene sind markiert), oder wähle **Other...**, um einen Namen einzugeben.
  Ist der Server nicht erreichbar, zeigt Ollama eine Liste vorgeschlagener
  Modelle (mit **Other...**) und Bionic ein Feld zum Eingeben des Namens. Bionic
  listet jedes Modell einmal auf, mit seiner Quantisierung, etwa Q4_K_M, und der
  Zahl der Varianten, die du heruntergeladen hast. Geladen wird nur die in
  Bionic ausgewählte Variante. Varianten wechselst du dort. Die Liste von
  Unsloth braucht zuerst den API-Schlüssel
- **Context size (tokens)** (Ollama und Bionic) - Wie viel vom Gespräch das
  Modell im Blick behält. Gib eine Größe ein und klicke auf **Apply**. Lass das
  Feld leer, um die Größe des Servers zu verwenden. Unter dem Feld stehen das
  Maximum des Modells und die Größe, mit der es geladen ist. Eine Größe über dem
  Maximum wird abgelehnt. Das Anwenden funktioniert so:
  - **Bionic / LM Studio**: Lädt das Modell nach Rückfrage mit dieser Größe. Ist
    das Modell mit einer anderen Größe geladen, wird es neu geladen, was alles
    andere betrifft, das es nutzt. Wird es als nicht geladen angezeigt, prüfe
    die App, bevor du zustimmst: Die Liste kann falsch sein, und erneutes Laden
    startet unter Umständen eine zweite Kopie, die mehr Speicher braucht.
    Während des Ladens wird der Fortschritt angezeigt, und schlägt es fehl (etwa
    wegen zu wenig Speicher), erscheint die Fehlermeldung von LM Studio.
  - **Ollama**: Legt eine Kopie des Modells mit dieser Größe an (benannt etwa
    `qwen3-ctx32768:30b`, sie nutzt die Dateien des Modells mit, es wird nichts
    heruntergeladen). Sobald du **Save** klickst, chatten neue Gespräche mit der
    Kopie. Ollama ignoriert eine mit dem Chat gesendete Größe, deshalb geht es
    nur über eine Kopie.

  Die Größe wird pro Modell mit deinen übrigen Einstellungen gespeichert
  (**Save**). Ein offenes Gespräch behält die Ollama-Kopie, mit der es begonnen
  hat. Eine neue Größe gilt für neue Gespräche. Bei LM Studio liegt die Größe
  auf dem Server, ein Neuladen betrifft also auch offene Gespräche.

Der Standardwert passt fast immer. Ändere ihn, wenn:

- du den Port in deiner lokalen KI-App geändert hast
- du die lokale KI-App auf einem anderen Computer in deinem lokalen Netzwerk
  (oder irgendwo im Internet) laufen lässt. So kann ein anderer Computer die
  rechenintensive Verarbeitung des Sprachmodells übernehmen, während sich dein
  Hauptcomputer auf Ableton Live konzentriert. Ersetze `localhost` durch die
  Netzwerkadresse des anderen Computers (z. B. `http://192.168.1.100:11434`).
  Mit Unsloth geht das nicht, denn Unsloth lehnt Aufrufe der Chat-Oberfläche ab,
  wenn es nicht auf demselben Computer wie Live läuft.

Behalte den Standardwert, wenn du von einem Handy oder einem anderen Computer
aus chattest und die lokale KI auf dem Computer mit Live läuft: Producer Pal
leitet den Chat weiter (siehe
[Fernzugriff](/installation/remote-access#chat-from-a-phone-or-another-computer)).
Es leitet nur weiter, was der Chat braucht: chatten, Modelle auflisten und eine
Kontextgröße festlegen (bei Ollama nur eine Kopie eines Modells, das du schon
heruntergeladen hast). Herunterladen und Löschen von Modellen werden nie
weitergeleitet. Solange Remote Control oder ein Web-Tunnel eingeschaltet ist,
kann jeder, der Producer Pal erreicht, auch Modelle in Bionic / LM Studio laden
und entladen (aber nie herunterladen oder löschen).

#### Stimme {#voice}

Es gibt keinen eigenen Tab für Sprache. Wähle in diesem Tab **Connection** ein
Sprachmodell (**GPT Realtime 2.1 (Voice)** oder **GPT Realtime 2.1 Mini
(Voice)** bei OpenAI, **Gemini 4 Live (Voice)** bei Google), dann erscheinen
darunter ein Auswahlmenü **Voice**, ein Auswahlmenü **Language** und ein
aufklappbarer Bereich **Voice Settings**. Was der Sprachmodus macht, steht unter
[Sprachmodus](#voice-mode).

<img src="/img/producer-pal-chat-settings-voice.png" alt="Spracheinstellungen" width="500"/>

- **Voice** - Die Stimme, mit der der Assistent spricht. Die Auswahl hängt vom
  Anbieter ab. OpenAI bietet Marin, Cedar, Alloy und weitere (Marin und Cedar
  werden für die beste Audioqualität empfohlen), Google bietet Puck, Charon,
  Kore und weitere. Die Stimme wird festgelegt, sobald eine Sitzung zu sprechen
  beginnt, eine Änderung gilt also ab der nächsten Sitzung (Stop, dann Talk).
- **Language** - Die Sprache, in der der Assistent sprechen soll (Standard:
  Englisch). Eine Änderung gilt ab der nächsten Sitzung.

##### Voice Settings {#voice-settings}

Der aufklappbare Bereich **Voice Settings** fasst Optionen für die Wiedergabe
und die Sprecherwechsel-Erkennung zusammen. Jeder Schieberegler hat einen Link
**Reset**, der den Standardwert wiederherstellt. Änderungen gelten ab der
nächsten Sitzung (Stop, dann Talk), außer **Volume**, das sofort wirkt.

Beide Anbieter bieten Lautstärke, Sprecherwechsel-Erkennung und Barge-in. Die
Steuerung der Sprecherwechsel-Erkennung unterscheidet sich, weil jeder Anbieter
eigene Regler für die Sprachaktivitätserkennung (VAD) hat. **Speed** gibt es nur
bei OpenAI (die Gemini Live API hat keine Einstellung für die
Wiedergabegeschwindigkeit).

- **Volume** - Lautstärke der Stimme des Assistenten (0-125 %, Standard 100 %).
  Über 100 % wird verstärkt, damit du den Assistenten über laute Wiedergabe
  heben kannst. Lässt sich während einer Sitzung live einstellen, sodass du den
  Assistenten gegen die Musik aus Ableton ausbalancieren kannst, ohne den Mixer
  von Live anzufassen.
- **Speed** _(nur OpenAI)_ - Wiedergabegeschwindigkeit der Stimme des
  Assistenten (0,5×-1,5×, Standard 1,0×).
- **Turn detection** - Wie das Modell entscheidet, dass du fertig gesprochen
  hast, per Sprachaktivitätserkennung („VAD“). Die Steuerung unterscheidet sich
  je nach Anbieter:
  - **OpenAI** wählt einen VAD-Modus:
    - **Server VAD (volume-based)** - Erkennt das Ende deines Beitrags an der
      Lautstärke. Bietet zusätzlich **Threshold** (Aktivierungslautstärke, 0-1,
      höhere Werte ignorieren leisere Eingaben) und **Pause** (wie lange nach
      dem Ende deines Sprechens gewartet wird).
    - **Semantic VAD (model-based)** - Das Modell entscheidet, wann du einen
      Gedanken zu Ende gebracht hast. Bietet zusätzlich **Eagerness** (Auto,
      Low, Medium oder High).
  - **Google (Gemini)** stellt Empfindlichkeit und Timing direkt bereit:
    - **Start-of-speech / End-of-speech sensitivity** - High (erkennt
      bereitwilliger) oder Low.
    - **Silence** - Wie lange (ms) nach dem Ende deines Sprechens gewartet wird,
      bevor dein Beitrag endet.
    - **Prefix padding** - Wie viel Audio (ms) vor dem erkannten Sprechbeginn
      behalten wird.
- **Enable barge-in** - Ist es an, unterbricht dein Sprechen den Assistenten,
  während er noch redet. **Standardmäßig aus bei OpenAI, an bei Gemini.** Nutze
  Kopfhörer, sonst kann die Stimme des Assistenten selbst Unterbrechungen
  auslösen. Ist es aus, bleibt dein Mikrofon stumm, bis der Assistent wirklich
  zu Ende gesprochen hat, nicht nur bis er mit dem Erzeugen fertig ist.
  Dazwischen liegen Sekunden, und genau in diesem Ausklang fallen Leute ihm ins
  Wort.

### Presets {#presets}

Ein Preset ist ein benanntes Paket einer kompletten Chat-Einrichtung, das du mit
einem Klick lädst: **Anbieter**, **Modell**, **Denkstufe**, **Small model
mode**, die **aktivierten Tools** und die **Notation**. Weil ein Preset sowohl
den Tab Connection als auch den Tab Tools umfasst, hat es hier einen eigenen
Platz.

<img src="/img/producer-pal-chat-settings-presets.png" alt="Presets" width="500"/>

Die Preset-Buttons speichern in dem Moment, in dem du sie klickst. Anders als
alles andere in diesem Dialog warten sie nicht auf **Save** in der Fußzeile.

- Auswahlmenü **Preset** - Wähle ein gespeichertes Preset, um sein ganzes Paket
  ins Formular zu laden. Es wird erst wirksam, wenn du die Einstellungen mit
  **Save** speicherst, sodass du es vorher prüfen oder anpassen kannst.
- **New…** - Speichert die aktuellen Einstellungen als neues, benanntes Preset.
  Gib den Namen ein und klicke auf **Create preset**. Mit einer optionalen
  **Description** kannst du notieren, wofür es gedacht ist (z. B. „günstiger
  Helfer für Massenbearbeitung“). Solange dieses Formular offen ist, schließt
  sich der Dialog nicht darunter weg: **Save** in der Fußzeile ist deaktiviert,
  und ein Klick daneben oder <kbd>Esc</kbd> lässt den Dialog wackeln, statt ihn
  zu schließen. Klicke auf **Cancel**, um den Entwurf zu verwerfen.
- **Update** / **Delete** - Überschreibt oder entfernt das gewählte Preset. Ein
  Hinweis erscheint, wenn das Formular vom gewählten Preset abweicht. Die
  **Description** eines gewählten Presets wird beim Tippen gespeichert, ohne
  **Update**, sodass eine korrigierte Formulierung nicht deine Einstellungen neu
  übernimmt.
- **Subagent preset** - Legt fest, womit ein gestarteter Subagent läuft, wenn
  das experimentelle Tool **Subagent** aktiviert ist (im Tab Tools). Bleibt es
  auf **Inherit current settings**, übernimmt jeder Subagent deine aktuelle
  Chat-Konfiguration. Wählst du stattdessen ein Preset, läuft jeder Subagent mit
  dessen **Modell**, **Denkstufe**, **Small model mode**, **Tools** und
  **Notation**. So kannst du einen starken Planer mit einheitlichen, günstigeren
  Helfern kombinieren oder einen Subagenten, der Stark spricht, an die Drums
  schicken, während dein eigener Chat bei bar|beat bleibt. (Ein Preset, das nie
  Tools oder eine Notation gespeichert hat, behält die des aktuellen Gesprächs.)
  Subagenten können nie eigene Subagenten starten, egal was die Tools eines
  Presets aktivieren.

Stelle Modell und Inferenz im Tab **Connection** und Tools und Notation im Tab
**Tools** ein und speichere sie dann hier zusammen. API-Schlüssel (pro Anbieter
gespeichert) und Darstellungsvorlieben sind nie Teil eines Presets. Ein Preset
_nennt_ nur den Anbieter und holt dessen Schlüssel aus deinen gespeicherten
Einstellungen.

::: warning Das Laden eines Presets kann die Notation des Geräts ändern

Anders als der Rest eines Presets ist die Notation auch auf dem Gerät
gespeichert. Lädst du ein Preset, das eine Notation enthält, und speicherst,
ändert das auch die Standard-Notation für MCP-Clients und den Setup-Bereich des
Geräts, genau wie wenn du sie direkt im Tab Tools einstellst (außer auf einem
Handy oder einem anderen Computer, wo sie nur für diesen Browser gilt). Bereits
offene Gespräche sind nicht betroffen, jedes behält die Notation, mit der es
begonnen hat. Ein Preset, das als **Subagent preset** dient, wendet seine
Notation nur auf den eigenen Helfer an, nie auf das Gerät.

:::

### Tools {#tools}

Der Tab Tools legt fest, welche Tools die KI der Chat-Oberfläche aufrufen kann.
Mit einem Cloud-Modell kannst du alles eingeschaltet lassen. Mit einem lokalen
Modell (Unsloth, Ollama oder Bionic) aktivierst du nur die Tools, die du
brauchst, denn die Kontext-Ersparnis zählt.

Schaltest du ein Tool aus, fällt auch der Teil der
[Producer Pal Skills](/guide/customizing-skills) weg, der es erklärt. Schalte
die Library-Suche aus, und die KI bekommt nicht mehr erklärt, wie sie eine
Library durchsucht, auf die sie keinen Zugriff hat. Die Ersparnis ist also
größer als das Schema des Tools selbst, und du musst die Skills nicht von Hand
an deine Tools anpassen.

Die Zahl in der Kopfzeile bezieht sich auf alle 24 Tools, sie zeigt also anfangs
**22/24**: Die beiden experimentellen (**Live API** und **Subagent**, beide
unter **Advanced**) sind aus, bis du sie einschaltest. Der Nenner bleibt gleich,
wenn sie sich ändern, sodass der Bruch immer zeigt, wie viel vom gesamten Satz
du nutzt.

Wie die Notation weiter unten ist jedes Gespräch an die Tools gebunden, mit
denen es lief. Eine Änderung hier wirkt also in einem **neuen Gespräch**.
Schaltest du ein Tool aus, wird es einem Chat, der es schon aufgerufen hat,
nicht entzogen, und ein altes Gespräch bringt beim erneuten Öffnen die Tools
zurück, mit denen es lief, nicht die heutige Auswahl. Ein Transkript voller
erfolgreicher Aufrufe eines Tools ist selbst eine Anweisung, es weiter
aufzurufen.

Weicht deine aktuelle Auswahl von der des offenen Gesprächs ab, wird die Zahl
der Tools in der Kopfzeile bernsteinfarben (fahre mit der Maus darüber, um die
festgelegte Zahl des Gesprächs und den jetzigen Standard zu sehen), und der
Einstellungsdialog sagt dir, welche gesprächsspezifischen Einstellungen gelten.
Gespräche, die vor 2.1.0 gespeichert wurden, haben keine festgelegten Tools und
verbinden sich mit der aktuellen Auswahl.

Auf [der Seite Features](/features) erfährst du mehr darüber, was jedes Tool
macht.

<img src="/img/producer-pal-chat-settings-tools.png" alt="Tool-Einstellungen" width="500"/>

Die Checkbox **Context** unter **Core** steuert das Tool Context, mit dem die KI
deinen [Kontext und dein Memory](/guide/context) _bearbeitet_ und einen
Memory-Eintrag lädt, den sie ganz lesen will. Schalte es aus, damit die KI sie
nicht ändert. Dein Projektkontext, dein globaler Kontext und der Memory-Index
werden beim Verbinden der KI so oder so mitgegeben. Wenn sie eine Ebene nicht
lesen soll, leere diese Ebene also. **Edit Context** unter der Checkbox öffnet
den Kontext-Editor.

Mit der experimentellen Checkbox **Subagent** unter **Advanced** kann die KI
Arbeit an untergeordnete Assistenten delegieren. Siehe [Subagenten](#subagents).

Die Checkbox **Live API** unter **Advanced** verhält sich anders als die übrigen
Schalter. Die anderen filtern nur, welche Tools die KI der Chat-Oberfläche
sieht, diese hier spiegelt aber den Schalter **Direct Live API** im Tab Setup
des Geräts. Aktivierst du sie hier, schaltet das also auch das Tool auf
Geräteebene ein (MCP-Clients und die [REST-API](/guide/rest-api) sehen es dann
ebenfalls). Sie ist standardmäßig aus, warum, steht unter
[Direct Live API](/features/tools#ppal-live-api). Sie ist trotzdem wie die
übrigen Tools an das Gespräch gebunden, das Umschalten auf dem Gerät fügt das
Tool also nicht mitten im Chat hinzu und entfernt es auch nicht. Auf einem Handy
oder einem anderen Computer ist sie schreibgeschützt: Ändere sie auf dem
Computer mit Live.

**Send sample audio to MCP clients** unter den Tool-Gruppen erlaubt anderen
KI-Apps, die Quelldatei eines Audio-Clips anzufordern. Die Einstellung ist
standardmäßig aus, wird auf dem Computer mit Live gespeichert und ist dieselbe
wie **Sample Audio** im Tab Setup des Geräts. Auf einem Handy oder einem anderen
Computer ist sie schreibgeschützt: Ändere sie auf dem Computer mit Live. Für die
KI der Chat-Oberfläche selbst bewirkt sie nichts, denn die kann kein Audio
hören. Bisher verstehen sie bekanntermaßen nur wenige Apps und Modelle: siehe
[Sample-Audio](/features/tools#sample-audio).

Das Auswahlmenü **Notation** unten in der Gruppe **Clip** legt fest, wie die KI
Clip-Noten liest und schreibt: **[bar|beat](/features/midi-notation#bar-beat)**
(Standard), **[MIDI JSON](/features/midi-notation#midi-json)** oder
**[Stark](/features/midi-notation#stark)** (eine wörtliche, verlustfrei hin und
zurück übertragbare Notation mit Akkordsymbolen, freundlich zu kleinen/lokalen
Modellen). Die Vor- und Nachteile stehen unter
[MIDI-Notation](/features/midi-notation). Wie der Schalter Live API spiegelt
dieses Menü den Setup-Bereich des Geräts, eine Änderung hier ändert also auch
den Standard für MCP-Clients und die [REST-API](/guide/rest-api). Auf einem
Handy oder einem anderen Computer startet es mit der Notation des Geräts, eine
Änderung gilt aber nur für diesen Browser.

Jedes Chat-Gespräch legt die Notation fest, mit der es begonnen hat, das
Umschalten wirkt also in einem **neuen Gespräch**. Ein offener Chat liest und
schreibt weiter in der Notation, die er die ganze Zeit benutzt hat, und ein
altes Gespräch läuft beim erneuten Öffnen in der Notation weiter, in der seine
Noten geschrieben wurden. Die KI lernt nie eine Notation und bekommt dann Noten
in einer anderen.

### Installation {#installation}

Der Tab Installation legt die Dateien von Producer Pal in deiner Live User
Library ab. Beide Karten nutzen den einen User-Library-Pfad oben im Tab.

- **Max for Live device:** kopiert das Producer-Pal-Gerät, das du geladen hast,
  in deine User Library, damit jedes Live-Set es findet. Das Gerät zeigt einen
  Button **Finish installation…**, bis es dort liegt (und das Remote Script und
  die Begleitgeräte aktuell sind). Der Button öffnet diesen Tab. Ein Gerät aus
  der Entwicklung (nicht eingefroren) kann nicht kopiert werden, kann aber die
  Begleitgeräte installieren. Ein Live-Set merkt sich die Datei, aus der ein
  Gerät geladen wurde, ein aus Downloads geladenes Gerät bleibt also an diese
  Datei gebunden. Sobald das Remote Script läuft und deine User Library eine
  Kopie derselben oder einer neueren Version hat, ersetzt **Swap** das Gerät in
  deinem Set durch diese Kopie. Die KI-Verbindung bricht kurz ab, während das
  neue Gerät startet. Speichere dein Live-Set danach, damit es weiter die Kopie
  aus der User Library nutzt. Die Karte zeigt auch, ob die Begleitgeräte (die
  beiden [Plug-in-Wrapper-Geräte](/guide/plugins), der MPE-Adapter und der
  [PPal Listener](/features/tools#ppal-read-track)) in deiner User Library
  liegen, und installiert sie zusammen mit dem Gerät.
- **Control Surface remote script:** installiert das
  [Remote Script](/guide/remote-script) von Producer Pal, das Clip-Automation,
  Rückgängig und Wiederholen sowie das Laden von Plug-ins, Max-for-Live-Geräten
  und Presets hinzufügt. Die Karte zeigt, ob das Script installiert ist und ob
  Live es ausführt, und bietet ein Update an, wenn dein Producer-Pal-Build ein
  neueres enthält. Auch die Kopfzeile weist darauf hin, sodass du es ohne Öffnen
  der Einstellungen bemerkst.

Installieren und **Swap** funktionieren nur, wenn die Chat-Oberfläche unter
`localhost` oder der IP-Adresse dieses Computers geöffnet ist (zum Beispiel von
einem anderen Computer in deinem Netzwerk aus, mit eingeschaltetem **Remote
Control**). Über den Domainnamen eines Web-Tunnels zeigt der Tab den Status,
verweigert aber die Installation, damit keine andere Website Dateien auf deinem
Computer installieren kann.

<img src="/img/producer-pal-chat-settings-remote-script-running.png" alt="Tab Installation" width="500"/>

Wie du es installierst und aktivierst, steht in der
[Anleitung zum Remote Script](/guide/remote-script).

Zwei Checkboxen unter **Options** unten im Tab steuern die Hinweise auf dem
Gerät:

- **Warn when installation is incomplete** - Standardmäßig an. Das Gerät zeigt
  **Finish installation…**, solange seine Kopie in der User Library, das Remote
  Script oder ein Begleitgerät fehlt oder veraltet ist. Es weicht dem Hinweis
  **Update available**, der an derselben Stelle sitzt. Schaltest du das aus,
  zeigt das Gerät ihn nie.
- **Automatically check for new versions** - Standardmäßig an. Producer Pal
  fragt GitHub einmal pro Laden des Geräts, ob es eine neuere Version gibt, und
  zeigt dann einen Link `(update)` neben der Versionsnummer. Schaltest du das
  aus, kontaktiert es GitHub nie.

Beide Checkboxen wirken sofort (ohne Save) und gelten für den ganzen Computer:
Sie werden in `~/.producer-pal/settings.json` gespeichert und steuern auch die
Hinweise des Geräts selbst. Das `×` neben dem Link `(update)` blendet den
Hinweis für diese Version an beiden Stellen aus. Eine spätere Version bringt ihn
zurück. In derselben Datei stehen die [Tool-Timeouts](/guide/timeouts), die du
von Hand bearbeitest.

Unter **Remote Control** ist **Allow other computers to connect** dieselbe
Einstellung wie der Schalter **Remote Control** auf dem Gerät (siehe die
[Anleitung zum Gerät](/guide/device#setup-tab)). Sie wirkt sofort, zeigt, was
der Server meldet, und übernimmt eine auf dem Gerät gemachte Änderung, wenn du
zum Fenster zurückkehrst. Sie ist standardmäßig aus. Ist sie an, kann jeder in
deinem Netzwerk Live steuern, und es gibt kein Passwort. Um sie einzuschalten,
öffne die Chat-Oberfläche unter `localhost` auf dem Computer mit Live: Von
anderen Handys und Computern in deinem Netzwerk, über Web-Tunnel und von anderen
Websites aus lässt sie sich nicht einschalten. Schaltest du sie von einem
anderen Handy oder Computer aus aus, trennt dich das.

### Preferences {#preferences}

Der Tab Preferences steuert Darstellungsvorlieben und die Verwaltung von
Gesprächen:

<img src="/img/producer-pal-chat-settings-preferences.png" alt="Preferences-Einstellungen" width="500"/>

- **Theme** - Light, Dark oder System (folgt der Einstellung deines
  Betriebssystems)
- **Show message timestamps** - Zeigt Datum und Uhrzeit neben jeder Nachricht
- **Show help links** - Blendet die Hilfe-Buttons (?) zur Dokumentation in der
  Kopfzeile und in den Einstellungen ein oder aus
- **Show message token usage** - Zeigt nach jeder KI-Antwort die Zahl der Tokens
  (siehe [Token-Verbrauch](#token-usage) unten)
- **Tool steps per turn** - Wie viel Tool-Arbeit ein Gesprächsschritt leisten
  darf, bevor er anhält und die Kontrolle zurückgibt (5-100, Standard 25).
  Erhöhe den Wert, wenn lange Arrangement-Aufgaben immer wieder mittendrin
  anhalten. Senke ihn, um ein Modell, das in Schleifen läuft, an die kürzere
  Leine zu nehmen. Subagenten bekommen dasselbe Budget für ihre eigene Arbeit.
  Eine Änderung gilt für neue Gespräche. Das offene behält das Budget, mit dem
  es begonnen hat.
- **Cleanup Conversations** - Löscht Gespräche in großen Mengen:
  - **Delete unstarred** - Entfernt alle Gespräche ohne Lesezeichen
  - **Delete all** - Entfernt alle Gespräche

Beide Löschaktionen fragen nach einer Bestätigung und lassen sich nicht
rückgängig machen.

## Token-Verbrauch {#token-usage}

[Tokens](https://en.wikipedia.org/wiki/Large_language_model#Tokenization) sind
die Einheiten, mit denen KI-Modelle Text verarbeiten, im Schnitt etwa ¾ eines
Wortes. Sie bestimmen API-Kosten und Kontextgrenzen.

Ist „Show message token usage“ unter [Preferences](#preferences) aktiviert,
zeigt jede KI-Antwort eine Token-Übersicht:

```
tokens: INPUT (NEW new) (CACHED cached) → OUTPUT (REASONING reasoning) · SPEED tok/s · TIME to first token
```

- **Input** - Gesamtzahl der Eingabe-Tokens für diesen Schritt. Eingabe-Tokens
  summieren sich über die Nachrichten, weil jede Anfrage den ganzen
  Gesprächsverlauf enthält
- **New** - Wie viele Eingabe-Tokens im Vergleich zum vorigen Schritt neuer
  Inhalt sind (fehlt bei der ersten Nachricht)
- **Cached** - Wie viele Eingabe-Tokens aus dem Cache des Anbieters gelesen
  wurden (nur angezeigt, wenn ungleich null)
- **Output** - Von der KI erzeugte Tokens
- **Reasoning** - Tokens für Denken/Reasoning, ein Teil der Ausgabe-Tokens (nur
  angezeigt, wenn ungleich null)
- **Speed** und **time to first token** - Ausgabe-Tokens pro Sekunde und wie
  lange es gedauert hat, bis die erste Ausgabe ankam. Beides fehlt, wenn es sich
  nicht messen lässt
- **Context** (nur Unsloth, Ollama und Bionic) - Wie voll das Kontextfenster des
  Modells nach diesem Schritt ist (Eingabe plus Ausgabe). Die Anzeige wird bei
  70 % bernsteinfarben und bei 90 % rot. Ein lokaler Server kann ältere
  Nachrichten stillschweigend verwerfen, wenn das Fenster voll wird, wodurch das
  Modell den Faden verlieren kann. Scheint das passiert zu sein oder ist das
  Fenster fast voll, schlägt eine Warnung vor, das Gespräch zu verdichten (🗜).
  Wenn du in Bionic / LM Studio lieber eine Fehlermeldung statt verworfener
  Nachrichten bekommen willst, stelle **Context Overflow** auf **Stop at Limit**
  (siehe [Tipps zu lokalen Modellen](/installation/local-ai#tips))

Auf breiteren Bildschirmen zeigt die Seitenleiste mit dem Gesprächsverlauf auch
die Token-Summen pro Gespräch im Format
`tokens: INPUT (CACHED cached) → OUTPUT`, also den gesamten Verbrauch über das
ganze Gespräch. Der Cache-Anteil fehlt, wenn er null ist.
