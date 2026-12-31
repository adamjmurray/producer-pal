---
description:
  Cosa fa ogni controllo del dispositivo Max for Live di Producer Pal in Ableton
  Live, dalla scheda Main al contesto del progetto, al server e alla notazione.
sourceHash: "9825fa9981d5a73d"
---

# Dispositivo Max for Live {#max-for-live-device}

Il dispositivo Producer Pal è un effetto MIDI Max for Live che collega Ableton
Live all'AI, dandole un'interfaccia verso la Live API.

## Scheda Main {#main-tab}

<img src="/img/device-main-tab.png" alt="Scheda Main" width="500"/>

- **Versione** - Numero della versione attuale
- **Indicatore di stato** - Mostra "Producer Pal Running" (verde), "Producer Pal
  Stopped" (nero) o "Producer Pal Error" (rosso) se qualcosa è andato storto
  durante l'avvio.
- **Docs** - Link a questo sito di documentazione
- **Open Chat UI** - Apre l'interfaccia di chat integrata nel tuo browser web
  predefinito. Attiva **Remote Control** (scheda Setup) per raggiungerla anche
  da altri computer sulla tua rete, per
  [l'accesso da telefono](/installation/remote-access#chat-from-a-phone-or-another-computer).
- **Finish installation…** - Compare quando la copia del dispositivo nella
  Libreria Utente, il Remote Script o un dispositivo complementare manca o non è
  aggiornato. Apre la scheda [Installation](/guide/chat-ui#installation)
  dell'interfaccia di chat. È nascosto mentre compare **Update available**.
- **Update available** - È disponibile una versione più recente. La **×** lo
  nasconde per quella versione (come la **×** accanto a **(update)**
  nell'interfaccia di chat).

Se vedi "Producer Pal Error", clicca sul menu con i tre puntini in alto a destra
del dispositivo, seleziona "Open Max Window", scorri in basso se serve e cerca
un messaggio di errore.

![Esempio di errore all'avvio](/img/producer-pal-startup-error.png)

## Scheda Context {#context-tab}

<img src="/img/device-context-tab.png" alt="Scheda Context" width="500"/>

La scheda Context contiene il tuo **contesto del progetto**: note su questo Live
Set (genere, struttura, disposizione delle tracce e le regole che vuoi che l'AI
segua) incluse in ogni conversazione. È salvato nel dispositivo Producer Pal di
questo progetto, quindi viaggia con il Live Set, e copiato in un file nella
cartella del tuo Progetto Live, così resta anche se elimini o aggiorni il
dispositivo. Anche l'AI può leggere e modificare queste note.

- **Area di testo del contesto** - Le tue note e preferenze specifiche del
  progetto
- **Open Editor** - Apre l'editor del contesto in una vista più grande nel tuo
  browser web

Esempi di note:

- "Usa sempre intervalli di velocity sulle percussioni, tranne la cassa"
- "Usa ogni tanto ritmi a terzine"
- "Usa armonie decise con un accordo per battuta"

Per impedire all'AI di leggere il contesto del progetto, svuota l'area di testo.
Per impedirle di scriverci, disattiva il tool Context.
Nell'[interfaccia di chat](/guide/chat-ui) integrata è la casella **Context**
nelle impostazioni Tools; gli altri client MCP hanno un proprio modo per
disattivare un tool.

::: tip Il contesto del progetto è uno di vari livelli

Il contesto del progetto vive con questo Live Set. Il **contesto globale** (note
valide per tutti i tuoi progetti) e la **memoria** (fatti che l'AI registra su
di te mentre lavori) sono invece salvati sul tuo computer. Tutti e tre si
modificano nell'editor del contesto, lo stesso che apre il pulsante **Open
Editor**. Vedi [Contesto e memoria](/guide/context).

:::

## Scheda Setup {#setup-tab}

<img src="/img/device-setup-tab.png" alt="Scheda Setup" width="500"/>

### Server {#server}

- **Spia di stato** - Verde mentre il server è in esecuzione
- **Start/Stop** - Controlla il server che collega l'AI a Live
- **Port** - Porta di rete per le connessioni (predefinita: 3350, cambiala solo
  se un'altra app usa questa porta). Se la cambi, indirizza anche i tuoi client
  alla nuova porta: usa direttamente il nuovo URL ovunque la documentazione
  mostri `http://localhost:3350`, e per il bridge `npx producer-pal` imposta la
  variabile d'ambiente `MCP_SERVER_ORIGIN` (ad es.
  `MCP_SERVER_ORIGIN=http://127.0.0.1:3400`), il cui valore predefinito è
  `http://127.0.0.1:3350`.
- **Sample Audio** - Disattivato per impostazione predefinita. Permette alle app
  di AI collegate a Producer Pal di richiedere il file sorgente di una clip
  audio. Per ora poche app e pochi modelli sono in grado di ascoltarlo: vedi
  [Audio dei campioni](/features/tools#sample-audio). Salvato per questo
  computer, non nel Live Set. L'interfaccia di chat ha la stessa impostazione
  (Settings → Tools → Send sample audio to MCP clients).

### Global {#global}

Queste impostazioni sono salvate per questo computer, non nel Live Set.

- **Installation Settings** - Apre l'interfaccia di chat su Settings →
  Installation, dove puoi installare o aggiornare il dispositivo e il Remote
  Script. Vedi [Installation](/guide/chat-ui#installation).
- **Remote Control** - Disattivato per impostazione predefinita: solo questo
  computer può connettersi, e i
  [tunnel web](/installation/remote-access#web-tunnels) in esecuzione su di esso
  funzionano comunque. Attivalo per connetterti da un telefono o da un altro
  computer sulla tua rete. A quel punto chiunque su quella rete può controllare
  Live, e non c'è password, quindi usalo solo su una rete di cui ti fidi. Ha
  effetto subito, e aprire un Set non lo attiva mai. L'interfaccia di chat ha la
  stessa impostazione (Settings → Installation → Remote Control); la attiva solo
  quando l'interfaccia di chat è aperta su `localhost` su questo computer.

### Behavior {#behavior}

Queste impostazioni appartengono al dispositivo, non a una singola
conversazione: valgono allo stesso modo per
l'[interfaccia di chat](/guide/chat-ui) integrata, per i client MCP esterni e
per l'[API REST](/guide/rest-api).

- **Small Model Mode** - Riduce la dimensione del prompt per modelli locali o
  più piccoli come Unsloth, Ollama e Bionic
- **Notation** - Come l'AI legge e scrive le note delle clip:
  [`barbeat`](/features/midi-notation#bar-beat) (predefinita),
  [`midi-json`](/features/midi-notation#midi-json) o
  [`stark`](/features/midi-notation#stark). Vedi
  [Notazione MIDI](/features/midi-notation) per i punti di forza di ciascuna

L'AI impara la notazione all'inizio di una conversazione, quindi il cambio di
notazione ha pieno effetto in una **nuova conversazione**. Una chat già aperta
nell'interfaccia di chat continua a leggere e scrivere la vecchia notazione. Le
altre app di AI che usano l'impostazione del dispositivo cambiano subito, anche
se all'AI è stata insegnata la vecchia notazione, quindi inizia una nuova
conversazione anche lì.

### Debug {#debug}

Diagnostica. Non serve nell'uso quotidiano.

- **Direct Live API** - Abilita il tool opzionale
  [Direct Live API](/features/tools#ppal-live-api), che dà all'AI accesso
  diretto
  all'[Ableton Live Object Model](https://docs.cycling74.com/apiref/lom/) per
  scripting, debug e per coprire le lacune dei tool specializzati di Producer
  Pal
- **JSON Output** - Mostra il JSON grezzo nelle risposte dei tool
- **Verbose Logs** - Abilita un logging dettagliato nella console di Max
