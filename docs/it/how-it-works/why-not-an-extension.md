---
title: Perché non un'estensione per Ableton?
description:
  Perché Producer Pal non è un'estensione di Ableton. Cosa può e non può fare
  oggi il nuovo Extensions SDK, e cosa dovrebbe cambiare.
sourceHash: "b2626d776c074bf0"
---

# Perché non un'estensione per Ableton? {#why-not-an-ableton-extension}

Il nuovo **Extensions SDK** di Ableton permette agli sviluppatori di estendere
Live con JavaScript, quindi _"Ci sarà un'estensione di Producer Pal?"_ è una
domanda legittima, e me la fanno spesso. Ci ho guardato più di una volta e sono
arrivato a _non ancora_. Ecco il ragionamento, così puoi valutarlo da solo.

::: tip IN BREVE

Oggi l'Extensions SDK non sa fare diverse cose da cui Producer Pal dipende: non
può avviare la riproduzione né lanciare clip e scene, vede solo una parte del
Live Set e non riesce a tenere traccia in modo affidabile di quale clip è quale
da un passaggio all'altro. Le funzioni in più che _aggiunge_ (rendering e
importazione di file) sono cose che Producer Pal sa già fare in un altro modo. E
la funzione in cui la gente spera di più, "ricampiona il mio synth in audio",
non la sa fare proprio.

Producer Pal gira già dentro Ableton tramite **Max for Live**, che oggi gestisce
tutto questo. Quindi al momento un'estensione significherebbe _meno_ funzioni e
_più_ cose da installare, non un passo avanti.

:::

## Cos'è, in fondo, un'"estensione" {#what-an-extension-even-is}

Un'**estensione** di Ableton è un piccolo programma, scritto in JavaScript, che
Ableton Live esegue in background mentre è aperto. L'Extensions SDK mette a
disposizione di quel programma una serie selezionata di comandi per lavorare su
un Live Set: creare una traccia, rinominare una clip, leggere un tempo e così
via.

È stato pensato per un tipo preciso di lavoro: **modifiche in blocco ed
elaborazioni offline avviate dai menu di Live**, come "rinomina ogni clip
secondo uno schema" o "togli il silenzio da questo file audio". La
documentazione di Ableton dice chiaramente che le estensioni non sono pensate
per il controllo in tempo reale, e i comandi che offrono lo rispecchiano.

Producer Pal è un'altra bestia. Un assistente AI deve fare qualunque cosa gli
chiedi, quando glielo chiedi, compreso premere play, lanciare una scena e tenere
traccia di decine di clip durante una lunga conversazione. È lì che il modello
delle estensioni, così com'è oggi, non ha più spazio.

## Cosa non sa fare l'SDK che serve a Producer Pal {#what-the-sdk-can-t-do-that-producer-pal-needs}

### Non può controllare la riproduzione {#it-can-t-control-playback}

Nell'SDK non c'è alcun comando per avviare o fermare la riproduzione, né per
lanciare una clip o una scena. Producer Pal non è solo un editor. Gran parte di
ciò che lo rende utile è _"fammelo sentire"_, _"lancia il ritornello"_, _"metti
in loop le battute 5-8"_. Tutto questo richiede un controllo del trasporto che
l'SDK oggi non offre.

### Vede solo una parte del Live Set {#it-can-only-see-part-of-the-live-set}

L'SDK espone una serie di proprietà selezionate a mano. Producer Pal ne legge
parecchie di più per fare il suo lavoro: se una traccia si può armare, se è un
gruppo, il suo stato di monitoraggio, quale clip è in riproduzione, le divisioni
metriche e molto altro. E non c'è una "via di fuga" per leggere o impostare
qualcosa al di fuori di quella selezione, quindi è difficile aggirarne le
lacune.

### Non riesce a tenere traccia in modo affidabile di quale clip è quale {#it-can-t-reliably-keep-track-of-which-clip-is-which}

Quando Producer Pal dice all'AI "ecco la clip #42", l'AI potrebbe tornare a
riferirsi a quella stessa clip molti passaggi dopo, quando avrai già spostato
clip, aggiunto tracce o riorganizzato il set. Producer Pal si appoggia al fatto
che Live dà a ogni oggetto un'**etichetta stabile** che gli resta attaccata
ovunque venga spostato.

L'Extensions SDK funziona in modo diverso. I suoi riferimenti somigliano più a
**numeri di posto in un teatro che vengono rimescolati ogni volta che qualcuno
si alza**: appena una clip o una traccia si sposta, il suo riferimento cambia, e
quello vecchio può ora puntare a qualcos'altro. Per un rapido comando di menu
usato una volta sola non è un problema. Per un'AI che tiene in mente una mappa
di tutto il tuo progetto durante una conversazione, diventa una fonte continua
di equivoci del tipo "aspetta, quale clip intendevi?".

### Non può sfogliare le tue cartelle di campioni {#it-can-t-browse-your-sample-folders}

Un'estensione _può_ importare un file specifico da qualsiasi percorso, perché lo
fa Live al suo posto copiando il file nel progetto. Quello che non può fare è
**trovare** i file da sola: il suo codice è confinato nel suo spazio privato e
in una cartella temporanea, senza modo di elencare o scandire i tuoi Documenti,
la tua libreria di campioni o qualsiasi altro posto (e Ableton ha detto che
l'attuale modello di permessi diventerà una sandbox più rigida). Non c'è nemmeno
una finestra nativa per scegliere i file, quindi per selezionarne uno dovresti
costruirtela da solo in una webview. Così l'AI non potrebbe sfogliare la tua
libreria e scegliere il loop giusto; al massimo potresti indicarle a mano dei
file specifici. Producer Pal invece cerca nella tua libreria di Live, comprese
le cartelle che aggiungi a Posizioni nel browser di Live, e usa i file dove si
trovano invece di copiarli.

## Cosa _sa_ fare l'SDK che Max for Live non sa fare, e quanto pesa per me {#what-the-sdk-can-do-that-max-for-live-can-t-and-how-i-weigh-it}

Per essere onesti, l'SDK aggiunge alcune cose che un normale dispositivo Max for
Live non sa fare. Ecco quanto pesa per me ciascuna:

| L'SDK aggiunge…                               | Quanto pesa per me                                                                                                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Importare un file nel progetto**            | Producer Pal sa già creare clip da qualsiasi file audio sul disco. "Copialo nella cartella del progetto" è una comodità, non una nuova capacità.                         |
| **Renderizzare una regione audio in un file** | Producer Pal ha già il file del campione di ogni clip audio. L'unica cosa in più è esportare un intervallo di tempo qualsiasi, utile ogni tanto ma raramente necessario. |
| **Finestre e menu pop-up nativi**             | Sono pensati per una persona che clicca nell'interfaccia di Live. Producer Pal si guida con la conversazione, quindi non ci stanno molto bene.                           |
| **Annullamento raggruppato**                  | Il [Remote Script](/guide/remote-script) di Producer Pal fa già di ogni richiesta un unico passaggio di annullamento, quindi non è una nuova capacità.                   |

### La cosa in cui la gente spera di più, e che l'SDK non sa ancora fare {#the-thing-people-most-hope-for-and-the-sdk-can-t-do-it-yet}

La funzione che _sarebbe_ davvero entusiasmante è **trasformare uno strumento
MIDI in audio**: ricampionare un synth, congelare un drum rack, esportare una
parte come campione.

Per ora l'SDK non ci riesce. Il suo unico comando di rendering funziona solo
sulle **tracce audio**, e cattura solo il suono _prima_ degli effetti della
traccia. Non c'è modo di renderizzare uno strumento MIDI, né di fare freeze,
flatten o bounce. (L'ho verificato direttamente sul codice dell'SDK.) Quindi il
motivo più convincente per passare a un'estensione ancora non c'è. Un agente di
programmazione può già farlo da fuori Live, con le
[skill audio di supporto](/guide/skills#companion-skills).

## "Ma Producer Pal non potrebbe usare entrambi?" {#but-couldn-t-producer-pal-use-both}

In teoria sì. Potresti usare un'estensione _e_ tenere un dispositivo Max for
Live per tutto ciò che l'estensione non sa fare. Ho guardato come avevano
affrontato la cosa altre persone che costruiscono tool AI per Live. Hanno
sbattuto contro gli stessi muri, e per combinare qualcosa di concreto ognuno
finisce per affiancare all'estensione un **dispositivo Max for Live**, leggere
offline il file di progetto salvato o semplicemente farne a meno. Da sola,
l'estensione fa da messaggero; il lavoro vero lo fa un dispositivo Max for Live
(o nessuno).

Lo puoi vedere anche nel loro codice, non devi fidarti solo della mia parola. Il
sorgente di un progetto annota che il trasporto _"not supported by [the] Ableton
Extension API… no transport/view API yet"_ (non è supportato dall'Ableton
Extension API, non c'è ancora un'API per trasporto e vista) e restituisce valori
vuoti per la riproduzione e la divisione metrica. Un altro descrive i suoi
riferimenti agli oggetti come _"ephemeral… so the agent never holds them across
turns"_ (effimeri, quindi l'agente non li conserva mai da un turno all'altro),
che è lo stesso problema dei posti rinumerati detto con parole loro. Un paio di
loro sono addirittura partiti da un ponte Max for Live e hanno perso funzioni
passando all'SDK.

Producer Pal **è già quel dispositivo Max for Live**, e Max for Live fa già ciò
che l'estensione non sa fare: la riproduzione, il Live Set completo, riferimenti
stabili, le tue cartelle di campioni. Aggiungerci sopra un'estensione non
sbloccherebbe niente di nuovo; sarebbe solo una seconda cosa da installare, con
il pezzo più limitato in prima fila.
([Curioso di sapere come funziona? Ecco cosa c'è sotto il cofano. →](/how-it-works/running-inside-live))

## "Un'estensione non arriverebbe a più persone?" {#wouldn-t-an-extension-reach-more-people}

È il motivo più allettante per volerne una: un'estensione, senza bisogno di Max
for Live, non permetterebbe a _chiunque_ usi Live di avviare Producer Pal? Lo
pensavo anch'io, finché non ho controllato. Secondo
[le FAQ di Ableton](https://www.ableton.com/live/extensions/), le estensioni
richiedono **Live Suite** e "non sono disponibili in Live Standard, Intro o
Lite".

È lo stesso pubblico che può già usare Max for Live, se non _più ristretto_: Max
for Live è incluso in Suite, ma si può anche aggiungere a **Live Standard** come
add-on a pagamento, quindi l'attuale Producer Pal in teoria può arrivare a
qualche persona che un'estensione non raggiungerebbe.

## Cosa mi farebbe cambiare idea {#what-would-change-my-mind}

L'SDK sta migliorando in fretta, e sono sinceramente contento che esista. Ci
costruirei sopra volentieri il giorno in cui saprà:

1. **Renderizzare uno strumento MIDI in audio** (ricampionare / freeze /
   bounce), il pezzo che renderebbe utile un add-on per l'audio.
2. **Mantenere riferimenti stabili agli oggetti** che sopravvivano allo
   spostamento e alla riorganizzazione di un set, cioè ciò che serve a un'AI per
   ragionare su un intero progetto.

Finché non arriva almeno una di queste due cose, un'estensione ti darebbe meno
di quello che Producer Pal fa già, quindi non è un passo che vorrei fare per
ora. Seguo da vicino gli sviluppi e aggiornerò questa pagina quando le cose
cambieranno.

## Hai trovato qualcosa che mi è sfuggito? {#found-something-i-missed}

È davvero possibile: l'SDK è nuovo e si evolve in fretta, e sarei felice di
sbagliarmi. Se hai notato una funzione che ho trascurato, mi piacerebbe vederla.
[La pagina sulle estensioni di Ableton](https://www.ableton.com/live/extensions/)
è un ottimo riferimento da citare, e puoi aprire una
[discussione su GitHub](https://github.com/adamjmurray/producer-pal/discussions)
o passare a salutare su [Discord](https://discord.gg/rmU3DSzgwH). Leggo ogni
messaggio, e cambio idea quando cambiano i fatti.
