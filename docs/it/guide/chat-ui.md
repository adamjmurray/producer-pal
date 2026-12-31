---
description:
  "Guida all'interfaccia di chat di Producer Pal, una chat AI per Ableton Live
  nel browser web: cronologia, modalità vocale, subagenti, preset e
  impostazioni."
outline: [2, 3]
sourceHash: "7c9549a3909916f9"
---

# Interfaccia di chat {#chat-ui}

L'interfaccia di chat integrata è una chat nel browser web inclusa in Producer
Pal, senza bisogno di installare altre app.

![Interfaccia di chat](/img/producer-pal-chat.png)

## Per iniziare {#getting-started}

1. Clicca su "Open Chat UI" nella scheda Main
   dell'[interfaccia del dispositivo](/guide/device)
2. Configura il tuo provider AI nelle [Impostazioni](#settings) (si aprono
   automaticamente al primo utilizzo). Finché non lo fai, la chat mostra un
   pulsante "Set up chat" che le riapre, e non puoi inviare messaggi
3. Clicca su "Quick Connect" per connetterti ad Ableton Live

## Barra superiore {#header-bar}

### Sinistra {#left}

<img src="/img/producer-pal-chat-header-left.png" alt="Barra superiore, lato sinistro" width="400"/>

- **Pannello cronologia** - Mostra o nasconde la barra laterale con la
  cronologia delle conversazioni
- **Nuova conversazione** - Inizia una nuova conversazione
- **Stella dei segnalibri** - Fissa la conversazione attiva
- **Logo, titolo e versione** - Mostra un link "update" quando è disponibile una
  versione più recente, e "script update" o "restart Live" quando il
  [Remote Script](/guide/remote-script#updating) va aggiornato o Live va
  riavviato per caricare la versione installata
- **Stato della connessione** - Mostra "Ready" quando è connesso ad Ableton

### Destra {#right}

<img src="/img/producer-pal-chat-header-right.png" alt="Barra superiore, lato destro" width="450"/>

- **Provider e modello** - Clicca per aprire le impostazioni di connessione
- **Numero di tool** - Clicca per aprire le impostazioni dei tool
- **Dimensione del modello** - Mostra la modalità "large model" o "small model"
- **Aiuto (?)** - Link alla documentazione. Nascondilo (qui e nelle
  impostazioni) con **Show help links** nelle [Preferences](#preferences)
- **Contesto** - Apre l'[editor del contesto](/guide/context) in una vista più
  ampia, dove insegni all'AI il tuo progetto (**Project**) e le tue preferenze
  (**Global**), ne personalizzi il prompt di sistema (**Instructions**) e le
  skill (**Skills**), e controlli cosa ricorda di te (**Memory**). Premi il
  pulsante di chiusura (✕) per tornare alla chat
- **Ingranaggio delle impostazioni** - Apre la finestra delle impostazioni

## Cronologia delle conversazioni {#conversation-history}

<img src="/img/producer-pal-chat-history-panel.png" alt="Cronologia delle conversazioni" width="400"/>

Mostra o nascondi il pannello della cronologia con l'icona del pannello nella
barra superiore. Su mobile occupa tutta la larghezza; sugli schermi più grandi
appare come barra laterale.

### Ricerca {#search}

La casella di ricerca filtra l'elenco per titolo, testo dei messaggi e
trascrizioni vocali. Svuotala con la ✕ per tornare all'elenco completo.

### Segnalibri {#bookmarks}

Aggiungi una stella a una conversazione per fissarla nella sezione **Bookmarks**
in cima all'elenco. Le conversazioni nei segnalibri non vengono mai eliminate
automaticamente quando si raggiunge il limite di archiviazione. Puoi attivare o
disattivare il segnalibro dall'icona a stella nella barra superiore o dalla riga
della conversazione.

### Gestire le conversazioni {#managing-conversations}

Ogni conversazione nell'elenco ha dei pulsanti di azione che appaiono al
passaggio del mouse:

- **Rename** - Clicca sull'icona della matita per modificare il titolo
  direttamente (Invio per salvare, Esc per annullare)
- **Export** - Scarica una singola conversazione come file JSON
- **Delete** - Rimuove la conversazione dalla cronologia. Appare un banner
  "Undo" che resta finché non lo chiudi, così un'eliminazione non voluta può
  essere annullata (vengono conservate le ultime dieci, dalla più recente).

Passare a un'altra conversazione o iniziarne una nuova mentre una risposta è
ancora in streaming interrompe quella risposta, quindi Producer Pal prima te lo
chiede. In ogni caso, la risposta parziale resta nella conversazione a cui
appartiene.

Le conversazioni sono salvate nel database integrato del tuo browser web
(IndexedDB), e le impostazioni nel local storage, con le chiavi API
[cifrate](#settings). Questo significa che tutti i tuoi dati si trovano in quel
browser web e in quel profilo utente, quindi non saranno disponibili se cambi
browser web o profilo. Usa [Esportazione e importazione](#export-import) per
spostare le conversazioni tra browser web.

Vengono conservate fino a 200 conversazioni; quando si raggiunge il limite, le
conversazioni più vecchie non nei segnalibri vengono rimosse automaticamente.

### Esportazione e importazione {#export-import}

La barra degli strumenti in cima al pannello della cronologia ha pulsanti per:

- **Export all** - Scaricare tutte le conversazioni in un unico file JSON
- **Import** - Caricare le conversazioni da un file JSON esportato in
  precedenza. Le nuove conversazioni vengono aggiunte e quelle esistenti vengono
  aggiornate se la versione importata è più recente

Un banner di notifica conferma il risultato di ogni operazione.

Una conversazione importata mantiene il prompt di sistema con cui è stata
esportata. Se quel prompt è diverso dal tuo, la conversazione mostra un avviso
con il prompt completo, perché il modello lo seguirà. Importa solo file di cui
ti fidi.

## Conversazioni {#conversations}

![Conversazione](/img/producer-pal-chat-conversation.png)

Durante le conversazioni vedrai:

- **I tuoi messaggi** - Quello che hai scritto
- **Risposte dell'AI** - Risultati e suggerimenti dell'AI
- **Uso dei tool** - Indicatori compressi quando l'AI usa i tool di Producer Pal
- **Ragionamento dell'AI** - Sezioni espandibili che mostrano il processo di
  ragionamento dell'AI (appaiono solo con alcuni modelli AI)

### Pensieri espandibili {#expandable-thoughts}

Alcuni modelli AI producono dei "pensieri". Quando lo fanno, vedrai una sezione
contrassegnata da 💭 con la prima riga del pensiero. Clicca su di essa per
vedere il processo di ragionamento dell'AI:

![Pensieri espandibili](/img/producer-pal-chat-expandable-thoughts.png)

### Modifica, nuovo tentativo e rami {#editing-retrying-branches}

Puoi rivedere una conversazione senza perdere il punto in cui era:

- **Modifica** un messaggio che hai inviato: passaci sopra con il mouse e clicca
  sull'icona della matita, cambia il testo e invia. Clicca sulla ✕ di
  un'immagine allegata per inviare senza di essa, per esempio quando un modello
  che non sa leggere le immagini continua a fallire.
- **Riprova** una risposta dell'AI: clicca sull'icona ↻ per generare una
  risposta diversa.

Entrambe le azioni creano un **ramo** della conversazione: Producer Pal conserva
l'originale e avvia una nuova versione da quel punto in poi, così il percorso da
cui vieni non va mai perso. Quando un turno ha più di una versione, sotto di
esso compaiono le **frecce ‹ n/m ›** (per esempio "2 / 2"): sotto il messaggio
modificato per una modifica, o sotto la risposta per un nuovo tentativo.
Cliccaci sopra per spostarti tra le versioni: la conversazione passa a quel ramo
e scorre fino al punto in cui si è separata.

Tutti i rami di una conversazione condividono una **sola voce** nel
[pannello della cronologia](#conversation-history) (che mostra la versione usata
più di recente), quindi creare rami spesso non ingombrerà la cronologia.

## Inserimento dei messaggi {#message-input}

### Livello di ragionamento {#thinking-toggle}

Il pulsante 🧠 accanto all'area di testo imposta quanto l'AI ragiona prima di
rispondere. Cliccaci sopra per scegliere un livello:

- **Default** - Lascia decidere all'AI
- **Off** - Il minimo ragionamento consentito dal modello
- **Minimal**, **Low**, **Medium**, **High**, **Extra high**, **Max** - Più
  ragionamento, che è più lento e usa più token

Il menu elenca solo i livelli che il modello attuale accetta. Le barre dopo il
cervello indicano il livello; nessuna barra significa Default, e un cervello
grigio significa Off. Se un livello salvato non è tra quelli accettati dal
modello, viene usato quello accettato più vicino. Il pulsante è nascosto per i
modelli senza impostazione di ragionamento. Il provider Custom
(OpenAI-compatible) offre solo Default, Low, Medium e High; qualsiasi altro
livello salvato vale come Default.

Il livello di ragionamento predefinito per le nuove conversazioni si imposta
nelle [impostazioni di Connection](#connection). Il menu nell'area di
inserimento dei messaggi lo sostituisce per i singoli messaggi.

### Area di testo e invio {#text-area-send}

- **Area di testo** - Scrivi il tuo messaggio (Maiusc+Invio per andare a capo)
- **Send / Stop** - Invia il messaggio, o interrompi una risposta in corso
- **📎 Allega immagini** - Allega immagini PNG, JPEG, GIF o WebP (fino a 10 per
  messaggio, 5 MB ciascuna). Le immagini grandi vengono ridotte a 1568 px sul
  lato più lungo prima dell'invio. Puoi anche incollare un'immagine o
  trascinarla sull'area di testo. Le miniature appaiono sopra il campo di
  inserimento, ciascuna con una ✕ per rimuoverla, e un'immagine si può inviare
  anche senza testo.

L'area di testo è un editor markdown, quindi **Tab** e **Maiusc+Tab** aumentano
e riducono il rientro invece di spostare il focus. Per uscirne con la tastiera,
premi **Esc** e poi **Tab**. Esc restituisce Tab alla pagina per un paio di
secondi. **Ctrl+M** rende la cosa permanente: premilo una volta e Tab sposta
sempre il focus, premilo di nuovo per riavere il rientro. Gli stessi tasti
funzionano negli editor del contesto, della memoria e delle skill.

### Coda dei messaggi {#message-queue}

Non devi aspettare che l'AI finisca. Continua a scrivere e a premere **Send**
mentre lavora e i tuoi messaggi si mettono in coda, mostrati come fumetti
sbiaditi alla fine della conversazione. Ognuno ha una **✕** per rimuoverlo prima
che venga inviato.

Quando la risposta in corso finisce, i messaggi in coda vengono inviati insieme
come tuo turno successivo, nell'ordine in cui li hai aggiunti. Mettere in coda
un messaggio può anche interrompere una risposta lunga e piena di chiamate ai
tool, così l'AI arriva prima a quello che hai detto dopo.

Premere **Stop** svuota la coda insieme alla risposta in corso. Se una risposta
fallisce, i messaggi in coda vengono conservati (non persi) e partono con il tuo
invio successivo.

## Subagenti {#subagents}

L'AI può affidare un compito secondario autonomo a un assistente annidato che
lavora nello stesso Live Set. Attivalo con la casella sperimentale **Subagent**
sotto **Advanced** nella [scheda Tools](#tools), e scegli con cosa lavorano gli
assistenti con **Subagent preset** nella [scheda Presets](#presets).

Ogni subagente è numerato e appare come una scheda a sé nella trascrizione.
Espandila per il risultato che ha riportato, ed espandi la scheda al suo interno
per il registro completo del suo lavoro. Quando l'AI delega più compiti
indipendenti insieme, i subagenti lavorano in parallelo.

![Subagenti in parallelo](/img/producer-pal-chat-subagents.png)

A un subagente si può dare altro lavoro in seguito invece di sostituirlo con uno
nuovo. L'AI lo fa da sola quando ha senso. La scheda di quell'esecuzione è
contrassegnata come **resumed** e porta lo stesso numero di subagente, perché è
lo stesso subagente che riprende con tutto ciò che ha già fatto e sa. Chiedere
una modifica al lavoro di un subagente ("la linea di basso del subagente 2 è
troppo piena, sfoltiscila") di solito basta perché l'AI continui con quel
subagente invece di ricominciare da capo.

::: tip Riprendere è l'opzione economica

Un subagente nuovo deve ricevere tutte le istruzioni da zero e rileggere il Live
Set prima di poter iniziare. Riprenderne uno salta tutto questo, quindi il
lavoro successivo sullo stesso materiale costa molto meno.

:::

Premere **Stop** mentre un subagente lavora ne conserva il lavoro. La scheda
indica **stopped** e mantiene il registro del lavoro svolto fin lì, e l'AI può
riprendere quel subagente per finire il compito. Potresti dover dire quale,
perché un'esecuzione interrotta prima di riportare il risultato non comunica
all'AI il suo numero.

Se un provider applica limiti di frequenza a un subagente, la sua scheda mostra
un conto alla rovescia **rate limited** e il subagente riprova da solo invece di
fallire. I subagenti in parallelo condividono quell'attesa: quando uno raggiunge
un limite, gli altri mostrano **waiting** e si fermano con lui, invece di
accumulare altre richieste sul provider.

## Modalità vocale {#voice-mode}

Producer Pal include una modalità vocale sperimentale a mani libere per parlare
con l'AI ad alta voce. È disponibile con due provider, ciascuno dei quali
richiede la propria chiave API:

- **OpenAI**: il modello **GPT Realtime 2.1 (Voice)**, o il più veloce ed
  economico **GPT Realtime 2.1 Mini (Voice)**
- **Google**: il modello **Gemini 4 Live (Voice)**

Per entrare nella modalità vocale, apri le [Impostazioni](#settings), imposta il
**Provider** e seleziona il modello vocale di quel provider. Il campo di
scrittura della chat viene sostituito dai controlli vocali descritti sotto. Vedi
le [impostazioni della voce](#voice) per le opzioni di voce, volume, rilevamento
del turno e (solo OpenAI) velocità.

> La voce funziona in Chrome e negli altri browser web basati su Chromium come
> Edge (Edge non è testato ma probabilmente va bene). Firefox non supporta il
> trasporto vocale di OpenAI, ma il modello vocale di Google (Gemini) funziona
> in Firefox.

<img src="/img/producer-pal-chat-voice-mode.png" alt="Modalità vocale" width="500"/>

### Parlare con l'AI {#talking-with-the-ai}

La barra dei controlli in fondo alla schermata vocale funziona come il campo di
scrittura della chat, ma per il parlato:

- **Talk / Stop** - Il primo clic si connette ad Ableton e apre il microfono;
  **Stop** termina la sessione. Le modifiche alle
  [impostazioni della voce](#voice) si applicano al successivo Stop → Talk.
- **Indicatore di stato** - Un punto colorato e un'etichetta mostrano lo stato
  attuale:
  - **Listening, go ahead** (verde) - La sessione è attiva e il microfono è
    aperto; inizia a parlare.
  - **Thinking, wait** (giallo) - Il modello sta preparando una risposta.
  - **Assistant speaking, wait** (ambra) - L'assistente sta parlando.
  - Più **Connecting…**, **Muted**, **Idle** ed **Error** per gli altri stati.
- **Mute / Unmute** - Appare quando sei connesso e in ascolto. Silenzia il
  microfono senza terminare la sessione.
- **Interrupt** - Appare mentre l'assistente ragiona o parla. Interrompe la
  risposta in corso così puoi prendere la parola (la trascrizione fin lì viene
  conservata). Per interrompere semplicemente parlando, attiva il
  [barge-in](#voice-settings).
- **Etichetta della voce** - Mostra la voce attiva. Diventa ambra quando cambi
  la voce nelle impostazioni durante una sessione, per ricordarti che la
  modifica si applica al successivo Stop → Talk.
- **Livello di ragionamento** - Lo stesso menu di ragionamento per sessione
  della chat. Solo OpenAI: il modello vocale di Gemini non ha un'impostazione di
  ragionamento, quindi il menu è nascosto.

### Trascrizione {#transcript}

Sopra i controlli appare una trascrizione in tempo reale, con lo stesso stile di
una conversazione in chat. È di sola lettura: i turni parlati passati non si
possono modificare né riprovare, perché l'audio non viene conservato. Le
conversazioni vocali vengono salvate nella [cronologia](#conversation-history)
insieme a quelle in chat, così puoi riguardarle in seguito.

### Limiti di frequenza {#rate-limits}

Se OpenAI applica limiti di frequenza al tuo account durante una sessione, un
banner di errore mostra un conto alla rovescia e riprova da solo quando finisce.
Dopo cinque tentativi di fila si ferma, e puoi cliccare su **Retry now** per
riprovare.

::: tip Raggiungi i limiti di frequenza?

Le sessioni vocali reinviano al modello l'intero contesto della conversazione a
ogni turno, comprese le skill e le definizioni dei tool di Producer Pal, quindi
una sessione con molto contesto può raggiungere prima i limiti di frequenza. Se
li raggiungi, prova ad attivare la [**Small model mode**](#connection): carica
un insieme compatto di skill e accorcia le descrizioni dei tool, riducendo di
molto ciò che viene inviato a ogni turno. Il compromesso è che si tratta di
un'impostazione globale (vale anche per la chat testuale) e riduce alcuni
dettagli dei tool, quindi lasciala disattivata se non ti serve.

:::

## Impostazioni {#settings}

Le impostazioni si aprono in una finestra sovrapposta. Clicca su **Close** (o
**Cancel**), premi Esc o clicca all'esterno per chiuderla (se ci sono modifiche
non salvate, la finestra vibra per ricordarti di salvare o annullare). Puoi
chiudere le impostazioni prima di configurare la chat, per esempio dopo aver
usato solo la scheda **Installation**. La chat è configurata quando salvi con
una chiave API (o un provider locale, o un endpoint personalizzato con un URL).

Le impostazioni sono salvate nel tuo browser web, così non devi ripetere la
configurazione ogni volta. Le chiavi API sono cifrate quando vengono salvate,
quindi non restano mai in chiaro nel local storage, ma questo non sostituisce la
protezione a livello di sistema operativo, perché qualsiasi codice in esecuzione
nel tuo browser web può comunque decifrarle. Se la cosa ti preoccupa, usa un
browser web in modalità privata o cancella le impostazioni dopo l'uso.

Quando una conversazione attiva è stata avviata con un modello o un provider
diverso da quelli predefiniti attuali, appare un avviso che indica che le
modifiche si applicano solo alle nuove conversazioni.

Per maggiori informazioni su come configurare i singoli provider AI, vedi la
[guida all'installazione dell'AI con l'interfaccia di chat](/installation/chat-ui).

### Connection {#connection}

La scheda Connection è dove scegli e configuri il tuo provider AI e il modello:

<img src="/img/producer-pal-chat-settings-connection.png" alt="Impostazioni di Connection" width="500"/>

- **Provider** - Scegli tra Google, Mistral, OpenAI, Anthropic, Unsloth
  (locale), Ollama (locale), Bionic / LM Studio (locale), OpenRouter, Vercel AI
  Gateway o Custom (OpenAI-compatible)
- **API Key** - La tua chiave API (per i provider cloud)
- **Test Connection** - Verifica che le impostazioni del provider funzionino
  prima di salvare
- **Model** - Seleziona un modello o inserisci il nome di un modello
  personalizzato
- **Thinking** - Livello di ragionamento predefinito per le nuove conversazioni.
  Elenca i livelli accettati dal modello selezionato. Si può anche sostituire
  per singolo messaggio con il menu di ragionamento nell'area di inserimento dei
  messaggi
- **Small model mode** - Riduce le descrizioni dei tool per risparmiare contesto
  con i modelli locali. Consigliata quando usi Unsloth, Ollama o Bionic. Su un
  telefono o un altro computer, vale solo per quel browser web
  ([accesso remoto](/installation/remote-access))

#### Impostazioni dell'AI locale (Unsloth, Ollama, Bionic) {#local-ai-settings-ollama-bionic}

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Impostazioni di Ollama" width="500"/>

Usa **Test Connection** per verificare che il server del tuo modello locale sia
in esecuzione e raggiungibile all'URL configurato.

I modelli locali hanno un URL configurabile. Solo Unsloth richiede una chiave
API: creane una in Unsloth sotto **Settings** &rarr; **API & Deploy**.

- **URL** - Indirizzo del server (predefinito: `http://localhost:8888` per
  Unsloth, `http://localhost:11434` per Ollama, `http://localhost:1234` per
  Bionic)
- **Model** - Scegli tra i modelli che il server ha scaricato (quelli caricati
  sono contrassegnati), oppure scegli **Other...** per scrivere un nome. Se il
  server non è raggiungibile, Ollama mostra un elenco di modelli suggeriti (con
  **Other...**) e Bionic mostra una casella in cui scrivere il nome. Bionic
  elenca ogni modello una sola volta, con la sua quantizzazione, per esempio
  Q4_K_M, e quante varianti hai scaricato. Si carica solo la variante
  selezionata in Bionic; cambia variante lì. L'elenco di Unsloth richiede prima
  la chiave API
- **Context size (tokens)** (Ollama e Bionic) - Quanta conversazione il modello
  riesce a contenere. Scrivi una dimensione e clicca su **Apply**; lascia vuoto
  per usare la dimensione del server. Sotto la casella sono indicati il massimo
  del modello e la dimensione con cui è caricato. Una dimensione oltre il
  massimo viene rifiutata. L'applicazione funziona così:
  - **Bionic / LM Studio**: carica il modello con quella dimensione, dopo
    avertelo chiesto. Se il modello è caricato con una dimensione diversa, viene
    ricaricato, e ne risente qualsiasi altra cosa lo stia usando. Se risulta non
    caricato, controlla l'app prima di accettare: l'elenco può essere sbagliato,
    e caricare di nuovo il modello può avviarne una seconda copia che usa più
    memoria. Durante il caricamento viene mostrato l'avanzamento, e se fallisce
    (per esempio per memoria insufficiente) viene mostrato l'errore di LM
    Studio.
  - **Ollama**: crea una copia del modello con quella dimensione (con un nome
    come `qwen3-ctx32768:30b`, che condivide i file del modello; non viene
    scaricato nulla). Dopo che hai cliccato su **Save**, le nuove conversazioni
    usano la copia. Ollama ignora una dimensione inviata con la chat, quindi una
    copia è l'unico modo.

  La dimensione viene salvata per ogni modello insieme alle altre impostazioni
  (**Save**). Una conversazione aperta mantiene la copia di Ollama con cui è
  iniziata; una nuova dimensione si applica alle nuove conversazioni. La
  dimensione di LM Studio è sul server, quindi un ricaricamento influisce anche
  sulle conversazioni aperte.

Il valore predefinito è quasi sempre giusto. Cambialo se:

- Hai modificato la porta nella tua app di AI locale
- Stai eseguendo l'app di AI locale su un altro computer della tua rete locale
  (o in qualunque punto di Internet). Così un altro computer può occuparsi
  dell'elaborazione del modello linguistico, che richiede molte risorse, mentre
  il tuo computer principale si concentra su Ableton Live. Sostituisci
  `localhost` con l'indirizzo di rete dell'altro computer (ad es.
  `http://192.168.1.100:11434`). Questo non funziona con Unsloth, che rifiuta le
  chiamate dall'interfaccia di chat a meno che Unsloth non giri sullo stesso
  computer di Live.

Mantieni il valore predefinito per chattare da un telefono o da un altro
computer con l'AI locale sul computer di Live: Producer Pal fa passare la chat
(vedi
[Accesso remoto](/installation/remote-access#chat-from-a-phone-or-another-computer)).
Fa passare solo ciò che serve alla chat: chattare, elencare i modelli e
impostare una dimensione del contesto (per Ollama, solo una copia di un modello
che hai già scaricato). Il download e l'eliminazione dei modelli non passano
mai. Mentre Remote Control o un tunnel web sono attivi, chiunque possa
raggiungere Producer Pal può anche caricare e scaricare dalla memoria i modelli
di Bionic / LM Studio (mai scaricarli dalla rete né eliminarli).

#### Voce {#voice}

Non c'è una scheda Voice separata. Seleziona un modello vocale in questa scheda
**Connection** (**GPT Realtime 2.1 (Voice)** o **GPT Realtime 2.1 Mini (Voice)**
per OpenAI, **Gemini 4 Live (Voice)** per Google) e sotto compaiono un menu a
tendina **Voice**, un menu a tendina **Language** e una sezione comprimibile
**Voice Settings**. Vedi [Modalità vocale](#voice-mode) per sapere cosa fa.

<img src="/img/producer-pal-chat-settings-voice.png" alt="Impostazioni della voce" width="500"/>

- **Voice** - La voce parlata usata dall'assistente; le scelte dipendono dal
  provider. OpenAI offre Marin, Cedar, Alloy e altre (Marin e Cedar sono
  consigliate per la migliore qualità audio); Google offre Puck, Charon, Kore e
  altre. La voce si blocca quando una sessione inizia a parlare, quindi
  cambiarla ha effetto dalla sessione successiva (Stop, poi Talk).
- **Language** - La lingua in cui viene detto all'assistente di parlare
  (predefinita: inglese). Una modifica si applica dalla sessione successiva.

##### Voice Settings {#voice-settings}

La sezione espandibile **Voice Settings** raggruppa le opzioni di riproduzione e
di rilevamento del turno. Ogni cursore ha un link **Reset** per ripristinare il
valore predefinito. Le modifiche si applicano dalla sessione successiva (Stop,
poi Talk), tranne **Volume**, che ha effetto subito.

Entrambi i provider offrono volume, rilevamento del turno e barge-in. I
controlli del rilevamento del turno sono diversi perché ogni provider espone i
propri parametri di rilevamento dell'attività vocale (VAD). **Speed** è solo per
OpenAI (la Gemini Live API non ha un'impostazione per la velocità di
riproduzione).

- **Volume** - Il volume in uscita della voce dell'assistente (0-125%,
  predefinito 100%). Va oltre il 100% così puoi far sentire l'assistente sopra
  una riproduzione ad alto volume. Si regola dal vivo durante una sessione, così
  puoi bilanciare l'assistente con la musica che esce da Ableton senza toccare
  il mixer di Live.
- **Speed** _(solo OpenAI)_ - La velocità di riproduzione della voce
  dell'assistente (0.5×-1.5×, predefinita 1.0×).
- **Turn detection** - Come il modello decide che hai finito di parlare, tramite
  il rilevamento dell'attività vocale, o "VAD". I controlli variano in base al
  provider:
  - **OpenAI** sceglie una modalità VAD:
    - **Server VAD (volume-based)** - Rileva la fine del tuo turno dal volume
      dell'audio. Aggiunge **Threshold** (volume di attivazione, 0-1; un valore
      più alto ignora gli ingressi più bassi) e **Pause** (quanto aspettare dopo
      che smetti di parlare).
    - **Semantic VAD (model-based)** - È il modello a decidere quando hai finito
      un pensiero. Aggiunge **Eagerness** (Auto, Low, Medium o High).
  - **Google (Gemini)** espone direttamente sensibilità e tempi:
    - **Start-of-speech / End-of-speech sensitivity** - High (rileva più
      facilmente) o Low.
    - **Silence** - Quanto aspettare (in ms) dopo che smetti di parlare prima di
      chiudere il tuo turno.
    - **Prefix padding** - Quanto audio (in ms) conservare prima dell'inizio del
      parlato rilevato.
- **Enable barge-in** - Se attivo, parlare interrompe l'assistente mentre sta
  ancora parlando. **Disattivato per impostazione predefinita con OpenAI, attivo
  per impostazione predefinita con Gemini.** Usa le cuffie; senza, la voce
  stessa dell'assistente può causare interruzioni. Con l'opzione disattivata, il
  microfono resta silenziato finché l'assistente non ha davvero finito di
  parlare, non solo di generare. Tra le due cose passano alcuni secondi, ed è
  proprio in quel momento finale che le persone gli parlano sopra.

### Presets {#presets}

Un preset è un insieme di un'intera configurazione della chat, con un nome e
attivabile con un clic: **provider**, **modello**, livello di **ragionamento**,
**small model mode**, **insieme di tool attivi** e **notazione**. Poiché un
preset riguarda sia la scheda Connection sia la scheda Tools, ha una scheda
tutta sua.

<img src="/img/producer-pal-chat-settings-presets.png" alt="Preset" width="500"/>

I pulsanti dei preset salvano nel momento in cui li clicchi. A differenza di
tutto il resto di questa finestra, non aspettano il pulsante **Save** in basso.

- Menu a tendina **Preset** - Seleziona un preset salvato per caricare nel
  modulo tutta la sua configurazione. Non ha effetto finché non clicchi su
  **Save** nelle impostazioni, così puoi prima controllarlo o ritoccarlo.
- **New…** - Salva le impostazioni attuali come nuovo preset con un nome.
  Inserisci il nome e clicca su **Create preset**. Puoi aggiungere una
  **Description** facoltativa per annotare a cosa serve (ad es. "worker
  economico per modifiche in blocco"). Mentre questo modulo è aperto la finestra
  non si chiude: il pulsante **Save** in basso è disattivato, e cliccare
  all'esterno o premere <kbd>Esc</kbd> fa vibrare la finestra invece di
  chiuderla. Clicca su **Cancel** per scartare la bozza.
- **Update** / **Delete** - Sovrascrive o rimuove il preset selezionato. Appare
  una nota quando il modulo si è discostato dal preset selezionato. La
  **Description** di un preset selezionato si salva mentre scrivi, senza bisogno
  di **Update**, così correggere una parola non salva di nuovo le tue
  impostazioni.
- **Subagent preset** - Scegli con quale configurazione lavora un subagente
  quando il tool sperimentale **Subagent** è attivo (nella scheda Tools).
  Lascialo su **Inherit current settings** e ogni subagente copia la
  configurazione attuale della tua chat. Se invece scegli un preset, ogni
  subagente usa **modello**, **ragionamento**, **small model mode**, **insieme
  di tool** e **notazione** di quel preset, così puoi abbinare un pianificatore
  potente a worker uniformi e più economici, o mandare un subagente che parla
  Stark a lavorare sulla batteria mentre la tua chat resta su bar|beat. (Un
  preset che non ha mai salvato un insieme di tool o una notazione mantiene
  quelli della conversazione attuale.) I subagenti non possono mai avviare
  propri subagenti, qualunque cosa attivi l'insieme di tool di un preset.

Configura il modello e l'inferenza nella scheda **Connection** e l'insieme di
tool e la notazione nella scheda **Tools**, poi vieni qui per salvarli insieme.
Le chiavi API (conservate per provider) e le preferenze di aspetto non fanno mai
parte di un preset. Un preset _indica_ soltanto quale provider usare e ne ricava
la chiave dalle impostazioni salvate.

::: warning Caricare un preset può cambiare la notazione del dispositivo

A differenza del resto di un preset, la notazione si trova anche sul
dispositivo. Caricare un preset che ne contiene una e salvare cambia la
notazione predefinita anche per i client MCP e per il pannello Setup del
dispositivo, come impostarla direttamente nella scheda Tools (tranne su un
telefono o un altro computer, dove vale solo per quel browser web). Le
conversazioni già aperte non cambiano, e ognuna mantiene la notazione con cui è
iniziata; un preset usato come **Subagent preset** applica la sua notazione solo
al proprio worker, mai al dispositivo.

:::

### Tools {#tools}

La scheda Tools controlla quali tool può chiamare l'AI dell'interfaccia di chat.
Con un modello cloud puoi lasciare tutto attivo. Con un modello locale (Unsloth,
Ollama o Bionic), attiva solo i tool che ti servono, perché il risparmio di
contesto conta.

Disattivare un tool elimina anche la parte delle
[skill di Producer Pal](/guide/customizing-skills) che lo insegna. Disattiva la
ricerca nella libreria e all'AI non viene più spiegato come cercare in una
libreria che non può raggiungere. Il risparmio è quindi più grande dello schema
del tool stesso, e non devi ridurre le skill a mano per adattarle ai tuoi tool.

Il conteggio nella barra superiore è su tutti i 24 tool, quindi in partenza
indica **22/24**: i due sperimentali (**Live API** e **Subagent**, entrambi
sotto **Advanced**) sono disattivati finché non li attivi. Il denominatore resta
fisso quando cambiano, quindi la frazione indica sempre quanta parte
dell'insieme completo stai usando.

Come per la notazione più sotto, ogni conversazione è legata all'insieme di tool
con cui è stata eseguita, quindi una modifica qui ha effetto in una **nuova
conversazione**. Disattivare un tool non lo toglie a una chat che lo sta già
chiamando, e riaprire una vecchia conversazione riporta i tool con cui era stata
eseguita invece della selezione di oggi. Una trascrizione piena di chiamate
riuscite a un tool è di per sé un'istruzione a continuare a chiamarlo.

Quando la tua selezione attuale è cambiata rispetto a quella della conversazione
aperta, il conteggio dei tool nella barra superiore diventa ambra (passaci sopra
con il mouse per vedere il conteggio bloccato della conversazione e qual è ora
il valore predefinito), e la finestra delle impostazioni indica quali
impostazioni specifiche della conversazione sono in uso. Le conversazioni
salvate prima della 2.1.0 non hanno un insieme di tool bloccato e si
riconnettono con la selezione attuale.

Consulta [la pagina delle funzioni](/features) per maggiori informazioni su cosa
fa ogni tool.

<img src="/img/producer-pal-chat-settings-tools.png" alt="Impostazioni di Tools" width="500"/>

La casella **Context** sotto **Core** controlla il tool Context, che l'AI usa
per _modificare_ il tuo [contesto e la memoria](/guide/context) e per caricare
una voce della memoria che vuole leggere per intero. Disattivala per impedire
all'AI di modificarli. Il contesto del progetto, il contesto globale e l'indice
della memoria vengono comunque allegati quando l'AI si connette, quindi per
impedirle di leggere un livello, svuota quel livello. **Edit Context** sotto la
casella apre l'editor del contesto.

La casella sperimentale **Subagent** sotto **Advanced** permette all'AI di
delegare lavoro ad assistenti annidati. Vedi [Subagenti](#subagents).

La casella **Live API** sotto **Advanced** si comporta in modo diverso dagli
altri interruttori. Gli altri filtrano solo quali tool vede l'AI
dell'interfaccia di chat, mentre questa rispecchia l'interruttore **Direct Live
API** nella scheda Setup del dispositivo, quindi attivarla qui attiva il tool
anche a livello del dispositivo (lo vedranno anche i client MCP e
l'[API REST](/guide/rest-api)). È disattivata per impostazione predefinita; vedi
[Direct Live API](/features/tools#ppal-live-api) per il motivo. Resta comunque
legata alla conversazione come il resto dell'insieme di tool, quindi cambiare
l'impostazione del dispositivo non aggiunge né rimuove il tool durante una chat.
Su un telefono o un altro computer è di sola lettura: cambiala sul computer di
Live.

**Send sample audio to MCP clients**, sotto i gruppi di tool, permette ad altre
app AI di chiedere il file sorgente di una clip audio. È disattivata per
impostazione predefinita e viene salvata sul computer di Live, ed è la stessa
impostazione di **Sample Audio** nella scheda Setup del dispositivo. Su un
telefono o un altro computer è di sola lettura: cambiala sul computer di Live.
Non ha alcun effetto per l'AI dell'interfaccia di chat, che non può ascoltare
l'audio. Per ora si sa che poche app e pochi modelli la capiscono: vedi
[Sample audio](/features/tools#sample-audio).

Il menu a tendina **Notation**, in fondo al gruppo **Clip**, sceglie come l'AI
legge e scrive le note delle clip:
**[bar|beat](/features/midi-notation#bar-beat)** (predefinita),
**[MIDI JSON](/features/midi-notation#midi-json)** o
**[Stark](/features/midi-notation#stark)** (una notazione letterale e
reversibile, con sigle degli accordi, adatta ai modelli piccoli o locali). Vedi
[Notazione MIDI](/features/midi-notation) per i compromessi. Come l'interruttore
Live API, rispecchia il pannello Setup del dispositivo, quindi cambiarla qui
cambia anche il valore predefinito per i client MCP e
l'[API REST](/guide/rest-api). Su un telefono o un altro computer parte dalla
notazione del dispositivo, ma una modifica vale solo per quel browser web.

Ogni conversazione in chat blocca la notazione con cui è iniziata, quindi il
cambio ha effetto in una **nuova conversazione**. Una chat aperta continua a
leggere e scrivere nella notazione usata fin dall'inizio, e riaprire una vecchia
conversazione la riprende nella notazione in cui sono state scritte le sue note.
All'AI non viene mai insegnata una notazione per poi consegnarle note in
un'altra.

### Installation {#installation}

La scheda Installation mette i file di Producer Pal nella tua Libreria Utente di
Live. Entrambe le schede usano l'unico percorso della Libreria Utente indicato
in cima alla scheda.

- **Max for Live device:** copia il dispositivo Producer Pal che hai caricato
  nella tua Libreria Utente, così ogni Live Set può trovarlo. Il dispositivo
  mostra un pulsante **Finish installation…** finché non è lì (e finché il
  Remote Script e i dispositivi complementari non sono aggiornati); il pulsante
  apre questa scheda. Un dispositivo di sviluppo (non congelato) non può essere
  copiato, ma può installare i dispositivi complementari. Un Live Set ricorda il
  file da cui è stato caricato un dispositivo, quindi un dispositivo caricato
  dalla cartella Download resta legato a quel file. Quando il Remote Script è in
  esecuzione e la tua Libreria Utente ha una copia della stessa versione o più
  recente, **Swap** sostituisce con essa il dispositivo nel tuo Set. La
  connessione con l'AI si interrompe per un momento mentre il nuovo dispositivo
  si avvia. Salva poi il tuo Live Set, così continua a usare la copia nella
  Libreria Utente. La scheda indica anche se i dispositivi complementari (i due
  [dispositivi contenitori per i plug-in](/guide/plugins), l'adattatore MPE e il
  [PPal Listener](/features/tools#ppal-read-track)) sono nella tua Libreria
  Utente, e li installa insieme al dispositivo.
- **Control Surface remote script:** installa il
  [Remote Script](/guide/remote-script) di Producer Pal, che aggiunge
  l'automazione delle clip, annulla e ripeti, e il caricamento di plug-in,
  dispositivi Max for Live e preset. Mostra se lo script è installato e se Live
  lo sta eseguendo, e propone un aggiornamento quando la tua versione di
  Producer Pal ne ha uno più recente. Lo segnala anche la barra superiore, così
  puoi accorgertene senza aprire le impostazioni.

L'installazione e **Swap** funzionano solo quando l'interfaccia di chat è aperta
su `localhost` o sull'indirizzo IP di questo computer (per esempio da un altro
computer della tua rete, con **Remote Control** attivo). Tramite il nome di
dominio di un tunnel web, la scheda mostra lo stato ma si rifiuta di installare,
così un altro sito web non può installare file sul tuo computer.

<img src="/img/producer-pal-chat-settings-remote-script-running.png" alt="Scheda Installation" width="500"/>

Vedi la [guida al Remote Script](/guide/remote-script) per installarlo e
attivarlo.

Due caselle sotto **Options**, in fondo alla scheda, controllano gli avvisi sul
dispositivo:

- **Warn when installation is incomplete** - Attiva per impostazione
  predefinita. Il dispositivo mostra **Finish installation…** quando la sua
  copia nella Libreria Utente, il Remote Script o un dispositivo complementare
  mancano o non sono aggiornati. Lascia il posto all'avviso **Update
  available**, che si trova nello stesso punto. Disattivala e il dispositivo non
  lo mostra mai.
- **Automatically check for new versions** - Attiva per impostazione
  predefinita. Producer Pal chiede a GitHub, una volta per ogni caricamento del
  dispositivo, se esiste una versione più recente, e in quel caso mostra un link
  `(update)` accanto al numero di versione. Disattivala e non contatta mai
  GitHub.

Entrambe le caselle si applicano subito (senza Save) e valgono per tutto il
computer: sono salvate in `~/.producer-pal/settings.json` e governano anche gli
avvisi del dispositivo stesso. La `×` accanto al link `(update)` chiude l'avviso
per quella versione in entrambi i posti; una versione successiva lo fa
ricomparire. Lo stesso file contiene i [timeout dei tool](/guide/timeouts), che
modifichi a mano.

Sotto **Remote Control**, **Allow other computers to connect** è la stessa
impostazione dell'interruttore **Remote Control** sul dispositivo (vedi la
[guida al dispositivo](/guide/device#setup-tab)). Si applica subito e mostra
quello che riporta il server, e recepisce una modifica fatta sul dispositivo
quando torni sulla finestra. È disattivata per impostazione predefinita, e
quando è attiva chiunque sulla tua rete può controllare Live, senza password.
Per attivarla, apri l'interfaccia di chat su `localhost` sul computer di Live:
si rifiuta di attivarla da altri telefoni e computer della tua rete, da tunnel
web e da altri siti web. Disattivarla da un altro telefono o computer interrompe
la sua stessa connessione.

### Preferences {#preferences}

La scheda Preferences controlla le preferenze visive e la gestione delle
conversazioni:

<img src="/img/producer-pal-chat-settings-preferences.png" alt="Impostazioni di Preferences" width="500"/>

- **Theme** - Light, Dark o System (segue la preferenza del sistema operativo)
- **Show message timestamps** - Mostra data e ora accanto a ogni messaggio
- **Show help links** - Mostra o nasconde i pulsanti di aiuto della
  documentazione (?) nella barra superiore e nelle impostazioni
- **Show message token usage** - Mostra il conteggio dei token dopo ogni
  risposta dell'AI (vedi [Utilizzo dei token](#token-usage) più sotto)
- **Tool steps per turn** - Quanto lavoro con i tool può fare un turno prima di
  fermarsi e restituire il controllo (5-100, predefinito 25). Aumentalo se i
  compiti di arrangiamento lunghi continuano a fermarsi a metà; diminuiscilo per
  tenere più a freno un modello che gira a vuoto. I subagenti hanno lo stesso
  limite per il proprio lavoro. Una modifica si applica alle nuove
  conversazioni; quella aperta mantiene il limite con cui è iniziata.
- **Cleanup Conversations** - Elimina conversazioni in blocco:
  - **Delete unstarred** - Rimuove tutte le conversazioni non nei segnalibri
  - **Delete all** - Rimuove tutte le conversazioni

Entrambe le azioni di eliminazione chiedono conferma e non si possono annullare.

## Utilizzo dei token {#token-usage}

I [token](https://en.wikipedia.org/wiki/Large_language_model#Tokenization) sono
le unità con cui i modelli AI elaborano il testo, in media circa ¾ di parola.
Determinano i costi delle API e i limiti di contesto.

Quando "Show message token usage" è attiva nelle [Preferences](#preferences),
ogni risposta dell'AI mostra un riepilogo dei token:

```
tokens: INPUT (NEW new) (CACHED cached) → OUTPUT (REASONING reasoning) · SPEED tok/s · TIME to first token
```

- **Input** - Token in ingresso totali per questo passaggio. I token in ingresso
  si accumulano tra i messaggi perché ogni richiesta include l'intera cronologia
  della conversazione
- **New** - Quanti token in ingresso sono contenuto nuovo rispetto al passaggio
  precedente (omesso nel primo messaggio)
- **Cached** - Quanti token in ingresso sono stati letti dalla cache del
  provider (mostrato solo se diverso da zero)
- **Output** - Token generati dall'AI
- **Reasoning** - Token spesi per il ragionamento, che sono una parte del
  conteggio dei token in uscita (mostrato solo se diverso da zero)
- **Speed** e **time to first token** - Token in uscita al secondo, e quanto
  tempo ha impiegato ad arrivare il primo output. Ciascuno viene omesso quando
  non si può misurare
- **Context** (solo Unsloth, Ollama e Bionic) - Quanto è piena la finestra di
  contesto del modello dopo questo passaggio (ingresso più uscita). Diventa
  ambra al 70% e rossa al 90%. Un server locale può eliminare silenziosamente i
  messaggi più vecchi quando la finestra si riempie, e questo può far perdere il
  filo al modello. Quando sembra che sia successo, o la finestra è quasi piena,
  un avviso suggerisce di compattare la conversazione (🗜). Per ottenere un
  errore invece di messaggi eliminati in Bionic / LM Studio, imposta **Context
  Overflow** su **Stop at Limit** (vedi i
  [consigli sui modelli locali](/installation/local-ai#tips))

Sugli schermi più larghi, la barra laterale della cronologia mostra anche i
totali dei token per conversazione nel formato
`tokens: INPUT (CACHED cached) → OUTPUT`, che rappresentano l'utilizzo
cumulativo sull'intera conversazione. La parte in cache viene omessa quando è
zero.
