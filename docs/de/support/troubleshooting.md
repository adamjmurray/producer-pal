---
description:
  Behebe Probleme mit Producer Pal, wenn die KI die Tools nicht nutzt, die
  Verbindung scheitert oder jeder Tool-Aufruf abläuft. Auch zu npx und Remote
  Script.
sourceHash: "c28fdb2f807ee984"
---

# Fehlerbehebung {#troubleshooting}

## Die KI nutzt Producer Pal nicht {#ai-won-t-use-producer-pal}

### Prüfe dein Setup {#verify-your-setup}

- Das Max-for-Live-Gerät von Producer Pal läuft in Ableton Live und zeigt
  „Producer Pal Running“ an
- Die Producer-Pal-Tools sind in deiner KI-App aktiviert (in den meisten Apps
  kannst du die verfügbaren MCP-Tools bzw. Erweiterungen sehen)
- Falls eins davon gefehlt hat, starte eine neue Unterhaltung. Hilft das nicht,
  starte deine KI-App komplett neu.

### Wenn die KI behauptet, sie könne nicht mit Ableton Live arbeiten {#if-ai-claims-it-can-t-interact-with-ableton-live}

1. Frag „Welche Tools hast du?“
2. Prüfe, ob sie Producer-Pal-Tools wie `ppal-connect` auflistet
3. Sag „Rufe dein ppal-connect-Tool auf“

Sobald ppal-connect aufgerufen wurde, sollte Producer Pal funktionieren. Wenn
„verbinde dich mit Ableton“ das nicht auslöst, versuch:

- „verbinde dich mit Ableton über deine Tools“
- „verbinde dich mit Ableton über dein ppal-connect-Tool“

Wenn die Tools sichtbar sind, die KI sie aber nicht aufruft, prüfe, ob du ein
Modell nutzt, das Tool-Aufrufe unterstützt. Viele lokale Modelle (darunter
einige in Bionic) unterstützen keine Tools.

## Verbindungsprobleme {#connection-issues}

- Stelle sicher, dass das Producer-Pal-Gerät in Ableton Live geladen ist und
  läuft
- Prüfe, dass Port 3350 nicht von einer Firewall blockiert wird
- Der Webschutz eines Virenscanners (zum Beispiel Norton Safe Web) kann die
  Verbindung stören, sogar auf demselben Computer. Füge im Virenscanner eine
  Ausnahme für `127.0.0.1` hinzu. Wenn sich deine KI-App über eine
  `localhost`-URL verbindet, ändere sie in `http://127.0.0.1:3350`, damit die
  Ausnahme greift. Claude Desktop und `npx producer-pal` nutzen seit v2.6.1
  standardmäßig `127.0.0.1`.
- Du verbindest dich von einem anderen Computer oder Handy, einer VM, WSL2 oder
  Docker aus? Schalte **Remote Control** im [Setup-Tab](/guide/device#setup-tab)
  des Geräts ein. Standardmäßig ist es aus.
- Prüfe bei Fernverbindungen, ob dein
  [Tunnel](/installation/remote-access#web-tunnels) aktiv ist

## Jeder Tool-Aufruf läuft ab {#every-tool-call-times-out}

Die KI-App verbindet sich und listet die Tools auf, aber jeder Aufruf scheitert
mit „Tool call timed out“ (oder, seit v2.7.0, „Producer Pal's device isn't
answering its server“), sogar in einem leeren Live-Set.

Producer Pal braucht eingeschaltetes Audio in Live. Stelle in Live unter
Einstellungen → Audio den **Driver Type** auf etwas anderes als „No Audio“
(unter macOS „CoreAudio“). Es funktioniert dann sofort wieder, ohne dass du das
Gerät neu laden musst.

Seit v2.7.0 kannst du das in einem Terminal prüfen:

```bash
curl -s http://127.0.0.1:3350/status
```

`"deviceAnswered": false` bedeutet, dass der Server läuft, das Gerät aber nicht
erreicht.

Wenn nur große Operationen zu lange dauern, sieh dir
[Tool-Timeouts](/guide/timeouts) an.

## MCP-Server nicht gefunden {#mcp-server-not-found}

- Wenn du npx nutzt: Stelle sicher, dass Node.js 20+ installiert und in deinem
  Terminal erreichbar ist
- Führe `npx -y producer-pal@latest` manuell aus, um zu testen, ob es
  funktioniert (es gibt nichts aus, sollte aber weder einen Fehler melden noch
  beendet werden, bis du Strg+C drückst)

## `npx` führt eine alte Version aus {#npx-is-running-an-old-version}

Wenn du dich mit `npx producer-pal` verbindest (so wie Codex, Claude Code und
die meisten anderen CLI- bzw. MCP-Setups), kann dein Coding-Agent mit einer
**irreführenden Fehlermeldung** scheitern, oft etwas wie „cannot connect to MCP
server“, obwohl Ableton Live und das Producer-Pal-Gerät einwandfrei laufen. Wenn
das Gerät aktualisiert wurde, die Bridge aber noch eine ältere Version ist,
können die beiden inkompatibel sein, und der Agent meldet einen allgemeinen
Verbindungsfehler, der nicht auf das eigentliche Problem hinweist.

Die Ursache ist meist **eine alte Kopie von `producer-pal`, die schon auf deinem
Rechner liegt**. Bevor `npx` etwas herunterlädt, sucht es nach einem bereits
installierten `producer-pal`-Befehl und führt stattdessen diesen aus, ohne die
Version zu prüfen. Es findet einen, wenn:

- du irgendwann `npm install -g producer-pal` ausgeführt hast, oder
- du deinen Agenten aus einem Projektordner startest, der ein eigenes
  `producer-pal` in `node_modules` hat.

**Lösung: Lege `@latest` in deiner MCP-Konfiguration fest.**

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest"]
}
```

Mit einem Versions-Tag überspringt `npx` die bereits installierte Kopie und
fragt jedes Mal bei npm nach. Starte danach deine KI-App neu.

Wenn du tatsächlich eine veraltete globale Installation hast, kannst du sie auch
entfernen, damit nichts mehr `npx` verdeckt:

```bash
npm uninstall -g producer-pal
```

::: tip Behebe das nicht mit `npm install -g producer-pal@latest`

Das funktioniert heute und geht beim nächsten Release kaputt. Dann verdeckt
wieder eine alte globale Kopie `npx`, und genau das war ja das Problem. Lege
stattdessen `@latest` in der Konfiguration fest.

:::

## Der KI entgehen Teile der Skills {#the-ai-misses-parts-of-the-skills}

Beim Verbinden lädt Producer Pal seine Skills, etwa 70.000 Zeichen. Manche Apps
kürzen ein so langes Tool-Ergebnis oder speichern es in einer Datei und zeigen
der KI nur einen Teil davon. Die KI sagt dann, das Ergebnis von connect sei
abgeschnitten worden, oder ignoriert Anleitungen, die sie kennen sollte, etwa
den Mixing-Workflow.

- **Unsloth:** Erhöhe **Settings** &rarr; **Chat** &rarr; **Tool output length**
  auf 128.000.
- **Codex und die ChatGPT-App:** Producer Pal gibt ihnen die Skills in mehreren
  kleineren Ergebnissen. Sieh [unten](#codex-misses-parts-of-the-skills) nach,
  falls es trotzdem passiert.
- **Mistral Vibe CLI:** Es hat dafür keine Einstellung, deshalb gibt Producer
  Pal ihm die Skills in mehreren kleineren Ergebnissen. Das Verbinden braucht
  ein paar Aufrufe.
- **Google Antigravity:** Es hat dafür keine Einstellung. Producer Pal bittet
  die KI, das ganze Ergebnis zu lesen. Tut sie das nicht, sag ihr: „Lies das
  ganze Ergebnis von connect.“

## Codex entgehen Teile der Skills {#codex-misses-parts-of-the-skills}

In Codex (der CLI, dem Codex-Modus der ChatGPT-App oder der IDE-Erweiterung)
sagt die KI, das Ergebnis von connect sei abgeschnitten worden, oder ignoriert
Anleitungen, die sie kennen sollte, etwa den Mixing-Workflow.

Codex kürzt lange Tool-Ergebnisse auf etwa 10.000 Tokens. Producer Pal 2.7.0 und
neuer gibt Codex die Skills stattdessen in mehreren kleineren Ergebnissen,
sodass das Verbinden ein paar Aufrufe braucht und keine Codex-Einstellungen
nötig sind. Wenn du das trotzdem siehst:

- Aktualisiere das Producer-Pal-Gerät in Live auf 2.7.0 oder neuer.
- Wenn deine Codex-Konfiguration Producer Pal mit `npx` startet, stelle sicher,
  dass dort `producer-pal@latest` steht. Starte dann Codex neu und beginne einen
  neuen Chat.

## Tools erscheinen nicht {#tools-not-appearing}

- Schalte das Producer-Pal-Gerät in Live aus und wieder ein
- Starte deine KI-Oberfläche neu
- Sieh in der Max-Konsole nach Fehlermeldungen (klicke oben rechts im Gerät auf
  das Drei-Punkte-Menü und wähle „Open Max Window“)

## Manche Funktionen brauchen Live 12.4+ {#some-features-require-live-12-4}

Producer Pal läuft mit Live 12.3, aber manche Funktionen brauchen **Live 12.4
oder neuer**. Sie nutzen Fähigkeiten der Max-Version, die ab Live 12.4
mitgeliefert wird.

<!--@include: ../_partials/live-version.md-->

Anzeichen bei älteren Live-Versionen:

- Die KI meldet, sie könne deine Live-Bibliothek nicht lesen oder eine der oben
  genannten Sachen nicht tun, und sagt, du brauchst Live 12.4 oder neuer.
- Bei älteren Producer-Pal-Versionen startet das Gerät eventuell nicht, mit
  einer Fehlermeldung in der Max-Konsole, die `node:sqlite` erwähnt.

Was du tun kannst:

- **Aktualisiere Ableton Live auf 12.4 oder neuer** (empfohlen).
- **Wenn du ein eigenständiges Max nutzt** (zum Beispiel für die
  Max-Entwicklung) statt des mit Live gelieferten Max, stelle sicher, dass es
  auf dem neuesten Stand ist. Du kannst auch die Option „Use Max Application“ in
  Lives Einstellungen ausschalten, damit Live sein eigenes mitgeliefertes Max
  nutzt.

Das Verbinden mit Ableton und die anderen Tools funktionieren weiterhin mit
12.3.

## Funktionen des Remote Scripts funktionieren nicht {#remote-script-features-not-working}

Wenn die KI sagt, dass Automation, Rückgängig oder das Laden von Plug-ins das
Remote Script braucht, oder sagt, du sollst es aktualisieren, öffne **Settings →
Installation** in der Chat-Oberfläche (oder klicke im Gerät auf **Finish
installation…**) und prüfe das Remote Script:

- **Nicht installiert:** Klicke auf **Install**, starte Live neu und wähle
  Producer Pal als Bedienoberfläche.
- **Installiert, läuft aber nicht:** Starte Live neu und prüfe, ob der Slot der
  Bedienoberfläche auf Producer Pal steht.
- **Update angeboten:** Ein veraltetes Script wird ignoriert, bis du es
  aktualisierst. Klicke auf **Update** und starte dann Live neu.

Details findest du unter
[Remote Script](/guide/remote-script#check-it-s-working).

## Nach einem Upgrade {#after-upgrading}

Wenn Producer Pal nach der Installation einer neuen Version nicht mehr
funktioniert:

- **Nutzer von Claude Desktop:** Stelle sicher, dass du die alte Erweiterung
  deinstalliert hast, bevor du die neue installierst
- **Alle Nutzer:** Prüfe, ob du das `.amxd`-Gerät ersetzt hast (und die
  `.mcpb`-Erweiterung, falls deine Installation sie nutzt)
- **Nutzer des Remote Scripts:** Aktualisiere es unter **Settings →
  Installation** und starte dann Live neu (siehe
  [Remote Script](/guide/remote-script#updating))
- Lösche das Producer-Pal-Gerät in Ableton Live und füge es neu hinzu
- Starte deine KI-App komplett neu
- Beginne eine neue Unterhaltung

## Brauchst du noch Hilfe? {#still-need-help}

Wenn diese Schritte dein Problem nicht gelöst haben, sieh in der
[Liste offener Issues](https://github.com/adamjmurray/producer-pal/issues) nach
oder
[erstelle ein neues Issue](https://github.com/adamjmurray/producer-pal/issues/new/choose).
Du kannst auch in den
[GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions)
fragen.
