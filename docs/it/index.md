---
layout: home
title: "Producer Pal: Ableton MCP per la produzione musicale con l'AI"
titleTemplate: false
description:
  Il server MCP e l'API REST aperti per Ableton. Collega qualsiasi AI ad Ableton
  Live (Claude, Gemini, ChatGPT, Ollama), oppure controlla Live con i tuoi
  script, senza AI. Gratuito e open source.

hero:
  name: Producer Pal™
  text: Controlla Ableton Live con le parole
  tagline:
    Il server MCP e l'API REST aperti per Ableton. Usa qualsiasi AI (Claude,
    Gemini, ChatGPT, Ollama), oppure controlla Live con i tuoi script, senza AI.
    Gratuito e open source.
  actions:
    - theme: brand
      text: Installa
      link: "#install"
    - theme: alt
      text: Guida utente
      link: /guide

features:
  - title: Di' semplicemente cosa vuoi
    details: >
      Gestisci le tracce, modifica clip MIDI e audio, regola strumenti ed
      effetti e costruisci arrangiamenti. Fai le modifiche noiose in pochi
      secondi ed esplora le idee rapidamente.
    link: /features
    linkText: Scopri tutte le funzioni

  - title: Usa la tua AI, o nessuna
    details: >
      Usa l'AI nel cloud (Claude, Gemini, ChatGPT), lavora gratis e in privato
      con modelli locali (Unsloth, Ollama, Bionic), o fai del tutto a meno
      dell'AI e controlla Live con i tuoi script tramite l'API REST aperta.
      Nessun vincolo.
    link: /installation
    linkText: Guida alla configurazione

  - title: Open source e gratis per sempre
    details: >
      Nato dalla conoscenza condivisa e restituito a tutti noi. Niente
      abbonamenti, niente paywall, niente piani premium. Licenza MIT e sviluppo
      interamente alla luce del sole. I contributi sono benvenuti.
    link: https://github.com/adamjmurray/producer-pal
    linkText: Vedi su GitHub
sourceHash: "5aab3e5f061b31e9"
---

<div class="quick-install">
<h2 class="quick-install-title" id="install">Installa in un solo passaggio</h2>
<p class="quick-install-subtitle">Aggiungi Producer Pal alla tua app di AI, apri Ableton Live e di' <strong>"connettiti ad Ableton"</strong>. Al resto pensa l'AI.</p>
<p class="quick-install-cost">Producer Pal è gratuito. L'AI no, a meno che tu non usi un modello locale: il tuo provider di AI fa pagare l'utilizzo, compresi gli errori e i risultati che non tieni.</p>
<div class="quick-install-grid">
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Desktop</h3>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
<span class="quick-install-download-label">Scarica l'estensione</span>
<span class="quick-install-download-sub">Producer_Pal.mcpb</span>
</a>
<a class="quick-install-more" href="/installation/claude-desktop">Guida per Claude Desktop</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">App desktop di ChatGPT</h3>
<a class="quick-install-download" href="/downloads/producer-pal-codex.zip" download>
<span class="quick-install-download-label">Scarica il plugin</span>
<span class="quick-install-download-sub">producer-pal-codex.zip</span>
</a>
<p class="quick-install-note">Caricalo in modalità Codex. <a href="/installation/chatgpt-app">Guida per l'app ChatGPT</a></p>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Code</h3>

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/claude-code">Guida per Claude
Code</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Codex CLI</h3>

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/codex-cli">Guida per Codex
CLI</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Qualsiasi altra app MCP</h3>

```bash
npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/other-mcp">Usalo come comando
del server MCP</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Nessuna app di AI? Usa la chat integrata</h3>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
<span class="quick-install-download-label">Scarica il dispositivo</span>
<span class="quick-install-download-sub">Producer_Pal.amxd · v{{ $frontmatter.version }}</span>
</a>
<p class="quick-install-note">Funziona con chiavi API e modelli locali. <a href="/installation/chat-ui">Guida alla chat integrata</a></p>
</div>
</div>
<div class="quick-install-card quick-install-api">
<h3 class="quick-install-name">Niente AI? Controlla Live con script e API REST</h3>
<p class="quick-install-api-text"><a href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">Scarica il dispositivo</a> e trascinalo su una traccia MIDI. Poi qualsiasi cosa in grado di fare una richiesta HTTP può leggere e modificare il tuo Live Set.</p>

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

<a class="quick-install-more" href="/guide/rest-api">Guida all'API REST</a>
</div>
<p class="quick-install-footnote">Richiede Ableton Live 12.3+ con Max for Live. I comandi richiedono Node.js 20+; ChatGPT e Codex richiedono la 22+. Antigravity, Mistral Vibe e tutte le altre opzioni sono nella <a href="/installation">Guida all'installazione</a>.</p>
<p class="quick-install-footnote">I risultati variano in base al modello e al compito e non sono garantiti. Vedi <a href="/support#ai-costs-and-results">Costi e risultati dell'AI</a>.</p>
</div>

## Demo {#demos}

<div class="demo-grid">
  <div>
    <p class="demo-video-label">Ableton Live Project Management with Producer Pal</p>
    <div class="demo-video">
      <DemoVideo id="_pB3qESiIhw" title="Ableton Live Project Management with Producer Pal" />
    </div>
  </div>
  <div>
    <p class="demo-video-label">Claude Desktop vs Ableton Live in 2026</p>
    <div class="demo-video">
      <DemoVideo id="_p6Qll5Mqcs" title="Claude Desktop vs Ableton Live in 2026" />
    </div>
  </div>
  <div>
    <p class="demo-video-label">Transforming MIDI with AI in Ableton via Producer Pal</p>
    <div class="demo-video">
      <DemoVideo id="2T_w5Roe6jY" title="Transforming MIDI with AI in Ableton via Producer Pal" />
    </div>
  </div>
  <div>
    <p class="demo-video-label">Talking to Ableton Live with AI (via OpenAI Realtime 2)</p>
    <div class="demo-video">
      <DemoVideo id="iz2dyftiSFU" title="Talking to Ableton Live with AI (via OpenAI Realtime 2)" />
    </div>
  </div>
</div>

**Altri video utili:**

- [How to setup Producer Pal with Gemini](https://www.youtube.com/watch?v=A_NXOtnR57M&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  ([guida scritta](/installation/api-keys#gemini)). _Nota: l'uso gratuito
  mostrato qui ora è molto limitato._
- [How to setup Producer Pal with Gemini CLI](https://www.youtube.com/watch?v=jd3wTdDqd4Y&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  (per chi usa la riga di comando). _Nota: Gemini CLI ora si chiama
  [Antigravity CLI](/installation/antigravity-cli), e l'uso gratuito mostrato
  qui ora è molto limitato._

## Informazioni su Producer Pal {#about-producer-pal}

Producer Pal è un **server MCP per Ableton** (Model Context Protocol)
distribuito come dispositivo Max for Live, e un modo per usare l'**AI per
Ableton Live** senza uscire da Live. Collega un assistente AI, di' quello che
vuoi in linguaggio naturale e lui apporta modifiche reali al tuo Live Set: crea
tracce, scrive clip MIDI e audio, regola strumenti ed effetti, costruisce
arrangiamenti.

Funziona con qualsiasi AI compatibile con MCP: Claude, Gemini, ChatGPT, Mistral
e modelli locali tramite Unsloth, Ollama o Bionic / LM Studio. L'AI è
facoltativa. Lo stesso dispositivo espone un'[API REST](/guide/rest-api) aperta,
quindi qualsiasi cosa in grado di fare una richiesta HTTP (script, agenti di
programmazione, i tuoi tool) può leggere e modificare un Live Set senza alcuna
AI. C'è anche un'[Agent Skill](/guide/skills) portabile per Claude Code, Codex
CLI, Antigravity CLI e qualsiasi runtime compatibile con SKILL.md.

Va oltre ciò che può fare un singolo dispositivo Max for Live. Un
[Remote Script](/guide/remote-script) in Python (una superficie di controllo di
Live) aggiunge l'automazione delle clip, l'annullamento e il caricamento di
plug-in e preset. Piccoli dispositivi complementari offrono il
[controllo completo dei plug-in di terze parti](/guide/plugins), aggiungono
l'[espressione per singola nota (MPE)](/guide/automation#mpe) e ascoltano una
traccia per misurarne livello, immagine stereo e spettro e darti consigli sul
mix.

Producer Pal è gratuito, open source (MIT) e sviluppato alla luce del sole.
Viene aggiornato regolarmente per supportare le nuove funzioni di Ableton Live.

## Supporto {#support}

Unisciti alla [community su Discord](https://discord.gg/rmU3DSzgwH) per fare
domande, condividere consigli ed entrare in contatto con altri utenti. Per
segnalare bug, la risoluzione dei problemi e altro, visita la
[pagina di supporto](/support).
