---
description:
  Controlla Ableton Live offline dalla finestra di chat di Unsloth. Scarica un
  modello locale, aggiungi Producer Pal come server MCP e adattalo ai modelli
  piccoli.
sourceHash: "dab6c4a25b0bdd47"
---

# Unsloth {#unsloth}

Usa Producer Pal completamente offline con Unsloth, un'app gratuita che scarica
ed esegue modelli AI sul tuo computer e ha una sua finestra di chat. Preferisci
la finestra di chat di Producer Pal? Vedi
[Unsloth nell'interfaccia di chat integrata](./local-ai#unsloth).

<!--@include: ../_partials/local-app-warning.md-->

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Unsloth Desktop](https://unsloth.ai/docs/desktop)
- [Node.js 20+](https://nodejs.org/en/download)

Unsloth è gratuito, e lo è anche eseguire modelli sul tuo computer.

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Installa un modello compatibile {#_1-install-a-compatible-model}

In Unsloth, scarica da **Model hub** un modello che supporta i tool. Se il tuo
computer ce la fa, Qwen 3.8 Flash Next, Qwen 4 e Inkling 2 Mini funzionano
meglio. Funzionano anche versioni più piccole di Qwen, Gemma o Mistral. Scegli
la dimensione che Unsloth suggerisce per il tuo computer.

### 2. Aggiungi Producer Pal a Unsloth {#_2-add-producer-pal-to-unsloth}

Nella casella di chat, clicca su **+** &rarr; **More** &rarr; **MCP**. Nella
casella di chat compare un pulsante **MCP**:

<img src="/img/unsloth-enable-mcp-servers.png" alt="Attivazione di MCP nella casella di chat di Unsloth" width="450"/>

Clicca su **MCP** &rarr; **Manage MCP servers**, poi su **Add server**:

<img src="/img/unsloth-manage-mcp-servers.png" alt="Manage MCP servers in Unsloth" width="550"/>

Compila:

- **Display name:** `Producer Pal`
- **Executable:** `npx`
- **Arguments:** usa **Add argument** per aggiungere `-y` e
  `producer-pal@latest` come due argomenti separati

<img src="/img/unsloth-add-mcp-server.png" alt="Aggiunta di Producer Pal come server MCP in Unsloth" width="450"/>

Così Unsloth può avviarsi prima di Live e ti avvisa quando Live o il dispositivo
non sono in esecuzione.

Clicca su **Test connection**, poi su **Add server**. Producer Pal compare
nell'elenco, attivato:

<img src="/img/unsloth-mcp-server-list.png" alt="Producer Pal nell'elenco dei server MCP di Unsloth" width="450"/>

Chiudi l'elenco, clicca di nuovo su **MCP** e seleziona **Producer Pal**:

<img src="/img/unsloth-enable-producer-pal-mcp.png" alt="Producer Pal selezionato nel menu MCP di Unsloth" width="550"/>

::: warning Importante: fai passare le skill

Unsloth mostra all'AI solo i primi 16.000 caratteri del risultato di un tool.
Connettendosi, Producer Pal carica le sue skill, che sono più lunghe, quindi
l'AI ne perde la maggior parte. Apri **Settings** &rarr; **Chat** di Unsloth e
imposta **Tool output length** su **128.000**:

<img src="/img/unsloth-tool-output-length.png" alt="Tool output length impostato su 128.000 nelle impostazioni della chat di Unsloth" width="650"/>

:::

::: tip Hai attivato Remote access o LAN access?

In quel caso Unsloth non avvia `npx`. Avvia prima Live con il dispositivo e
aggiungi invece `http://localhost:3350/mcp` come URL del server.

:::

### 3. Inizia a usare Producer Pal {#_3-start-using-producer-pal}

Carica il tuo modello dal selettore dei modelli nella casella di chat.

<!--@include: ../_partials/unsloth-context.md-->

Con Live aperto, inizia una conversazione e scrivi "connettiti ad Ableton".

Unsloth chiede conferma prima di ogni chiamata a un tool. Clicca su **Always
allow** perché smetta di chiederlo per quel tool:

<img src="/img/unsloth-mcp-permissions.png" alt="Unsloth chiede di consentire una chiamata a un tool di Producer Pal" width="550"/>

Per non fargli chiedere più nulla, clicca sul pulsante di approvazione nella
casella di chat (uno scudo, oppure **Ask for approval** in una finestra più
larga) e scegli **Run Automatically**. Vale per tutti i tool, quindi fallo solo
se nessuno degli altri tuoi tool può fare danni senza chiedere prima.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/unsloth-connected.png" alt="Unsloth connesso a Producer Pal" width="650"/>

### 4. Adattalo al tuo modello (consigliato) {#_4-tune-it-for-your-model-recommended}

**Fallo solo dopo il passaggio 3,** quando il dispositivo è già nel tuo Live
Set. Small model mode nasconde il tool che configura Producer Pal.

I modelli piccoli funzionano molto meglio con un elenco di tool breve e tool più
semplici, e queste impostazioni lasciano più spazio in una finestra di contesto
piccola. Salta questo passaggio se il tuo computer può eseguire un modello
grande come Qwen 3.8 Flash Next, Qwen 4 o Inkling 2 Mini: questi funzionano
meglio senza.

Modifica Producer Pal in **MCP** &rarr; **Manage MCP servers** e aggiungi questi
argomenti, uno per campo (un flag e il suo valore sono due argomenti separati):

<!--@include: ../_partials/small-model-flags.md-->

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## Consigli per i modelli locali {#local-model-tips}

<!--@include: ../_partials/local-model-tips.md-->

## Risoluzione dei problemi {#troubleshooting}

- **Il modello risponde ma non usa mai Producer Pal:** controlla che **Producer
  Pal** sia selezionato sotto **MCP** nella casella di chat, che il suo
  interruttore sia attivo in **Manage MCP servers** e che il modello supporti i
  tool.

Se non funziona, consulta la
[guida alla risoluzione dei problemi](/support/troubleshooting).
