<h1 align="center"><a href="https://producer-pal.org/it/"><sub><img src="../assets/image/producer-pal-logo-animated.svg" height="40"/></sub> Producer Pal™</a></h1>

<!-- languages -->
<p align="center"><a href="../README.md">English</a> · <a href="./README.de.md">Deutsch</a> · <a href="./README.es.md">Español</a> · <a href="./README.fr.md">Français</a> · <b>Italiano</b> · <a href="./README.ja.md">日本語</a></p>
<!-- /languages -->

**Controlla Ableton Live con le parole**

Producer Pal è un **server MCP per Ableton** che porta **l'AI in Ableton Live**:
funziona con Claude, Gemini, ChatGPT, Ollama e altri. È anche un'**API REST**
aperta **per Ableton Live**: l'AI è facoltativa, quindi script, agenti di
programmazione e i tuoi tool possono leggere e modificare un Live Set con
semplici richieste HTTP.

<p align="center"><b>📖 <a href="https://producer-pal.org/it/">producer-pal.org</a></b></p>

<a href="https://producer-pal.org/it/"><img src="../assets/image/screenshot.png" alt="Screenshot di Producer Pal" width="1000"></a>

## Installazione in un solo passaggio

Aggiungi Producer Pal alla tua app di AI, apri Ableton Live e scrivi
**"connettiti ad Ableton"**. Al resto pensa l'AI.

### Claude Desktop

Scarica
[Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)

### App desktop di ChatGPT

Scarica
[producer-pal-codex.zip](https://producer-pal.org/downloads/producer-pal-codex.zip)
e
[caricalo in modalità Codex](https://producer-pal.org/it/installation/chatgpt-app)

### Claude Code

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

### Codex CLI

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

### Qualsiasi altra app MCP

Usa questo come comando del server MCP:

```bash
npx -y producer-pal@latest
```

### Nessuna app di AI?

Scarica
[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
e trascinalo su una traccia MIDI. Ha una chat integrata che funziona con chiavi
API e modelli locali.

### Nessuna AI?

Scarica
[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
e trascinalo su una traccia MIDI. A quel punto qualsiasi cosa in grado di fare
una richiesta HTTP può leggere e modificare il tuo Live Set con
l'[API REST](https://producer-pal.org/guide/rest-api):

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

### Requisiti

Richiede [Ableton Live 12.3+](https://www.ableton.com/live/) con
[Max for Live](https://www.ableton.com/live/max-for-live/). È consigliato Live
12.4 o successivo: alcune funzioni non funzionano con la 12.3. I comandi
richiedono [Node.js 20+](https://nodejs.org/en/download), ChatGPT e Codex
richiedono la 22+.

Producer Pal è gratuito. L'AI no, a meno che tu non usi un modello locale: il
tuo provider di AI fa pagare l'utilizzo, compresi gli errori e i risultati che
non tieni. I risultati variano in base al modello e al compito e non sono
garantiti. Vedi
[Costi e risultati dell'AI](https://producer-pal.org/it/support#ai-costs-and-results).

**→ [Guida all'installazione](https://producer-pal.org/it/installation)** per
Antigravity, Mistral Vibe e tutte le altre opzioni

## Demo

- [Ableton Live Project Management with Producer Pal](https://www.youtube.com/watch?v=_pB3qESiIhw)
- [Producer Pal Walk-through with Claude Desktop](https://www.youtube.com/watch?v=IB19LqTZQDU&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX&t=202s)

## Visione

Producer Pal esiste per aiutare le persone a fare musica, non per usare l'AI per
fare musica al posto loro. Funziona con qualsiasi provider di AI, nel cloud o
locale, o anche senza AI, ed è open source.

**→ [Leggi la Visione completa](https://producer-pal.org/it/vision)**

## Risorse

- [Documentazione](https://producer-pal.org/it/)
- [API REST](https://producer-pal.org/guide/rest-api) &
  [Estendere Producer Pal](https://producer-pal.org/extending)
- [Video tutorial](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
- [Ultime release](https://github.com/adamjmurray/producer-pal/releases)
- [Community Discord](https://discord.gg/rmU3DSzgwH)
- [Feedback e supporto](https://forms.gle/YTrnUJQTBrrdwNiu5)
- [Discussioni](https://github.com/adamjmurray/producer-pal/discussions)
- [Segnalazioni](https://github.com/adamjmurray/producer-pal/issues)

## Contribuire

Metti una stella ⭐️ al repo per aiutare altri a scoprire Producer Pal!

Vuoi contribuire? Vedi [CONTRIBUTING.md](../CONTRIBUTING.md). La compilazione
dai sorgenti e altri dettagli tecnici sono in [DEVELOPERS.md](../DEVELOPERS.md).

Le pagine in tedesco, spagnolo, francese, italiano e giapponese sono tradotte
automaticamente. Se una ti sembra sbagliata, vedi
[Migliora una traduzione](https://producer-pal.org/it/support/translations).

### Collaboratori

Creato da Adam Murray ([@adamjmurray](https://github.com/adamjmurray)).

Grazie a tutti quelli che hanno contribuito a Producer Pal:

- Jeferson Araujo ([@jepharaujo](https://github.com/jepharaujo))
- Diego ([@DailyDisco](https://github.com/DailyDisco))
- [@egemenkaraokhiroba](https://github.com/egemenkaraokhiroba)
- Ilan Gitter ([@gitteri](https://github.com/gitteri))
- Eike Haß ([@eike-hass](https://github.com/eike-hass))
- Taylor Haun ([@taylorhaun](https://github.com/taylorhaun))
- Guido Macchi (collaboratore esterno)
- Roman ([@romanr](https://github.com/romanr))
- Bart Saunders ([@Trabz2020](https://github.com/Trabz2020))
- Serhii ([@joyshmitz](https://github.com/joyshmitz))
- [@sytham](https://github.com/sytham)
- Thomas Winckell ([@thomaswinckell](https://github.com/thomaswinckell))
- Dominik Zeman
  ([@dominikzeman56-cloud](https://github.com/dominikzeman56-cloud))

## Open source

Producer Pal è software open source con licenza [MIT License](../LICENSE).
Questo significa:

- Gratuito (niente abbonamenti, paywall o funzioni "premium")
- Il codice sorgente è pubblico e lo sviluppo avviene su GitHub
- Puoi farne un fork, modificarlo e ridistribuirlo, anche in progetti
  commerciali, purché tu mantenga l'avviso di licenza
- Il nome Producer Pal è un marchio, quindi un fork deve avere un nome proprio
  (vedi [TRADEMARK.md](../TRADEMARK.md))

<!-- sourceHash: 31a77c7907d2ad10 -->
