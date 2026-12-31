---
title: Contesto e memoria
description:
  Insegna a Producer Pal il tuo progetto e i tuoi gusti. Come funzionano il
  contesto del progetto, il contesto globale e la memoria, e come modificarli.
sourceHash: "0c9aa0dc90f9e887"
---

# Contesto e memoria {#context-memory}

Producer Pal ricorda cose sulla tua musica e su di te in tre livelli, ciascuno
disponibile in ogni conversazione:

| Livello                   | Risponde a                          | Dove si trova                                                         |
| ------------------------- | ----------------------------------- | --------------------------------------------------------------------- |
| **Contesto del progetto** | Che cos'è _questo_ Live Set?        | Nel dispositivo Max for Live di questo progetto; viaggia con il Set   |
| **Contesto globale**      | Che cosa vuoi sempre?               | Sul tuo computer, in `~/.producer-pal/context.md`                     |
| **Memoria**               | Che cosa ha imparato l'AI su di te? | Sul tuo computer, un file per ogni fatto in `~/.producer-pal/memory/` |

`~` è la tua cartella home, quindi `~/.producer-pal` è:

- **macOS**: `/Users/you/.producer-pal`
- **Windows**: `C:\Users\you\.producer-pal`

Quella cartella contiene i file di ogni livello, quindi puoi aprirla per
modificarli o farne un backup direttamente.

Il contesto del progetto e quello globale li scrivi tu a mano. La memoria è il
taccuino dell'AI: registra fatti mentre lavori, e tu puoi modificarli. L'AI può
modificare tutti e tre i livelli con il
[tool Context](/features/tools#ppal-context).

Tutti e tre arrivano a ogni client (l'[interfaccia di chat](/guide/chat-ui)
integrata, i client MCP esterni come Claude Desktop e
l'[API REST](/guide/rest-api)) perché viaggiano insieme al risultato di
`ppal-connect`, qualunque sia la strada da cui è stato chiamato.

## L'editor del contesto {#the-context-editor}

L'editor ha una scheda per ogni livello, più due schede per personalizzare il
prompt dell'AI. Lo apri da:

- Il pulsante **Context** nell'intestazione
  dell'[interfaccia di chat](/guide/chat-ui)
- Il pulsante **Open Editor** nella [scheda Context](/guide/device#context-tab)
  del dispositivo
- Il link **Edit Context** accanto al tool Context nelle impostazioni Tools
  dell'interfaccia di chat

Tutte le schede hanno la stessa cornice: le modifiche si **salvano in
automatico** mentre scrivi (l'intestazione mostra "Saved"), un indicatore di
dimensione mostra il numero di caratteri e il costo approssimativo in token, e i
pulsanti di importazione (⬆) ed esportazione (⬇) leggono e scrivono file
markdown. Puoi anche trascinare un file `.md` sull'editor. L'AI e l'editor
restano sincronizzati: se l'AI scrive mentre hai una scheda aperta, un banner ti
propone di ricaricare.

## Project {#project}

<img src="/img/producer-pal-context-project.png" alt="Scheda Project" width="700"/>

Note sul Live Set su cui stai lavorando: genere e tempo, come è organizzato
l'arrangiamento, quale traccia fa cosa e le regole che vuoi siano rispettate.

Il contesto del progetto è salvato nel dispositivo Producer Pal di questo
progetto, quindi viaggia con il Live Set. È anche copiato in un file nella
cartella del tuo Live Project, così sopravvive se elimini o aggiorni il
dispositivo. È lo stesso testo della [scheda Context](/guide/device#context-tab)
del dispositivo; il dispositivo lo mostra in un riquadro piccolo, l'editor gli
dà spazio.

Quella copia è un file `Producer Pal Project Context.md` (un unico file,
condiviso da tutti i Set nella cartella), ripristinato la prima volta che l'AI
usa un tool su un nuovo dispositivo. È un backup, non la fonte principale: di
solito non lo tocchi mai, e puoi eliminarlo senza problemi. (A differenza dei
due livelli qui sotto, è l'unico file di contesto che sta con il tuo progetto
invece che in `~/.producer-pal`.) Vedi
[quando un aggiornamento può ancora farlo perdere](/support/known-issues#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices).

Tienilo sul progetto, non su di te. "La cassa resta dritta in quattro" va qui;
"Lavoro sempre in La minore" va in Global.

## Global {#global}

<img src="/img/producer-pal-context-global.png" alt="Scheda Global" width="700"/>

Note che valgono per tutto quello che crei: i generi e i tempi in cui lavori, le
tue abitudini di produzione, le convenzioni che vuoi che l'AI rispetti e le cose
che non vuoi mai che faccia.

Il contesto globale è salvato sul tuo computer, quindi ti segue da un progetto
all'altro e un nuovo Live Set parte con le tue preferenze già pronte.

::: tip L'AI non può sostituire nessuno dei due livelli con la sola sua modifica

Quando l'AI modifica il contesto Project o Global riscrive l'intero documento,
quindi un modello che invia solo il suo nuovo fatto sostituirebbe tutto il resto
con quello. Producer Pal scarta una scrittura che non conserva nulla di ciò che
c'è già e dice all'AI di inviare di nuovo il contenuto esistente insieme alla
sua aggiunta. È una protezione contro la sostituzione totale, non un controllo
di fusione: una scrittura che conserva alcune delle tue note e scarta le altre
passa comunque. Svuotare un livello di proposito funziona ancora, dall'editor o
chiedendo all'AI di cancellarlo.

:::

## Instructions {#instructions}

<img src="/img/producer-pal-context-instructions.png" alt="Scheda Instructions" width="700"/>

Il prompt di sistema dell'interfaccia di chat integrata. Ha un valore
predefinito (mostrato nell'editor, con la sua dimensione) che dice all'AI di
comportarsi da assistente alla composizione musicale e di usare i suoi tool
invece di chiederti dettagli che potrebbe cercare da sola.

Basta iniziare a scrivere per renderlo tuo: la prima modifica crea dal
predefinito una tua copia modificabile, e il pulsante cestino ripristina il
predefinito. Lo usa solo l'interfaccia di chat integrata. Le app esterne come
Claude Desktop o Claude Code usano il proprio prompt di sistema.

::: warning Sostituisce, non aggiunge

Le istruzioni personalizzate sostituiscono completamente quelle predefinite. Se
vuoi che l'AI continui a comportarsi come l'assistente di Producer Pal, modifica
il predefinito invece di cancellarlo e ripartire da una pagina vuota. Per
_aggiungere_ una preferenza, usa invece il contesto globale. Serve proprio a
questo.

:::

## Skills {#skills}

<img src="/img/producer-pal-context-skills.png" alt="Scheda Skills" width="700"/>

Le **skill di Producer Pal** sono le istruzioni che l'AI riceve quando si
connette: come scrivere note, modificare clip, costruire strumenti e cercare
nella tua libreria. La scheda Skills ti permette di sovrascrivere qualsiasi
frammento, o di escluderne uno del tutto. Il menu a tendina sceglie un
frammento, elencandoli per nome di file, lo stesso nome usato da una riga
`@include` e dal file in cui viene salvata la tua versione; accanto ci sono il
titolo del frammento e una spiegazione di una riga. Ognuno si apre mostrando il
predefinito di Producer Pal, e scrivendoci crei dal predefinito la tua versione.
La casella **Include** accanto al menu toglie quel frammento da ciò che l'AI
riceve, conservando la tua versione per quando lo riattivi.

I frammenti personalizzati sono segnati con ✎ nel menu, con ✕ se disattivati, e
con ⚠ se la versione integrata è cambiata in una release più recente di Producer
Pal dopo che l'hai personalizzata (la tua versione resta valida; il segno ti
dice solo che ora è rimasta indietro). ⚠ segna anche un frammento il cui file
non può essere letto (aprilo per vedere perché), e una vecchia versione
personalizzata che ripete testo che Producer Pal ora invia in un frammento
separato, così l'AI lo legge due volte (aprilo per vedere come risolvere).

Dopo aver personalizzato un frammento, **Show default** mette la versione
integrata accanto alla tua, così vedi cosa hai cambiato:

<img src="/img/producer-pal-context-skills-customized.png" alt="Un frammento delle skill personalizzato" width="700"/>

- **Your override** (a sinistra) è modificabile e si salva in automatico
- **Default** (a destra) è la versione integrata, con **Copy** per copiarne il
  testo e **Hide** per tornare a una sola colonna
- Il pulsante cestino accanto a "Your override" ripristina il frammento,
  eliminando la tua versione

Il pulsante a forma di occhio alla fine della riga dei controlli mostra ciò che
l'AI riceve davvero: l'intero documento assemblato per una data notazione e
dimensione del modello, con le tue versioni applicate. Il frammento della
libreria personalizzato qui sopra compare al suo posto, proprio dove viene
incluso:

<img src="/img/producer-pal-context-skills-preview.png" alt="Anteprima delle skill" width="700"/>

Il badge ★ indica la combinazione usata dalle tue impostazioni attuali, e
l'indicatore di dimensione spiega perché conviene sfoltire: tutto ciò che c'è
qui viene inviato in ogni conversazione. **Enabled tools only** esclude le
sezioni che nessun tool attivo userebbe, ed è ciò che riceve una nuova
conversazione; deselezionalo per leggere una sezione i cui tool sono
disattivati. Il pulsante `< >` torna alla modifica.

Vedi [Personalizzare le skill](/guide/customizing-skills) per capire come si
combinano i frammenti e come escludere intere aree che non usi mai.

## Memory {#memory}

<img src="/img/producer-pal-context-memory.png" alt="Scheda Memory" width="700"/>

La memoria è il taccuino dell'AI su di te, conservato da un progetto all'altro.
Mentre il contesto globale è un blocco di testo che scrivi tu, la memoria è un
elenco di piccoli fatti che l'AI scrive man mano che li impara ("non vuoi mai
gli hi-hat quantizzati in modo rigido"), salvati in un file per ogni fatto.

Ogni voce ha tre parti:

- **Name**: un breve identificativo, e il nome del file in
  `~/.producer-pal/memory/`
- **Description**: un aggancio di una riga per richiamarla
- **Memory**: il fatto vero e proprio

All'AI vengono inviati in ogni conversazione solo i **nomi e le descrizioni**,
come indice. Legge una voce completa solo quando la descrizione fa pensare che
sia pertinente. È questo che mantiene economica una memoria che cresce: cento
fatti costano cento righe, non cento testi completi.

::: tip Scrivi le descrizioni come agganci, non come titoli

La descrizione è l'_unica_ cosa che l'AI vede sempre, quindi deve dire quando la
memoria è importante. "Non ama gli hi-hat quantizzati in modo rigido; vuole lo
swing" merita una consultazione. "Roba sugli hi-hat" no.

:::

Usa **New memory** per aggiungere tu una voce, clicca su una voce per
modificarla, e usa il pulsante cestino per eliminarla. Rinominare una voce
rinomina il suo file.

::: details La memoria in small model mode

[Small model mode](/features#small-model-mode) disattiva la memoria: l'indice
non viene inviato, e l'AI può leggere e scrivere solo il contesto del progetto e
quello globale. I modelli più piccoli funzionano meglio con meno parti in
movimento, e il caricamento su richiesta della memoria è un passaggio che
tendono a saltare.

:::

## Cosa vede l'AI quando si connette {#what-ai-sees-when-it-connects}

Alla connessione, i tre livelli vengono allegati al risultato in quest'ordine:
il tuo contesto del progetto, poi il tuo contesto globale, poi l'indice della
memoria. Le skill e i livelli di contesto vengono tutti inviati all'inizio (come
le tue istruzioni di sistema personalizzate, nell'interfaccia di chat
integrata), quindi se una conversazione è iniziata prima della tua modifica,
avvia una **nuova conversazione** perché la modifica abbia effetto.

Per impedire all'AI di leggere un livello, svuotalo. Per impedire all'AI di
_scrivere_ in uno qualsiasi dei livelli, disattiva il tool Context (la casella
**Context** nelle [impostazioni Tools](/guide/chat-ui#tools) dell'interfaccia di
chat; gli altri client MCP hanno un loro modo per disattivare un tool).
