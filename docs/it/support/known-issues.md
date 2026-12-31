---
description:
  "Bug noti di Producer Pal per Ableton Live, con soluzioni alternative dove ci
  sono: annulla, ricerca nella libreria, impostazioni dei plug-in e altro."
sourceHash: "555b2409e1c15150"
---

# Problemi noti {#known-issues}

Bug noti e aspetti ancora da rifinire.

::: tip Cerchi cosa Producer Pal non può fare?

Gli inviluppi delle clip persi in alcuni spostamenti, l'interno dei plug-in
VST/AU, il riconoscimento o la generazione di audio e le mappe delle note della
batteria sono **[Limitazioni](/features/limitations)**: limiti di progettazione
e non bug, quindi non sono elencati qui.

:::

## Comportamento di annulla e ripeti {#undo-redo-behavior}

Con il [Remote Script](/guide/remote-script) installato, ogni chiamata a un tool
di Producer Pal che modifica il Set è un passaggio di annullamento a sé, quindi
Cmd+Z / Ctrl+Z annulla una chiamata alla volta. Un solo messaggio all'AI può
richiedere più chiamate ai tool, e quindi più annullamenti. Anche l'AI può
annullare e ripetere per te (il tool [Manage](/features/tools#ppal-manage)). Usa
la cronologia di Live, che contiene anche le tue modifiche in Live, quindi un
annullamento può annullare qualcosa che hai fatto tu.

Alcune chiamate ai tool corrispondono a due passaggi di annullamento, perché
Live non unisce le modifiche:

- Convertire una traccia o un pad di batteria (in un Drum Rack, in una traccia a
  sé, oppure un Simpler suddiviso in un Drum Rack) in una chiamata che modifica
  anche qualcos'altro, come un nome. Sono due passaggi per ogni elemento
  convertito.
- Modificare un parametro di un [plug-in ospitato](/guide/plugins) che occupa
  uno degli slot di automazione del wrapper.

Senza il Remote Script, Live raggruppa tutte le modifiche fatte tramite la Live
API in un unico passaggio di annullamento finché non interagisci con
l'interfaccia di Live (cliccando, digitando, ecc.). Quindi, se fai più richieste
a Producer Pal senza cliccare in Live tra l'una e l'altra, Cmd+Z / Ctrl+Z
potrebbe annullare tutto in una volta. D'altra parte, le operazioni più pesanti
possono essere suddivise in più passaggi di annullamento, quindi potresti dover
premere annulla più volte. Questo dipende dal modello di annullamento di Live,
così come è esposto tramite la Live API.

**Soluzione alternativa:** installa il Remote Script. Senza, salva il tuo Live
Set prima di modifiche importanti e clicca da qualche parte nell'interfaccia di
Live tra una richiesta e l'altra se vuoi passaggi di annullamento separati.

## Il contesto recente del progetto può andare perso aggiornando il dispositivo (dispositivi precedenti alla 2.1.0) {#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices}

Il tuo **contesto del progetto** si trova dentro il dispositivo Producer Pal,
quindi viaggia con il tuo Live Set. Un `.amxd` più recente parte come un
dispositivo nuovo e vuoto, quindi un aggiornamento lo faceva perdere. La
versione 2.1.0 risolve il problema con un backup:
`Producer Pal Project Context.md`, salvato nella cartella del tuo Live Project.
Un solo file, condiviso da tutti i Set al suo interno. Viene ripristinato
automaticamente la prima volta che l'AI usa un tool dopo l'aggiornamento.
Aggiornare il dispositivo tramite l'AI (il tool
[Manage](/features/tools#ppal-manage)) lo sostituisce sul posto e mantiene il
contesto.

**Aggiornando da un dispositivo precedente alla 2.1.0 non c'è niente da
ripristinare.** Quei dispositivi non scrivevano il backup. Copia il contesto dal
vecchio dispositivo prima di sostituirlo.

Il backup viene (ri)scritto ogni volta che il contesto cambia tramite una
chiamata a un tool di Producer Pal, una chat o una modifica nel dispositivo o
nell'interfaccia di chat. Dalla 2.1.0 in poi, una sola sequenza molto specifica
può ancora lasciare il contesto più recente senza backup:

1. Modifichi il contesto del progetto,
2. salvi il Set per la **prima volta**, oppure usi **Save As** in una nuova
   cartella di progetto, poi
3. in seguito sostituisci il dispositivo con una versione più recente, senza
   alcuna attività di Producer Pal nel frattempo.

Il backup si trova nella cartella del progetto, ed è quel primo salvataggio a
creare la cartella. Un dispositivo Max for Live non ha un modo affidabile per
sapere quando il Live Set viene salvato, quindi Producer Pal può scrivere il
backup solo mentre sta già facendo qualcosa: una chiamata a un tool, una chat o
una modifica del contesto. Se nulla tocca il contesto dopo quel primo
salvataggio, lì non è ancora stato scritto alcun backup.

**Per sicurezza:** dopo aver salvato e prima di aggiornare, usa Producer Pal una
volta. Qualsiasi chat, chiamata a un tool o modifica del contesto scrive il
backup.

**Subito dopo un aggiornamento, il riquadro del contesto sembra vuoto.** Il
ripristino avviene la prima volta che l'AI usa un tool, quindi finché non avvii
una chat non contiene ancora niente. Avvia la chat e le tue note tornano.
Scrivere nel riquadro vuoto prima di allora mantiene ciò che scrivi, ma lascia
intatto il backup fino alla prossima volta che carichi il dispositivo.

**Se il contesto va davvero perso dopo un aggiornamento:** copialo dal vecchio
dispositivo prima di rimuoverlo, oppure apri uno dei backup automatici del
progetto di Live (Live ne conserva diversi).

## La ricerca nella libreria non trova nuovi plug-in e campioni {#library-search-misses-new-plug-ins-and-samples}

Live salva le nuove voci della libreria, come un campione che hai appena
aggiunto, in un posto che Producer Pal non può leggere finché Live non viene
chiuso. Fino ad allora, `ppal-library` non le trova, anche se il browser di Live
le mostra. Chiedere un plug-in per nome lo carica comunque.

Per i plug-in è diverso quando il [Remote Script](/guide/remote-script) è
attivo: l'elenco dei plug-in viene dal browser di Live ed è aggiornato. Senza il
Remote Script, l'elenco dei plug-in ha lo stesso ritardo dei campioni.

**Soluzione alternativa:** chiudi e riapri Live. Riaprire un Set non basta.

## Alcune impostazioni dei plug-in non si possono impostare nelle loro unità {#some-plug-in-settings-can-t-be-set-in-their-own-units}

Alcuni plug-in, come ValhallaFreqEcho, non dicono a Live cosa mostrerebbe
un'impostazione con altri valori. Per quelle impostazioni Producer Pal non può
usare le unità del plug-in (Hz, ms, %), quindi le imposta sulla scala interna di
Live, di solito da 0 a 1. L'AI vede cosa mostra il plug-in per il valore attuale
("250 ms", "Free"), ma non può passare direttamente a un valore: imposta un
numero, legge cosa mostra il plug-in e corregge. Raggiungere un valore esatto
può richiedere qualche tentativo.

**Soluzione alternativa:** aggiungi il plug-in con il
[controllo completo](/guide/plugins), che imposta i suoi parametri nelle loro
unità.

## Una modifica fatta nella finestra di alcuni plug-in potrebbe non essere salvata {#a-change-made-in-some-plug-ins-own-window-may-not-be-saved}

Con Audio Modeling SWAM Violin 3, o Baby Audio Crystalline, Super VHS o Comeback
Kid, aggiunti con il [controllo completo](/guide/plugins), una modifica che fai
nella finestra del plug-in potrebbe mancare dopo aver riaperto il Set o
duplicato il dispositivo. Questi plug-in impiegano un attimo ad aggiornare le
impostazioni che salvano. Le modifiche fatte da Producer Pal vengono mantenute.

**Soluzione alternativa:** dopo la tua modifica, chiedi a Producer Pal di
impostare una qualsiasi impostazione di quel plug-in. Così vengono salvate tutte
le sue impostazioni.

## Un valore nell'unità sbagliata può essere impostato senza avviso {#a-value-in-the-wrong-unit-can-be-set-without-a-warning}

Con un plug-in aggiunto con il [controllo completo](/guide/plugins), un valore
in un'unità che l'impostazione non mostra di solito viene rifiutato. Può però
passare quando l'impostazione non mostra alcuna unità che Producer Pal conosce:
solo numeri senza unità, solo durate di note (`1/16`) o un'unità meno comune
come `bar`, `x` o `oct`. In quel caso Producer Pal si basa solo sul numero. Per
esempio, `500 ms` su un rate che mostra `1/4` e `32 bar` viene impostato come
500 nell'unità usata dall'impostazione, e finisce sul valore più alto.

Su un'impostazione che mostra solo numeri senza unità, questo succede solo
quando il numero rientra nel suo intervallo. Oltre l'intervallo, il valore viene
rifiutato.

All'AI viene comunicato il valore su cui si è arrivati. Se il numero era oltre
l'intervallo dell'impostazione, di solito le viene comunicato anche questo.
Altrimenti, come nell'esempio, non le viene detto che il valore è diverso da
quello che hai chiesto.

**Soluzione alternativa:** chiedi il valore nel modo in cui lo mostra il
plug-in, per esempio `1/8`.

## Un preset scelto subito dopo una riproduzione automatizzata potrebbe non essere salvato {#a-preset-picked-right-after-automated-playback-may-not-be-saved}

Questo riguarda un plug-in aggiunto con il [controllo completo](/guide/plugins)
che ha parametri automatizzati. Se scegli un preset nella finestra del plug-in
durante la riproduzione o entro pochi secondi dall'averla fermata, Producer Pal
può non rilevare la modifica. Succede soprattutto quando il preset non muove
altri parametri oltre a quelli automatizzati. Il preset suona, ma riaprendo il
Set torna quello vecchio. Il caricamento di un campione o di una wavetable può
sfuggire allo stesso modo.

**Soluzione alternativa:** aspetta qualche secondo dopo aver fermato la
riproduzione prima di scegliere il preset. Se l'hai già scelto, gira poi una
manopola qualsiasi nella finestra del plug-in: così vengono salvate le
impostazioni del plug-in, preset compreso.

## Il controllo completo non funziona dopo Collect All and Save {#full-control-fails-after-collect-all-and-save}

Aggiungere un plug-in con il [controllo completo](/guide/plugins) può non
riuscire in un Set salvato con **Collect All and Save** di Live, con un errore
che dice che il nome del wrapper "matches 2 devices". Con la sua opzione per la
Libreria Utente attiva (l'impostazione predefinita di Live), Collect All and
Save copia i dispositivi wrapper nella cartella del progetto, e il browser di
Live elenca poi ogni wrapper due volte con lo stesso nome. I plug-in già
presenti nel Set continuano a funzionare. È prevista una correzione.

**Soluzione alternativa:** nella finestra di Collect All and Save, imposta
**Files from User Library** su **No**. La cartella del progetto non conterrà
allora i wrapper, quindi chi riceve il Set da te deve avere Producer Pal
installato. In un Set che contiene già le copie, non eliminarle: i plug-in già
presenti nel Set le usano.

## Spostare un Set tra macOS e Windows non è testato con il controllo completo {#moving-a-set-between-macos-and-windows-is-untested-with-full-control}

Un Set con un plug-in VST3 aggiunto con il [controllo completo](/guide/plugins)
non è stato testato salvandolo su macOS e aprendolo su Windows, o viceversa. Il
plug-in potrebbe non caricarsi o perdere le sue impostazioni.

**Soluzione alternativa:** conserva una copia del Set prima di aprirlo
sull'altro sistema.

## Un plug-in da una cartella personalizzata può riaprirsi con le impostazioni predefinite {#a-plug-in-from-a-custom-folder-can-reopen-at-its-defaults}

Un plug-in aggiunto con il [controllo completo](/guide/plugins) può tornare alle
impostazioni predefinite quando riapri il Set. Succede quando il VST3 del
plug-in si trova nella cartella personalizzata dei plug-in di Live ed è
installato anche un VST2 dello stesso plug-in, con lo stesso nome. Alla
riapertura viene caricato il VST2 al posto del VST3, e non riesce a leggere le
impostazioni del VST3. Un plug-in che hai appena installato o spostato può fare
lo stesso finché Live non lo rileva, il che può richiedere uno o due riavvii.

Le tue impostazioni restano comunque salvate nel Set finché non modifichi quel
plug-in, e modificarlo le sovrascrive.

**Soluzione alternativa:** tieni il VST3 del plug-in nella cartella standard dei
plug-in di sistema.

## La memoria di Live cresce nelle sessioni molto lunghe {#live-s-memory-grows-over-very-long-sessions}

Ogni richiesta usa una piccolissima quantità della memoria di Live, che Live
restituisce solo quando lo chiudi. Con un uso normale non ci si avvicina mai a
un problema. Abbiamo visto Live esaurire la memoria e andare in crash una volta,
dopo due giorni e mezzo di test automatizzati senza sosta.

**Soluzione alternativa:** se lasci Live aperto per giorni con un uso intenso di
Producer Pal, chiudilo e riaprilo ogni tanto. Riaprire un Set non basta.

## Claude Desktop mette in cache le definizioni dei tool {#claude-desktop-caches-tool-definitions}

Se modifichi un'impostazione che riscrive le definizioni dei tool (**small model
mode**, la **[notazione](/features/midi-notation)** o
**[Sample Audio](/features/tools#sample-audio)**) nel dispositivo Max for Live
mentre Claude Desktop è in esecuzione, Claude Desktop continuerà a usare le
definizioni messe in cache in precedenza. Per esempio, se avvii Claude Desktop
con small model mode attiva e poi la disattivi, Claude Desktop resterà bloccato
in small model mode; passa la notazione a Stark e continuerà a scrivere
bar|beat.

**Soluzione alternativa:** chiudi completamente Claude Desktop (non limitarti a
chiudere la finestra) e riavvialo, oppure vai in Settings → Desktop app →
Extensions → Producer Pal → Configure e disattiva e riattiva l'interruttore
"Enabled".

## `npx` non funziona dentro il repository sorgente {#npx-fails-inside-the-source-repository}

Questo riguarda solo chi lavora da un clone del
[repository sorgente](https://github.com/adamjmurray/producer-pal). Una normale
installazione non è interessata.

Se il tuo tool AI esegue `npx -y producer-pal` con la directory di lavoro
impostata sul repository, `npx` trova il `package.json` locale, che si chiama
anch'esso `producer-pal` ma non ha alcun comando che `npx` possa eseguire, e si
ferma lì invece di scaricare il pacchetto pubblicato. Termina subito con
`could not determine executable to run`, quindi l'AI segnala che il server MCP
ha chiuso la connessione durante l'avvio.

**Soluzione alternativa:** usa `producer-pal@latest` nella tua configurazione
MCP. Un tag di versione fa sì che `npx` risolva il pacchetto su npm invece di
usare il `package.json` locale. In alternativa, esegui il tuo tool AI da una
cartella esterna al repository, oppure imposta altrove la directory di lavoro
del server MCP. Ogni tool la configura in modo diverso, quindi consulta la
documentazione MCP del tuo tool AI.

---

Se incontri altri problemi, controlla
l'[elenco delle issue aperte](https://github.com/adamjmurray/producer-pal/issues)
per vedere se sono già stati segnalati. Altrimenti,
[apri una nuova issue](https://github.com/adamjmurray/producer-pal/issues/new/choose).
