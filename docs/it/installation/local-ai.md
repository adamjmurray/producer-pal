---
description:
  Configura Unsloth, Ollama o Bionic / LM Studio per usare l'AI locale
  nell'interfaccia di chat di Producer Pal. Gratis, privata e offline con
  Ableton Live.
outline: [2, 3]
sourceHash: "2e97d3a0e2ee39c5"
---

# AI locale {#local-ai}

Fai girare l'AI sul tuo computer e chatta nella finestra di chat integrata di
Producer Pal: gratis, privata e offline, ma meno intelligente dell'AI online.
Tre app possono farla girare: [Unsloth](#unsloth) (consigliata),
[Ollama](#ollama) o [Bionic / LM Studio](#bionic-lm-studio). Funzionano anche
[altri server locali](#other-local-servers).

<!--@include: ../_partials/local-ai-warning.md-->

## Cosa ti serve {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Installa il dispositivo Max for Live {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Configura un'app di AI locale {#_2-set-up-a-local-ai-app}

Scegline una.

### Unsloth (consigliata) {#unsloth}

Non hai ancora installato il dispositivo? Fai prima il
[passo 1](#_1-install-the-max-for-live-device).

Preferisci la finestra di chat di Unsloth? Vedi
[Unsloth come app desktop](./unsloth).

1. Scarica e installa [Unsloth Desktop](https://unsloth.ai/docs/desktop)
   (gratis).
2. Scarica in **Model hub** un modello che supporti i tool. Se il tuo computer
   ce la fa, Qwen 3.8 Flash Next, Qwen 4 e Inkling 2 Mini funzionano meglio.
   Vanno bene anche le versioni più piccole di Qwen, Gemma o Mistral. Scegli la
   dimensione che Unsloth suggerisce per il tuo computer.
3. Carica il modello: sceglilo nel selettore dei modelli nella casella di chat
   di Unsloth. (Oppure attiva **Model auto-switch** in Settings &rarr; **API &
   Deploy**, così il modello che scegli in Producer Pal si carica da solo.)

<!--@include: ../_partials/unsloth-context.md-->

4. Crea una chiave API, perché Unsloth rifiuta le richieste senza. Clicca sul
   tuo avatar in basso a sinistra, poi su **Settings** &rarr; **API & Deploy**.
   Inserisci un **Token name** come `Producer Pal` e clicca su **Create token**:

   <img src="/img/unsloth-api-tokens.png" alt="Creazione di un token di accesso in Unsloth" width="650"/>

   Scegli **Inference only**: Producer Pal si limita a chattare e a elencare i
   modelli. Copia subito la chiave. Unsloth la mostra una sola volta:

   <img src="/img/unsloth-api-token.png" alt="Un nuovo token di accesso Inference only in Unsloth, mostrato una sola volta" width="650"/>

5. Impostazioni da usare nel passo 4:
   - Provider: **Unsloth (local)**
   - Unsloth API Key: la chiave che hai copiato
   - URL: lascialo su `http://localhost:8888`
   - Model: scegli il modello che hai caricato (è segnato come "loaded")

<img src="/img/producer-pal-chat-settings-connection-unsloth.png" alt="Impostazioni di Unsloth" width="500"/>

### Ollama {#ollama}

Non hai ancora installato il dispositivo? Fai prima il
[passo 1](#_1-install-the-max-for-live-device).

1. Scarica e installa [Ollama](https://ollama.com/download).
2. Scarica un modello in grado di controllare altre app (Ollama li chiama
   "tools"), come `qwen3.8`, `inkling-2-mini`, `gemma4`, `muse-glimmer` o
   `mistral-small3.2`. Apri il Terminale (Mac) o il Prompt dei comandi
   (Windows), scrivi questo e premi Invio:

   ```
   ollama pull qwen3.8
   ```

   Metti un altro nome per avere un modello diverso. Se il tuo computer ce la
   fa, la versione più grande di un modello è più intelligente. Sfoglia altri
   [modelli che supportano i tool](https://ollama.com/search?c=tools).

3. Apri le impostazioni dell'app Ollama e imposta **Context length** a **16k o
   più**. Le istruzioni di Producer Pal non ci stanno nel valore predefinito, e
   senza di esse l'AI non può usare Producer Pal. (Usi Ollama senza l'app?
   Imposta invece `OLLAMA_CONTEXT_LENGTH=16384`.)
4. Impostazioni da usare nel passo 4:
   - Provider: **Ollama (local)**
   - URL: lascialo su `http://localhost:11434` (per usare Ollama su un altro
     computer, vedi
     [la guida utente](/guide/chat-ui#local-ai-settings-ollama-bionic))
   - Model: scegli quello che hai scaricato, come `qwen3.8`

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Impostazioni di Ollama" width="500"/>

### Bionic / LM Studio {#bionic-lm-studio}

Non hai ancora installato il dispositivo? Fai prima il
[passo 1](#_1-install-the-max-for-live-device).

Queste istruzioni sono per Bionic. Funziona anche la vecchia app LM Studio: i
menu sono diversi, ma le impostazioni sono le stesse. Preferisci la finestra di
chat di Bionic? Vedi [Bionic / LM Studio come app desktop](./bionic).

1. Installa [Bionic](https://lmstudio.ai/bionic) (gratis, senza account).
2. Scarica un modello in Settings &rarr; Explore, come una versione recente di
   Qwen, Inkling, Gemma, Mistral o Nemotron. Deve supportare i tool: in Settings
   &rarr; Library, un'icona a forma di martello indica quelli che li supportano:

   <img src="/img/bionic-tool-icon.png" alt="L'icona del martello indica un modello che supporta i tool" width="400"/>

3. Vai in Settings &rarr; Local Model API e attiva **Local API server** (dopo
   dovrebbe indicare "Running") e **CORS** (permette al tuo browser web di
   comunicare con Bionic). Già che ci sei, copia il **Base URL**
   (`http://localhost:1234/v1` di default):

   ![Impostazioni Local Model API di Bionic](/img/bionic-server-settings.png)

4. Attiva **Just-in-time model loading**, oppure carica un modello facendoci
   prima una breve chat in Bionic. Imposta la sua **lunghezza del contesto a 16k
   (16000) o più**. I modelli caricati sono elencati in Settings &rarr; Loaded
   Instances:

   ![Un'istanza di modello caricata in Bionic](/img/bionic-loaded-instances.png)

5. Impostazioni da usare nel passo 4:
   - Provider: **Bionic / LM Studio (local)**
   - URL: il Base URL che hai copiato
   - Model: scegli un modello che supporti i tool, come `qwen/qwen3.8-27b`,
     `thinkingmachines/inkling-2-mini`, `google/gemma-4-e4b`,
     `mistralai/devstral-small-2-2512` o `zai-org/glm-4.7-flash`

### Altri server locali {#other-local-servers}

Funziona anche qualsiasi altra app che faccia girare modelli con un'API
compatibile con OpenAI: usa il provider **Custom (OpenAI-compatible)** con l'URL
dell'app e il nome del modello. Vedi
[Altri servizi](./api-keys#custom-providers).

## 3. Attiva Small Model Mode (consigliato) {#_3-turn-on-small-model-mode-recommended}

<!--@include: ../_partials/small-model-mode.md-->

## 4. Connettiti {#_4-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/check-it-works.md-->

## Consigli {#tips}

<!--@include: ../_partials/local-model-tips.md-->

## Risoluzione dei problemi {#troubleshooting}

- **Testo incomprensibile come `<|tool_call_start|>...`, oppure dice che non
  riesce a connettersi ad Ableton:** il modello non sa usare i tool. Scegline un
  altro: in Ollama, dalla sua
  [lista dei tool](https://ollama.com/search?c=tools); in Bionic, uno con
  l'icona del martello.
- **La chat dice che il modello non è caricato (Bionic):** caricalo prima in
  Bionic, oppure attiva **Just-in-time model loading** in Settings &rarr; Local
  Model API.
- **La chat dice che il modello non è caricato (Unsloth):** carica prima il
  modello in Unsloth, oppure attiva **Model auto-switch** in Settings &rarr;
  **API & Deploy**.
- **Test Connection dice "Invalid API key" per Unsloth:** crea una nuova chiave
  in **Settings** &rarr; **API & Deploy** in Unsloth e incollala di nuovo. Una
  chiave che hai revocato smette di funzionare.
- **Ollama dice che il modello non è installato, ma l'hai scaricato:** inserisci
  il nome completo, compresa la parte dopo i due punti (come
  `muse-glimmer:30b-mlx`). Scrivi `ollama list` nel Terminale per vedere i nomi
  esatti.
- **Il server di Bionic non si comporta come dovrebbe:** attiva **Verbose logs**
  in Settings &rarr; Local Model API, poi leggi **Server logs** nella stessa
  pagina.
- **La prima risposta è lenta:** è normale. Le risposte successive nella stessa
  chat di solito sono molto più veloci.

Per tutto il resto, vedi la
[guida alla risoluzione dei problemi](/support/troubleshooting).
