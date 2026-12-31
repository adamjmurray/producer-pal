---
title: Esempi di utilizzo
description:
  Cosa dire a Producer Pal. Esempi di prompt per esplorare il tuo Live Set,
  creare tracce, modificare il MIDI, arrangiare e lavorare con i campioni.
sourceHash: "6b22c9cad16c81ab"
---

# Esempi di utilizzo {#usage-examples}

Producer Pal è un assistente per il Live Set su cui stai già lavorando. Può
scrivere MIDI da zero, ma è la parte più piccola di quello che fa. Legge anche
il tuo Set, prepara tracce e dispositivi, modifica quello che c'è già, arrangia
le clip e trova i campioni.

Cose da dire, dopo aver [installato Producer Pal](/installation):

## Inizia da qui {#start-here}

### Connettiti ad Ableton {#connect-to-ableton}

Inizia una chat così:

> connettiti ad Ableton

Se Ableton Live o il dispositivo Max for Live di Producer Pal non sono in
esecuzione, l'AI te lo dirà. Quando è in esecuzione, di' "riprova" o inizia una
nuova conversazione.

### Scopri cosa sa fare {#see-what-it-can-do}

Fattelo dire direttamente dall'AI:

> quali sono tutte le cose che puoi fare con i tuoi tool per Ableton Live?

### Dai un'occhiata al tuo Set {#look-around-your-set}

Qui non viene generato niente. Producer Pal si limita a leggere:

> cosa c'è nel mio Live Set?

> quali dispositivi ci sono sulla traccia del basso, e come sono impostati?

> quali clip ci sono nella scena 3?

### Lascia che sia l'AI a configurare Producer Pal {#let-the-ai-set-up-producer-pal}

Se ti connetti con `npx producer-pal` o con l'estensione di Claude Desktop, l'AI
può installare il [Remote Script](/guide/remote-script) per te:

> connettiti ad Ableton e configura Producer Pal per me

Ti chiede conferma prima di aggiungere il dispositivo al tuo Live Set, e dovrai
riavviare Live e scegliere **Producer Pal** come Superficie di Controllo. Vedi
[Remote Script](/guide/remote-script#install-by-asking-the-ai).

## Imposta il contesto del progetto {#set-up-project-context}

È la cosa più utile che puoi fare, e la più facile da saltare. Producer Pal
ricorda le cose su [tre livelli](/guide/context): **contesto del progetto**
(cos'è questo Set), **contesto globale** (quello che vuoi sempre) e **memoria**
(quello che l'AI ha imparato su di te). Entrambi i contesti vengono inviati in
ogni conversazione, insieme a un indice delle memorie, che l'AI legge per intero
quando sono pertinenti. Così l'AI parte già conoscendo il tuo progetto, invece
di fare domande.

Puoi scriverli a mano
nell'[editor del contesto](/guide/context#the-context-editor), oppure dirlo
all'AI:

> salva questo nel contesto del progetto: questo brano è un pezzo neurofunk a
> 140bpm in Fa minore. "Reese" è la traccia del basso principale e la sua patch
> non va mai riattivata a metà frase. Tieni l'intro scarna.

> aggiungi al contesto del progetto: l'arrangiamento è intro (1-16), drop
> (17-48), breakdown (49-64)

Il contesto del progetto viaggia con il Live Set. È salvato nel dispositivo,
quindi lo ritrovi quando riapri il progetto domani.

Per le cose che valgono per tutto quello che fai, usa invece il contesto
globale:

> ricorda a livello globale: lavoro con loop di 4 battute, odio gli hi-hat
> quantizzati rigidamente, e non voglio mai che tu tocchi la mia catena master

Poi, in una nuova conversazione, giorni dopo:

> cosa sai di questo progetto?

::: tip Progetto o globale

"In questo brano la cassa resta in quattro" è contesto del progetto. "Lavoro
sempre in La minore" è globale. Se lo vorresti anche nel tuo prossimo Set, è
globale.

:::

L'AI scrive anche voci di [memoria](/guide/context#memory) da sola quando coglie
le tue preferenze, e puoi chiederglielo tu:

> ricorda che mi piace stratificare i rullanti con un clap in ritardo di circa
> 10ms

## Crea tracce e dispositivi {#build-tracks-and-devices}

Costruisci una catena di segnale parlando:

> crea una traccia MIDI chiamata "Synth Lead"

> aggiungici uno strumento Wavetable

> imposta il cutoff del filtro a 800 Hz e aggiungi un Echo dopo

> metti in mute quella traccia e cambia il suo colore in viola

Producer Pal conosce i dispositivi nativi di Live, inclusi i
[controlli specifici per dispositivo](/features/tools#ppal-update-device) per
Drift, Wavetable, Simpler, Meld, Compressor, EQ Eight, Hybrid Reverb, Roar e
Spectral Resonator.

## Lavora con i campioni {#work-with-samples}

Sfoglia e usa l'audio della tua libreria:

> mostrami i campioni di batteria disponibili

> trovami un loop di rhodes

> crea una clip audio con quel campione di cassa sulla traccia Batteria

> alzalo di 5 semitoni e mettilo in loop

## Modifica quello che hai già {#edit-what-you-already-have}

La maggior parte del lavoro non è generare una parte. È sistemare quella che
c'è. Questi esempi agiscono tutti su MIDI esistente, usando le
[trasformazioni](/features/midi-notation#transforms):

**Groove e timing:**

> aggiungi swing agli hi-hat chiusi

> è un po' troppo, abbassa la quantità di swing

> quantizza gli hi-hat sulla griglia dei sedicesimi, ma lascia stare la cassa

**Dinamica:**

> aggiungi un crescendo agli hi-hat negli ultimi due movimenti dell'ultima
> battuta

> randomizza leggermente le velocity del rullante

> applica un LFO di velocity agli hi-hat

**Articolazione:**

> dimezza la durata di tutte le note

> applica il legato alla melodia

Funzionano su qualsiasi clip MIDI (batteria, melodie, accordi) e possono
selezionare le note per altezza o per intervallo di tempo.

## Automatizza {#automate}

Richiede il [Remote Script](/guide/remote-script). Per scrivere automazioni
serve Live 12.4 o successivo. Maggiori dettagli in
[Automazione delle clip](/guide/automation).

> fai entrare in dissolvenza il volume della clip del pad nelle prime quattro
> battute

> fai salire la frequenza dell'Auto Filter sulla clip del basso lungo tutte e
> otto le battute

> leggi l'automazione della clip nella traccia 2, scena 1

## Annulla e ripeti {#undo-and-redo}

Richiede il [Remote Script](/guide/remote-script). Quasi ogni richiesta è un
singolo passaggio di annullamento in Live
([alcune sono due](/support/known-issues#undo-redo-behavior)):

> annulla

> annulla le ultime tre cose che hai fatto

> anzi, ripetilo

La cronologia di Live include le tue modifiche, quindi un annullamento può
annullare qualcosa che hai fatto tu.

## Trasforma l'audio in MIDI {#turn-audio-into-midi}

Richiede il [Remote Script](/guide/remote-script). Live rileva le note e le
mette su una nuova traccia MIDI:

> converti il loop di batteria in MIDI

> trasforma la clip della voce in una melodia su una nuova traccia MIDI

> converti in armonia il campione di accordi sulla traccia 3

## Arrangia {#arrange}

Costruisci la struttura del brano nella Vista Arrangiamento:

> copia il loop di batteria della sessione nell'arrangiamento alla battuta 17 e
> ripetilo fino alla battuta 48

> duplica quella clip alla battuta 13

> dividi la clip alla battuta 9

> aggiungi un localizzatore chiamato "drop" alla battuta 17

Producer Pal funziona sia nella Vista Sessione sia nella Vista Arrangiamento.
Usa la Sessione per improvvisare e trovare idee, poi passa all'Arrangiamento per
la struttura del brano, oppure parti direttamente dall'Arrangiamento se
preferisci.

## Genera parti {#generate-parts}

Quando vuoi che sia l'AI a scrivere MIDI, sii specifico. Più descrivi bene
quello che vuoi, migliore sarà il risultato:

> nella traccia degli accordi, genera una progressione di 4 accordi in semibrevi

> genera una linea di basso che accompagni quella progressione di accordi

> mi piace, fanne qualche variazione

> è piuttosto ripetitivo, puoi aggiungere dei fill di batteria negli ultimi
> movimenti?

Imposta una scala e una tonalità nel tuo Live Set e Producer Pal le rispetta
quando genera accordi, bassi e melodie, oppure digli semplicemente quale scala
usare.

### Sviluppo melodico {#melodic-development}

Costruisci variazioni da un'idea semplice con la trasposizione che segue la
scala:

> estendi la melodia di 2 battute in una melodia di 8 battute copiando le
> battute, in modo che ogni ripetizione si possa modificare separatamente

> nella 3ª e 4ª battuta, alza le altezze di un grado della scala. Nella 5ª e 6ª,
> alzale di tre gradi, e alza l'ultima ripetizione di quattro gradi

Così si ottiene una melodia che sale lungo la scala a ogni ripetizione, un modo
comune per creare tensione e un arco in una frase.

### Sovrapporre più pattern su uno strumento {#layering-multiple-patterns-on-one-instrument}

Puoi instradare più tracce MIDI verso lo stesso strumento, per pattern complessi
o poliritmici:

- **Batteria a strati**: crea un pattern di cassa, di' "aggiungi un'altra
  traccia sovrapposta alla batteria", mettici i rullanti, poi un altro strato
  per gli hi-hat. Lancia combinazioni diverse di clip per arrangiamenti
  dinamici.
- **Poliritmi**: crea un pattern di 3 battute, sovrapponigli un'altra traccia e
  chiedi una clip di 4 battute nella nuova traccia. Le due si sfasano tra loro e
  si riallineano ogni 12 battute.

## Lavora in un Set completo {#work-in-a-full-set}

In un Set che contiene già molte cose, di' dove vanno le nuove parti e cosa non
toccare.

### Remix attorno agli stem {#remix-around-stems}

Prima metti gli stem del brano su tracce audio separate:

> crea una nuova versione del ritornello attorno allo stem della voce. metti
> sotto batteria e basso nuovi, su nuove tracce

L'AI può copiare sezioni degli stem in nuove posizioni, cambiarne l'intonazione
e scrivere MIDI attorno a loro. Producer Pal non divide un brano in stem e non
rileva tonalità o tempo dall'audio, quindi importa tu gli stem e indicagli
entrambi, oppure impostali nel tuo Set.

### Aggiungi una parte dentro un gruppo {#add-a-part-inside-a-group}

> aggiungi una nuova traccia MIDI per un sub bass dentro il mio gruppo del basso

La nuova traccia viene inserita prima di una traccia già presente nel gruppo,
quindi non può essere l'ultima del gruppo. Producer Pal
[non può spostare tracce esistenti in un gruppo](/features/limitations#tracks-can-t-be-grouped-or-ungrouped).

### Prova due versioni affiancate {#try-two-versions-side-by-side}

> fai una copia della mia traccia della voce senza le sue clip, mettici una
> versione tagliuzzata, e metti la copia in mute

L'originale mantiene la voce completa. La copia mantiene i dispositivi della
traccia, e la copia di una traccia in un gruppo resta nel gruppo. Passa dall'una
all'altra con i pulsanti di attivazione delle tracce.

### Costruisci una transizione su un localizzatore {#build-a-transition-at-a-locator}

Aggiungi un localizzatore dove deve iniziare la transizione, poi usa il suo
nome:

> a partire dal localizzatore chiamato "transizione", costruisci una transizione
> di 8 battute verso la sezione successiva su nuove tracce, usando pezzi della
> voce

Il nome di un localizzatore funziona al posto di un numero di battuta. Di'
quanto la vuoi lunga, altrimenti potrebbe durare più del previsto. In un Set che
cambia divisione metrica,
[le posizioni nell'arrangiamento sono sbagliate](/features/limitations#time-signature-changes-aren-t-visible).

### Dividi il lavoro tra più agenti {#split-the-work-between-agents}

> ci serve una seconda versione di questo brano. affida batteria, musica e voce
> ciascuna a un agente diverso, ognuno sulle sue tracce

Serve un'app di AI che possa eseguire più agenti insieme, come un agente di
programmazione, o i [Subagents](/features#subagents) sperimentali
dell'interfaccia di chat. Producer Pal applica le loro modifiche una alla volta,
quindi una modifica grande fa aspettare le altre. Aggiungere una traccia sposta
le posizioni delle tracce successive, quindi fai creare le nuove tracce prima di
distribuire il lavoro.

## Consigli {#tips}

**Tieni sempre dei backup e salva spesso.** Non lasciare l'AI libera su un brano
serio a cui tieni senza averne salvato una copia di backup. Producer Pal può
sovrascrivere ed eliminare cose. Se fai buoni progressi, salvali prima di
perderli.

**Tieni piccola la finestra di contesto.** Inizia nuove conversazioni quando una
chat diventa lunga (basta dire di nuovo "connettiti ad Ableton"), e metti tutto
ciò che vale la pena conservare nel
[contesto del progetto o nella memoria](/guide/context), così una nuova
conversazione parte informata invece di dover rispiegare tutto.

**Usa il ragionamento con parsimonia.** Per compiti particolarmente complessi,
"extended thinking" o un "reasoning effort" alto possono aiutare, anche se di
solito sono eccessivi e consumano più in fretta i limiti di utilizzo.

Per il riferimento completo delle funzioni vedi la
[pagina delle funzioni](/features), e per i vincoli noti vedi
[Limitazioni](/features/limitations).
