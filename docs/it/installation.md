---
title: Guida all'installazione
description:
  Come installare Producer Pal, il server MCP per Ableton che porta l'AI in
  Ableton Live. Guide per Claude, Gemini, ChatGPT, Ollama e altri.
sourceHash: "2cb9d9724f096211"
---

# Guida all'installazione {#installation-guide}

Producer Pal è un server MCP per Ableton gratuito e open source che porta l'AI
in Ableton Live. Funziona con molti provider di AI: usa quello che preferisci.

::: tip Requisiti

**Requisiti:** [Ableton Live 12.3+](https://www.ableton.com/live/) con
[Max for Live](https://www.ableton.com/live/max-for-live/). Si consiglia Live
12.4 o successivo: alcune funzioni non funzionano nelle versioni precedenti di
Live. Usa la versione di Max inclusa in Live, oppure assicurati che la tua
versione standalone di Max sia aggiornata.

:::

Aggiorni da una versione precedente? Consulta la
[guida all'aggiornamento](./installation/upgrading).

## Passo 1: scegli la tua AI {#choose-how-you-want-to-use-it}

Producer Pal è gratuito. L'AI con cui comunica non lo è, a meno che tu non usi
un modello locale: il suo provider fa pagare l'utilizzo, compresi gli errori e i
risultati che non tieni. I risultati variano in base al modello e al compito e
non sono garantiti. Consulta
[Costi e risultati dell'AI](/support#ai-costs-and-results).

Ci sono tre modi per avere un'AI:

| Opzione                                                     | Costo                      | Ideale per                             | Lo svantaggio                                           |
| ----------------------------------------------------------- | -------------------------- | -------------------------------------- | ------------------------------------------------------- |
| [1. Il tuo abbonamento AI](#option-1-use-your-subscription) | Usa i limiti del tuo piano | Chi paga già un'AI                     | Usi i modelli e l'app di quel provider                  |
| [2. Chiavi API a consumo](#option-2-use-api-keys)           | Paghi quello che usi       | Provare tanti modelli di AI diversi    | Costa più di un abbonamento                             |
| [3. Un modello locale](#option-3-use-a-local-model)         | Gratis                     | Privacy, uso offline, controllo totale | Serve un computer potente; più lento, meno intelligente |

Non sei sicuro? Se hai già un abbonamento a un'AI, usalo.

### Opzione 1: usa il tuo abbonamento AI {#option-1-use-your-subscription}

**Consigliata se paghi già Claude, ChatGPT, Gemini o Mistral.** Aggiungi
Producer Pal all'app che hai già, e l'utilizzo rientra nei limiti del tuo piano.

#### App desktop {#desktop-apps}

Il modo più semplice: tu chatti, l'AI lavora in Live. Claude Desktop e l'app
ChatGPT sono le più facili da configurare.

- **[Claude Desktop](./installation/claude-desktop)**: Anthropic. Si installa
  come estensione.
- **[App ChatGPT](./installation/chatgpt-app)**: OpenAI, con Codex integrato. Si
  installa come plugin.
- **[Google Antigravity](./installation/antigravity)**: l'app agente di Google
  per Gemini
- **[Mistral Vibe](./installation/mistral-vibe)**: Mistral

#### Agenti di programmazione da riga di comando {#command-line}

Il modo più potente, se ti trovi a tuo agio con il terminale. Un agente di
programmazione può scrivere script che eseguono lunghe sequenze di passaggi di
Producer Pal, e combinarlo con gli altri tuoi tool. Consulta le
[skill complementari](/guide/skills#companion-skills) per degli esempi.

- **[Claude Code](./installation/claude-code)**: Anthropic
- **[Codex CLI](./installation/codex-cli)**: OpenAI. Non usi il terminale? Usa
  l'[app ChatGPT](./installation/chatgpt-app).
- **[Antigravity CLI](./installation/antigravity-cli)**: Google
- **[Mistral Vibe CLI](./installation/mistral-vibe-cli)**: Mistral

Claude Code, Codex CLI e Antigravity CLI possono anche usare
l'**[Agent Skill](/guide/skills)** portabile al posto di MCP: una sola cartella
da inserire nella directory delle skill dell'agente. (Chi usa l'Agent Skill:
segui il [Percorso B](#path-b-device-first) qui sotto.)

### Opzione 2: usa chiavi API a consumo {#option-2-use-api-keys}

Non hai un abbonamento o vuoi provare altri modelli di AI? Procurati una chiave
API, aggiungi un po' di credito e chatta nella
[finestra di chat integrata](/guide/chat-ui) di Producer Pal. Paghi quello che
usi, e di solito costa più di un abbonamento.

- **[Router AI](./installation/ai-routers)** (consigliati): un solo account,
  quasi qualsiasi modello di AI di qualsiasi azienda. Il modo migliore per
  sperimentare.
- **[Chiavi API dei provider](./installation/api-keys)**: una chiave
  direttamente da Google, OpenAI, Anthropic o Mistral.

### Opzione 3: usa un modello locale {#option-3-use-a-local-model}

Esegui l'AI sul tuo computer: gratis, privata, offline e senza le regole di
nessun altro. Però richiede un computer potente, è più lenta e non funziona bene
quanto le opzioni a pagamento.
[Verifica se il tuo computer è abbastanza potente](./installation/choose-local).

- **[AI locale nell'interfaccia di chat integrata](./installation/local-ai)**:
  Unsloth (consigliato), Ollama o Bionic / LM Studio esegue il modello, e tu
  chatti nella finestra di chat di Producer Pal.
- **[Unsloth](./installation/unsloth)** o
  **[Bionic / LM Studio](./installation/bionic)**: un'app desktop che esegue il
  modello e ha la sua finestra di chat.

### Altro? {#something-else}

- **[Altri client MCP](./installation/other-mcp)**: collega qualsiasi app
  compatibile con MCP con
  [`npx producer-pal`](https://www.npmjs.com/package/producer-pal).
- **[API REST](/guide/rest-api)**: fai a meno dell'AI e controlla Live con i
  tuoi script. Ti serve solo il dispositivo; il Remote Script aggiunge
  l'annullamento e altro.
- **[Scegli in base al provider](./installation/choose-by-provider)**: tutte le
  opzioni per un'azienda di AI in una sola pagina.

## Passo 2: segui il tuo percorso {#set-it-up}

La guida che hai scelto contiene tutti i passaggi. Ecco una panoramica: la
configurazione segue uno di due percorsi, a seconda della tua app.

<div class="install-paths" role="group" aria-label="I due percorsi di configurazione">
  <div class="install-paths-pick">Scegli la tua AI</div>
  <div class="install-paths-split" aria-hidden="true"></div>
  <div class="install-paths-grid">
    <div class="install-path install-path-ai">
      <h3 class="install-path-title">Percorso A: l'AI configura tutto</h3>
      <p class="install-path-apps">Claude Desktop, app ChatGPT, Google Antigravity, Mistral Vibe, Claude Code, Codex CLI, Antigravity CLI, Mistral Vibe CLI, Unsloth, Bionic / LM Studio, altri client MCP</p>
      <ol class="install-path-steps">
        <li>Aggiungi Producer Pal alla tua app</li>
        <li>Apri Live e di' "connettiti ad Ableton"</li>
        <li>Riavvia Live e configura Producer Pal come Superficie di Controllo</li>
        <li>Di' all'AI che hai finito; ti chiede conferma prima di aggiungere il dispositivo</li>
      </ol>
    </div>
    <div class="install-path install-path-device">
      <h3 class="install-path-title">Percorso B: prima il dispositivo</h3>
      <p class="install-path-apps">Interfaccia di chat integrata, l'Agent Skill, l'API REST, altri client HTTP</p>
      <ol class="install-path-steps">
        <li>Scarica il dispositivo</li>
        <li>Salvalo nella tua Libreria Utente</li>
        <li>Trascinalo su una traccia MIDI</li>
        <li>Clicca su "Finish installation…" e installa il Remote Script</li>
        <li>Riavvia Live e configura Producer Pal come Superficie di Controllo</li>
        <li>Segui la guida della tua app per collegarla, poi di' "connettiti ad Ableton"</li>
      </ol>
    </div>
  </div>
</div>

Entrambi i percorsi finiscono con un'impostazione in Live. Il Remote Script
occupa uno slot libero di Superficie di Controllo e nessun MIDI, quindi gli
altri tuoi controller continuano a funzionare. In
[small model mode](/features#small-model-mode), usa il Percorso B.

### Percorso B: prima il dispositivo {#path-b-device-first}

Per l'Agent Skill, le app web, l'API REST e altri client HTTP.

Usi l'interfaccia di chat integrata? Salta questa sezione: le guide
[AI locale](./installation/local-ai), [Router AI](./installation/ai-routers) e
[Chiavi API](./installation/api-keys) includono questi passaggi.

#### Installa il dispositivo {#install-the-device}

1. Scarica il dispositivo Max for Live:

<!--@include: ./_partials/download-device.md-->

2. <!--@include: ./_partials/save-device.md-->

3. <!--@include: ./_partials/add-device.md-->

#### Completa l'installazione {#finish-the-installation}

4. Sul dispositivo, clicca su **Finish installation…** (o su **Open Chat UI**,
   poi **Settings → Installation**). Si apre questa scheda:

   <img src="/img/producer-pal-chat-settings-installation.png" alt="La scheda Installation con il dispositivo nella Libreria Utente e il Remote Script non ancora installato" width="500"/>

5. Clicca su **Install** accanto a Control Surface remote script.
6. <!--@include: ./_partials/control-surface.md-->
7. Segui la guida della tua app dal Passo 1 per collegarla, poi di'
   **"connettiti ad Ableton"**.

Il Remote Script aggiunge l'automazione delle clip, annulla e ripeti, e il
caricamento di plug-in e dispositivi Max for Live. La copia nella Libreria
Utente mantiene aggiornato il dispositivo in tutti i tuoi progetti. Dettagli,
aggiornamento e risoluzione dei problemi: [Remote Script](/guide/remote-script).

## Risorse aggiuntive {#additional-resources}

- **[Aggiornamento](./installation/upgrading)** - Come aggiornare a una nuova
  versione
- **[Altre opzioni](./installation/advanced)** - Altri client MCP e accesso
  remoto (la chat web tramite un tunnel web non è consigliata)
- **[Risoluzione dei problemi](/support/troubleshooting)** - Problemi comuni e
  soluzioni
