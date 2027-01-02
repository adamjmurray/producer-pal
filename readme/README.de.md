<h1 align="center"><a href="https://producer-pal.org/de/"><sub><img src="../assets/image/producer-pal-logo-animated.svg" height="40"/></sub> Producer Pal™</a></h1>

<!-- languages -->
<p align="center"><a href="../README.md">English</a> · <b>Deutsch</b> · <a href="./README.es.md">Español</a> · <a href="./README.fr.md">Français</a> · <a href="./README.it.md">Italiano</a> · <a href="./README.ja.md">日本語</a></p>
<!-- /languages -->

**Ableton Live mit Worten steuern**

Producer Pal ist ein **Ableton MCP-Server**, der **KI in Ableton Live** bringt.
Er funktioniert mit Claude, Gemini, ChatGPT, Ollama und mehr. Außerdem ist er
eine offene **REST-API für Ableton Live**: Die KI ist optional, also können
Skripte, Coding-Agents und deine eigenen Tools ein Live-Set mit einfachem HTTP
lesen und bearbeiten.

<p align="center"><b>📖 <a href="https://producer-pal.org/de/">producer-pal.org</a></b></p>

<a href="https://producer-pal.org/de/"><img src="../assets/image/screenshot.png" alt="Screenshot von Producer Pal" width="1000"></a>

## Installation in einem Schritt

Füge Producer Pal zu deiner KI-App hinzu, öffne Ableton Live und sag **„verbinde
dich mit Ableton“**. Den Rest richtet die KI ein.

### Claude Desktop

Lade
[Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)
herunter

### ChatGPT-Desktop-App

Lade
[producer-pal-codex.zip](https://producer-pal.org/downloads/producer-pal-codex.zip)
herunter und
[lade es im Codex-Modus hoch](https://producer-pal.org/de/installation/chatgpt-app)

### Claude Code

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

### Codex CLI

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

### Jede andere MCP-App

Nutze das als Befehl für den MCP-Server:

```bash
npx -y producer-pal@latest
```

### Keine KI-App?

Lade
[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
herunter und zieh es auf eine MIDI-Spur. Es hat einen eingebauten Chat, der mit
API-Schlüsseln und lokalen Modellen funktioniert.

### Ganz ohne KI?

Lade
[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
herunter und zieh es auf eine MIDI-Spur. Dann kann alles, was eine HTTP-Anfrage
senden kann, dein Live-Set über die
[REST-API](https://producer-pal.org/guide/rest-api) lesen und bearbeiten:

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

### Voraussetzungen

Benötigt [Ableton Live 12.3+](https://www.ableton.com/live/) mit
[Max for Live](https://www.ableton.com/live/max-for-live/). Live 12.4 oder neuer
wird empfohlen: Einige Funktionen laufen unter 12.3 nicht. Für die Befehle
brauchst du [Node.js 20+](https://nodejs.org/en/download), für ChatGPT und Codex
22+.

Producer Pal ist kostenlos. Die KI nicht, außer du nutzt ein lokales Modell:
Dein KI-Anbieter berechnet die Nutzung, auch für Fehler und Ergebnisse, die du
nicht behältst. Die Ergebnisse hängen von Modell und Aufgabe ab und sind nicht
garantiert. Siehe
[KI-Kosten und Ergebnisse](https://producer-pal.org/de/support#ai-costs-and-results).

**→ [Installationsanleitung](https://producer-pal.org/de/installation)** für
Antigravity, Mistral Vibe und alle anderen Optionen

## Demos

- [Ableton Live Project Management with Producer Pal](https://www.youtube.com/watch?v=_pB3qESiIhw)
- [Producer Pal Walk-through with Claude Desktop](https://www.youtube.com/watch?v=IB19LqTZQDU&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX&t=202s)

## Vision

Producer Pal soll Menschen helfen, selbst Musik zu machen, statt sich von KI
Musik machen zu lassen. Es funktioniert mit jedem KI-Anbieter, in der Cloud oder
lokal, oder ganz ohne KI, und es ist Open Source.

**→ [Die ganze Vision lesen](https://producer-pal.org/de/vision)**

## Ressourcen

- [Dokumentation](https://producer-pal.org/de/)
- [REST-API](https://producer-pal.org/guide/rest-api) &
  [Producer Pal erweitern](https://producer-pal.org/extending)
- [Video-Tutorials](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
- [Neueste Releases](https://github.com/adamjmurray/producer-pal/releases)
- [Discord-Community](https://discord.gg/rmU3DSzgwH)
- [Feedback & Support](https://forms.gle/YTrnUJQTBrrdwNiu5)
- [Diskussionen](https://github.com/adamjmurray/producer-pal/discussions)
- [Issues](https://github.com/adamjmurray/producer-pal/issues)

## Mitmachen

Gib dem Repo einen Stern ⭐️, damit andere Producer Pal entdecken!

Du willst mitmachen? Siehe [CONTRIBUTING.md](../CONTRIBUTING.md). Wie du aus dem
Quellcode baust und weitere technische Details findest du in
[DEVELOPERS.md](../DEVELOPERS.md).

Die deutschen, spanischen, französischen, italienischen und japanischen Seiten
sind maschinell übersetzt. Wenn sich eine falsch liest, siehe
[Eine Übersetzung verbessern](https://producer-pal.org/de/support/translations).

### Mitwirkende

Erstellt von Adam Murray ([@adamjmurray](https://github.com/adamjmurray)).

Danke an alle, die zu Producer Pal beigetragen haben:

- Jeferson Araujo ([@jepharaujo](https://github.com/jepharaujo))
- Diego ([@DailyDisco](https://github.com/DailyDisco))
- [@egemenkaraokhiroba](https://github.com/egemenkaraokhiroba)
- Ilan Gitter ([@gitteri](https://github.com/gitteri))
- Eike Haß ([@eike-hass](https://github.com/eike-hass))
- Taylor Haun ([@taylorhaun](https://github.com/taylorhaun))
- Guido Macchi (externer Mitwirkender)
- Roman ([@romanr](https://github.com/romanr))
- Bart Saunders ([@Trabz2020](https://github.com/Trabz2020))
- Serhii ([@joyshmitz](https://github.com/joyshmitz))
- [@sytham](https://github.com/sytham)
- Thomas Winckell ([@thomaswinckell](https://github.com/thomaswinckell))
- Dominik Zeman
  ([@dominikzeman56-cloud](https://github.com/dominikzeman56-cloud))

## Open Source

Producer Pal ist Open-Source-Software unter der [MIT-Lizenz](../LICENSE). Das
bedeutet:

- Kostenlos nutzbar (keine Abos, Paywalls oder „Premium“-Funktionen)
- Der Quellcode ist öffentlich, und die Entwicklung findet auf GitHub statt
- Du kannst es forken, verändern und weiterverbreiten, auch in kommerziellen
  Projekten, solange du den Lizenzhinweis beibehältst
- Der Name Producer Pal ist eine Marke, daher braucht ein Fork einen eigenen
  Namen (siehe [TRADEMARK.md](../TRADEMARK.md))

<!-- sourceHash: aa42db77064e72ab -->
