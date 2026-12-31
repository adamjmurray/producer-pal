---
title: Per iniziare
description:
  Inizia a usare Producer Pal, il server MCP per Ableton per la produzione
  musicale con l'AI in Ableton Live. Guida rapida per installare e collegare la
  tua AI.
sourceHash: "a15ea73533c74f6a"
---

# Per iniziare {#getting-started}

Producer Pal è un server MCP per Ableton, un'[API REST](/guide/rest-api) e
un'[Agent Skill](/guide/skills) portabile. Tre modi per arrivare allo stesso
dispositivo Max for Live.

## Installazione {#installation}

Per istruzioni di installazione dettagliate per la tua piattaforma AI preferita,
consulta la [Guida all'installazione](/installation).

Tre modi per avere un'AI:

- **[Il tuo abbonamento AI](/installation#option-1-use-your-subscription)** -
  Paghi già Claude, ChatGPT, Gemini o Mistral? Usa la sua app desktop o il suo
  [agente di programmazione da riga di comando](/installation#command-line).
  L'utilizzo rientra nei limiti del tuo piano
- **[Chiavi API a consumo](/installation#option-2-use-api-keys)** - Prova quasi
  qualsiasi modello AI nell'interfaccia di chat integrata, tramite un router AI
  come OpenRouter o con la tua chiave API
- **[Un modello locale](/installation#option-3-use-a-local-model)** - Gratis e
  offline con Unsloth, Ollama o Bionic / LM Studio, su un computer potente

Per questi non serve un'AI:

- **[Agent Skill](/guide/skills)** - Metti una cartella in Claude Code, Codex
  CLI o Antigravity CLI, senza configurare MCP
- **[API REST](/guide/rest-api)** - Controlla Live con script tramite semplice
  HTTP, senza AI

Hai già un client compatibile con MCP? Connettiti con `npx producer-pal`
([configurazione](/installation/other-mcp),
[riferimento della CLI](/guide/npx-cli))

## Avvio rapido {#quick-start}

Dopo l'installazione:

1. Apri Ableton Live con il tuo progetto
2. Carica il dispositivo Max for Live Producer Pal su una traccia MIDI
   ([scarica l'ultima versione](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd))
3. Installa il [Remote Script](/guide/remote-script): clicca su **Finish
   installation…** nel dispositivo per aprire la scheda Installation
   dell'interfaccia di chat, clicca lì su **Install**, riavvia Live, poi imposta
   una **Superficie di Controllo** su **Producer Pal** in **Impostazioni → Link,
   Tempo & MIDI**. È consigliato a tutti. Aggiunge l'automazione delle clip,
   annulla e ripeti, e il caricamento dei plug-in.
4. Connettiti a Producer Pal nella tua interfaccia AI
5. Di' "connettiti ad Ableton"
6. Prova un comando semplice:
   - "Cosa c'è nel mio progetto?"
   - "Crea una nuova traccia MIDI chiamata Basso"
   - "Cambia il tempo a 108 BPM"

Usi invece l'[Agent Skill](/guide/skills)? Ai passaggi 4 e 5 pensa il suo
bootstrap. Usi direttamente l'[API REST](/guide/rest-api)? Niente si connette al
posto tuo, quindi chiama prima `ppal-connect` quando c'è di mezzo un modello,
perché è quello che restituisce le skill e il [contesto](/guide/context). Uno
script semplice può chiamare subito gli altri tool.

## Interfaccia utente {#user-interface}

- [Interfaccia del dispositivo](/guide/device) - Le schede e le impostazioni del
  dispositivo Max for Live
- [Interfaccia di chat](/guide/chat-ui) - L'interfaccia di chat integrata, nel
  browser web
- [Contesto e memoria](/guide/context) - Insegna all'AI il tuo progetto e le tue
  preferenze, e guarda cosa ricorda di te

## Prossimi passi {#next-steps}

- Dai un'occhiata agli [esempi d'uso](/features/examples) per esempi dettagliati
  e consigli
- Esplora l'[elenco delle funzioni](/features) per vedere tutto ciò che Producer
  Pal sa fare
- Riduci il costo di ogni conversazione con
  [Ottimizzare costi e contesto](/guide/optimizing)
- Guarda i [video dimostrativi](/#demos) e i
  [video tutorial](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
- Scopri cosa arriverà nella [roadmap](/roadmap)

## Serve aiuto? {#need-help}

- Visita la [pagina di supporto](/support) per assistenza, segnalazioni di bug e
  altro
