---
description:
  Connetti l'app desktop di ChatGPT (prima app Codex) ad Ableton Live. Installa
  il plugin Producer Pal in modalità Codex e avvia una conversazione.
sourceHash: "961318f25af4cd85"
---

# App ChatGPT {#chatgpt-app}

L'app desktop di ChatGPT di OpenAI è un modo semplice per usare Producer Pal con
un account OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Usa la modalità Codex, non ChatGPT

Producer Pal funziona solo nella modalità **Codex** dell'app. I server MCP si
configurano dal lato Codex, e i tool non sono raggiungibili dalla modalità
ChatGPT. Cambia modalità con il menu a tendina in cima alla barra laterale:

<img src="/img/chatgpt-app-codex-mode.png" alt="Passaggio alla modalità Codex" width="300"/>

:::

::: info Prima era l'app Codex

A luglio 2026 OpenAI ha unito l'app Codex all'app desktop di ChatGPT, che ora
riunisce ChatGPT e Codex in un'unica app. Se avevi installato l'app Codex, si è
aggiornata in questa app e ha mantenuto i tuoi progetti e le tue impostazioni.

La vecchia app desktop di ChatGPT ora si chiama "ChatGPT Classic". La
configurazione lì è simile, ma non è più supportata ufficialmente: si consiglia
la nuova app.

:::

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download) (richiesto da Codex; Producer
  Pal di per sé richiede solo la 20+)
- [App desktop di ChatGPT](https://chatgpt.com/download) (richiede un account
  OpenAI): usa il pulsante di download principale. La stessa pagina offre anche
  **ChatGPT Classic**, che è la vecchia app, non questa.
- Si consiglia un piano ChatGPT a pagamento

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Installa il plugin Producer Pal {#_1-install-the-producer-pal-plugin}

Se in precedenza hai aggiunto Producer Pal come server MCP personalizzato,
rimuovi prima quella voce. Altrimenti ogni tool compare due volte, sprecando il
contesto dell'AI, e una vecchia voce disattivata può spegnere il server del
plugin.

1. Scarica
   <a href="/downloads/producer-pal-codex.zip" download>producer-pal-codex.zip</a>
   e non estrarlo.
2. In modalità **Codex**, clicca su **Plugins** nella barra laterale sinistra e
   scegli **Add** &rarr; **Upload plugin archive**. Usa la barra laterale, non
   Settings &rarr; Plugins, che non ha l'opzione di caricamento:

   <img src="/img/chatgpt-app-plugin-upload-menu.png" alt="Upload plugin archive nel menu Add di Plugins" width="500"/>

3. Trascina lo ZIP, oppure selezionalo con **Choose file**, e clicca su **Add
   plugin**.
4. Nella pagina del plugin Producer Pal, clicca su **Connect** in alto a destra.
   Dovrebbe connettersi senza errori:

   <img src="/img/chatgpt-app-plugin-connect.png" alt="La pagina del plugin Producer Pal con il pulsante Connect" width="650"/>

Il plugin esegue `npx -y producer-pal@latest` e si riconnette quando Live si
riavvia.

::: details Configurazione manuale se il caricamento dell'archivio non è disponibile

Nell'app ChatGPT, vai in Settings &rarr; Plugins e scegli **Add** &rarr; **Add
MCP server**. Usa Settings, non Plugins &rarr; Add &rarr; Add custom MCP server
nella barra laterale, che accetta solo un URL:

<img src="/img/chatgpt-app-mcp-server-settings.png" alt="Add MCP server nel menu Add di Plugins in Settings" width="650"/><br>

<!--@include: ../_partials/mcp-option-npx.md-->

Imposta **Type** su **STDIO** e compila:

- **Name:** `Producer Pal`
- **Command to launch:** `npx`
- **Arguments:** `-y` e `producer-pal@latest` come voci separate (clicca su "+
  Add argument" per ciascuna)

<img src="/img/chatgpt-app-add-mcp-stdio.png" alt="Configurazione MCP STDIO per Producer Pal" width="650"/><br>

<!--@include: ../_partials/mcp-option-http.md-->

Imposta **Type** su **Streamable HTTP** e compila:

- **Name:** `Producer Pal`
- **URL:** `http://localhost:3350/mcp`

<img src="/img/chatgpt-app-add-mcp-http.png" alt="Configurazione MCP Streamable HTTP per Producer Pal" width="650"/>

Salva il server, poi seleziona **Restart** perché ChatGPT lo carichi.

**Condiviso con Codex CLI**

L'app desktop, [Codex CLI](./codex-cli) e l'estensione Codex per IDE condividono
la stessa configurazione MCP (`~/.codex/config.toml`), quindi aggiungendo
Producer Pal in un punto diventa disponibile anche negli altri.

:::

### 2. Avvia una conversazione {#_2-start-a-conversation}

Controlla che il menu a tendina in cima alla barra laterale indichi **Codex**.

Codex lavora in un progetto, che si sceglie con **Choose project** sopra il
campo di scrittura. Per le sessioni con Producer Pal si consiglia una cartella
vuota (mostrata come **Producer Pal** nello screenshot). Puoi metterci documenti
di riferimento, come istruzioni per i flussi di lavoro più comuni o dettagli sul
tuo stile musicale preferito e sulle tue tecniche di produzione.

Con Live aperto, avvia la conversazione in uno di due modi:

- Nella pagina del plugin Producer Pal, clicca su **Connect to Ableton Live**.
  Si apre una nuova chat con il messaggio pronto da inviare.
- Oppure avvia una nuova chat, clicca su **+** nel campo di scrittura e scegli
  **Producer Pal** sotto Plugins, poi scrivi "connettiti ad Ableton":

  <img src="/img/chatgpt-app-plugin-add-to-chat.png" alt="Aggiunta del plugin Producer Pal a una nuova chat" width="650"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

### 3. Verifica la connessione {#_3-verify-connection}

Dovresti vedere una connessione riuscita ad Ableton Live:

<img src="/img/chatgpt-app-connected.png" alt="App ChatGPT connessa correttamente a Producer Pal" width="600"/>

Puoi anche digitare `/mcp` nel campo di scrittura per vedere i server MCP
connessi.

<!--@include: ../_partials/check-it-works.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[guida alla risoluzione dei problemi](/support/troubleshooting).
