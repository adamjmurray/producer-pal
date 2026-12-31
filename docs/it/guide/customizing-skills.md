---
title: Personalizzare le skill
description:
  Sostituisci o riduci le skill di Producer Pal, le istruzioni che insegnano
  all'AI a fare musica in Ableton Live. Risparmia token o adattale a come
  lavori.
sourceHash: "ac4fb45147f28841"
---

# Personalizzare le skill {#customizing-skills}

Le **skill di Producer Pal** sono le istruzioni che l'AI riceve quando si
connette: come scrivere note, modificare clip, costruire strumenti, cercare
nella tua libreria e lavorare con Ableton Live. Vengono inviate ai client MCP
esterni (come Claude Desktop) nel risultato di `ppal-connect` e usate
dall'[interfaccia di chat](/guide/chat-ui) integrata in ogni conversazione.

::: warning Non è la stessa cosa dell'Agent Skill

Qui due cose diverse si chiamano "skill". Le **skill di Producer Pal**,
l'argomento di questa pagina, sono istruzioni inviate al modello dopo che si è
connesso. L'[**Agent Skill**](/guide/skills) è un pacchetto di integrazione che
insegna a un agente di programmazione come connettersi, per cominciare.
Personalizzare le skill qui sotto cambia ciò che viene insegnato a ogni client,
compresi gli agenti che usano l'Agent Skill.

:::

Puoi sostituire qualsiasi loro parte e, dato che ogni parte delle skill costa
token in ogni conversazione, puoi eliminare le parti che non usi mai. Ridurle è
una delle varie leve a disposizione; [Ottimizzazione](/guide/optimizing) le
descrive tutte e indica quale rende di più.

## Come vengono assemblate le skill {#how-skills-are-assembled}

Le skill sono composte da **frammenti** con un nome. Il documento **Full skills
(standard)** non è altro che un elenco di direttive `@include`, una per sezione,
nell'ordine di lettura:

```
@include "./transforms-core.md"

@include "./library.md"

@include "./devices.md"
```

Ogni frammento può essere sostituito in modo indipendente, oppure disattivato
del tutto. Quando ne sostituisci uno, la tua versione prende il posto di quella
integrata; ogni frammento che _non_ sostituisci continua a seguire le versioni
integrate di Producer Pal, che migliorano da una release all'altra.

I frammenti sono divisi in base a ciò che stai effettivamente facendo, così puoi
eliminare un'intera area che non usi mai:

| Frammento                                        | Cosa insegna                                                                                                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `standard`                                       | Il documento standard delle skill: l'elenco di righe `@include` qui sotto                                                                                     |
| `basic`                                          | Il documento molto più breve usato in small model mode                                                                                                        |
| `time-and-values`                                | Beat, valori delle note, posizioni bar\|beat, lunghezze delle clip e nomi delle altezze (C3=60)                                                               |
| `transforms-core`                                | Selezionare le note e impostarne i valori                                                                                                                     |
| `transforms-editing`                             | Modificare una clip che contiene già note: come si fonde `notes`, `preTransforms`, `quantizeGrid` (solo update-clip)                                          |
| `transforms-expressions`                         | Variabili delle trasformazioni, funzioni matematiche, swing e quantizzazione                                                                                  |
| `transforms-generative`                          | ratchet/repeat/split/merge e le forme d'onda che modulano un valore lungo una clip                                                                            |
| `transforms-basic`                               | Fondere note in una clip e cancellarle con `preTransforms`; l'intera guida alle trasformazioni in small model mode                                            |
| `library`                                        | Usare i risultati della ricerca nella libreria: verificare che un tag corrisponda alla cartella del file e caricare un risultato in una clip o in un Simpler  |
| `devices`                                        | Percorsi dei dispositivi, limiti di VST/AU e plug-in aggiunti con [controllo completo](/guide/plugins)                                                        |
| `plugins-and-max-devices`                        | Caricare plug-in VST/AU, dispositivi Max for Live e preset, inviato solo mentre il [Remote Script](/guide/remote-script) di Producer Pal è in esecuzione      |
| `devices-write`                                  | Come i valori dei parametri si agganciano in scrittura, costruire strumenti Simpler e Drum Rack, caricare campioni e raggiungere i MIDI CC tramite CC Control |
| `specialized-devices`                            | I controlli extra esposti da specifici dispositivi nativi (Drift, Wavetable, EQ Eight…)                                                                       |
| `clip-listening`                                 | Quando ascoltare una clip e quando misurarla con il PPal Listener o con il codice, inviato solo mentre [sample audio](/features/tools#sample-audio) è attivo  |
| `mix-listening`                                  | Misurare le tracce con il PPal Listener per consigli sul mix, inviato solo mentre il [Remote Script](/guide/remote-script) di Producer Pal è in esecuzione    |
| `arrangement`                                    | Cosa significa una posizione nell'Arrangiamento: divisione metrica del brano o della clip                                                                     |
| `arrangement-write`                              | Spostare e dividere le clip sulla timeline dell'Arrangiamento, e le take lane                                                                                 |
| `arrangement-basic`                              | Cos'è una take lane e come la indica un percorso, in small model mode                                                                                         |
| `automation`                                     | Leggere gli inviluppi di automazione delle clip, inviato solo mentre il [Remote Script](/guide/remote-script) di Producer Pal è in esecuzione                 |
| `automation-write`                               | Scrivere gli inviluppi di automazione delle clip e convertire clip audio in una nuova traccia, con la stessa condizione sul Remote Script                     |
| `object-paths` / `object-paths-basic`            | Indicare tracce e scene tramite percorso: `t0`, `s0`, `rt0`, `mt`, le forme con `+` che creano, e come un numero che dici corrisponde a uno di essi           |
| `working-with-live`                              | Abitudini in Sessione e in Arrangiamento, riproduzione, l'ordine delle chiamate che dipendono l'una dall'altra e consigli generali per fare musica            |
| `context-standard` / `context-basic`             | [Contesto e memoria](/guide/context): i livelli di progetto, globale e di memoria                                                                             |
| `history`                                        | Annulla e ripeti con il tool Manage: cos'è un passaggio, e che deve dire cosa annulla e chiedere prima se potresti aver fatto modifiche                       |
| `getting-help`                                   | Cosa dirti quando una richiesta va oltre le possibilità di Producer Pal                                                                                       |
| `getting-help-basic`                             | I limiti sull'audio che vale la pena dire esplicitamente, in small model mode                                                                                 |
| `barbeat-standard` / `barbeat-basic`             | La guida alla notazione delle note bar\|beat (notazione predefinita)                                                                                          |
| `barbeat-standard-write` / `barbeat-basic-write` | La sintassi bar\|beat usata solo per _scrivere_ note: ripetizioni, parentesi, copia delle battute, esempi                                                     |
| `stark-standard` / `stark-basic`                 | La guida alla notazione delle note stark                                                                                                                      |
| `stark-standard-write` / `stark-basic-write`     | Sigle degli accordi stark (`Am`, `G7`, `Ebm7`), solo in input, perché la rilettura restituisce le note letterali                                              |
| `midi-json`                                      | La guida alla notazione delle note midi-json                                                                                                                  |

::: warning Nomi dei frammenti cambiati nella 2.1.0

I frammenti `core-*` (`core-transforms`, `core-devices`,
`core-context-standard`, …) sono stati ridivisi nell'elenco qui sopra, e
`midi-json-standard` / `midi-json-basic` sono stati unificati in un unico
`midi-json`. Se ne avevi personalizzato uno, il suo file in
`~/.producer-pal/skills/` non viene più usato. Producer Pal lo segnala nella
vista **Preview** delle skill e nella finestra di Max. Copia le tue modifiche
nel nuovo frammento che ora copre quel materiale ed elimina il vecchio file.

Anche le guide alle notazioni sono state divise in due: i frammenti `-write` qui
sopra sono stati ricavati da `barbeat-standard`, `barbeat-basic`,
`stark-standard` e `stark-basic`. Una sostituzione di uno di questi viene ancora
caricata, ma contiene una copia del materiale sulla scrittura che ora è
distribuito a parte, quindi il modello lo legge due volte. Producer Pal lo
segnala sul frammento stesso nell'editor delle skill, oltre che nella vista
**Preview**. Elimina le sezioni duplicate dalla tua sostituzione, oppure
sostituisci anche il relativo frammento `-write`.

:::

## Modificare i frammenti {#editing-fragments}

**Nell'interfaccia di chat:** apri l'[editor del contesto](/guide/context) (il
pulsante **Context** nell'intestazione) e passa alla scheda **Skills**. Scegli
un frammento dal menu a tendina. Sono elencati per nome del file (`devices.md`),
il nome usato dalla loro riga `@include`, con il titolo e la spiegazione del
frammento accanto. Si apre mostrando la versione predefinita di Producer Pal, e
scriverci dentro la trasforma in una tua sostituzione, che si salva
automaticamente mentre scrivi. Il pulsante del cestino ripristina un frammento,
eliminando la tua sostituzione. La casella **Include** accanto al menu a tendina
esclude del tutto un frammento dalle skill. Nel menu a tendina, ✕ indica un
frammento disattivato, ✎ uno personalizzato e ⚠ uno la cui versione integrata è
cambiata da quando l'hai copiato. **Preview** mostra le skill completamente
assemblate, esattamente come le riceverà l'AI. Vedi
[Contesto e memoria](/guide/context#skills) per gli screenshot.

**Su disco:** le sostituzioni sono semplici file Markdown in
`~/.producer-pal/skills/`, con il nome del frammento (`devices.md`,
`standard.md`, …). La presenza del file è la sostituzione; elimina il file per
ripristinare. Un frammento si disattiva con una riga `enabled: false` nel
frontmatter del suo file, quindi un frammento disattivato senza sostituzione è
un file che contiene solo:

```
---
enabled: false
---
```

Modificali con qualsiasi editor. L'interfaccia di chat e i client MCP esterni
recepiscono le modifiche dalla conversazione successiva.

### La direttiva `@include` {#the-include-directive}

Nel documento **Full skills**, una riga come:

```
@include "./devices.md"
```

viene sostituita da quel frammento (la tua sostituzione se presente, altrimenti
quello integrato). Alcune regole:

- `{notation}` in un nome viene sostituito dalla notazione attiva, ad esempio
  `@include "./{notation}-standard.md"` diventa `barbeat-standard.md` per
  impostazione predefinita.
- **Gli include non si annidano.** Solo il documento Full skills può includere
  frammenti; un `@include` dentro un frammento viene saltato con un avviso. È
  questo che rende affidabile il principio "elimina questa riga, risparmia
  questi token": una riga corrisponde sempre esattamente a un frammento.
- Un include che indica un frammento inesistente non produce nulla, con un
  avviso perché un errore di battitura (o un frammento rinominato da un
  aggiornamento) non accorci le tue skill senza che tu te ne accorga.
- Puoi includere file tuoi: metti `my-style.md` in `~/.producer-pal/skills/` e
  aggiungi `@include "./my-style.md"` al documento Full skills.
- Le sottocartelle funzionano: un file in
  `~/.producer-pal/skills/drums/backbeat.md` si include con
  `@include "./drums/backbeat.md"`.
- I nomi sono limitati alla cartella delle skill, quindi un riferimento non può
  uscirne con `..`, `~` o una `/` iniziale.

## Ridurre le skill che non ti servono {#trimming-skills-you-don-t-need}

::: tip Disattivare un tool riduce già le sue skill

I frammenti sono divisi in base ai tool, quindi disattivare un tool elimina
automaticamente il frammento che lo insegna, ovunque tu l'abbia disattivato: la
scheda Tools nell'[interfaccia di chat](/guide/chat-ui#tools) (per preset e per
subagente), oppure l'elenco di tool con cui è configurato un client MCP esterno.
Disattiva la ricerca nella libreria e la guida alla libreria sparisce dalle
skill di quella conversazione. Conta anche la direzione: una conversazione che
può leggere le clip ma non crearle né aggiornarle mantiene il formato delle note
bar\|beat ed elimina la sintassi usata solo per scrivere note. Ricorri alla
riduzione manuale qui sotto per le aree che vuoi eliminare pur mantenendo il
tool.

:::

Se non usi mai un'intera area di Producer Pal, togli le sue istruzioni: scegli
quel frammento nella scheda Skills e deseleziona **Include**. Tutto ciò che
mantieni continua a seguire le versioni integrate, e disattivare un frammento
conserva qualsiasi sostituzione tu abbia scritto per esso, quindi se riselezioni
la casella torna com'era.

| Se non…                                                           | Disattiva                                                                                                                                                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Usi mai ratchet, echi o modulazione con forme d'onda              | `transforms-generative`                                                                                                                                                                    |
| Modifichi, elimini o cancelli mai note già presenti in una clip   | `transforms-editing`                                                                                                                                                                       |
| Usi mai swing, quantizzazione o calcoli sui valori delle note     | `transforms-expressions` **e** `transforms-generative`                                                                                                                                     |
| Usi mai le trasformazioni per modificare note o parametri audio   | `transforms-core` **e** gli altri frammenti `transforms-`; l'area va eliminata tutta insieme                                                                                               |
| Cerchi mai nella libreria di Live con l'AI                        | `library`                                                                                                                                                                                  |
| Modifichi mai Drift, Wavetable, EQ Eight… con l'AI                | `specialized-devices`                                                                                                                                                                      |
| Costruisci mai strumenti Simpler o Drum Rack con l'AI             | `devices-write`                                                                                                                                                                            |
| Tocchi mai i dispositivi con l'AI                                 | `devices`, `devices-write`, `plugins-and-max-devices` **e** `specialized-devices`                                                                                                          |
| Lasci mai che l'AI sposti clip o registri take nell'Arrangiamento | `arrangement-write`                                                                                                                                                                        |
| Lavori mai nella Vista Arrangiamento con l'AI                     | `arrangement` **e** `arrangement-write`                                                                                                                                                    |
| Usi mai il contesto del progetto o globale o la memoria           | `context-standard`                                                                                                                                                                         |
| Chiedi mai nuove note MIDI, ma vuoi comunque che vengano rilette  | la parte di scrittura per la tua notazione e modalità (ad esempio `barbeat-standard-write`, `stark-basic-write`); midi-json non ne ha, perché è lo stesso formato in entrambe le direzioni |
| Scrivi o modifichi mai note MIDI                                  | la guida alla notazione che usi, parte di scrittura compresa (ad esempio `barbeat-standard` **e** `barbeat-standard-write`)                                                                |

Le stesse riduzioni a mano: sostituisci il frammento **Full skills (standard)**
ed elimina la riga `@include` di un frammento. È la strada da seguire quando
vuoi anche riordinare le sezioni o aggiungerne di tue, ed è l'unico modo per
ridurre i documenti Full skills stessi. Questi non hanno la casella **Include**,
perché disattivarne uno lascerebbe l'AI senza alcuna skill.

::: warning Alcuni frammenti ne richiedono un altro

Alcuni frammenti insegnano un vocabolario la cui sintassi si trova altrove. Le
altre guide alle trasformazioni si basano tutte su `transforms-core`; mantenere
`transforms-generative` senza di esso lascia l'AI a conoscere `ratchet()` e le
forme d'onda ma non la struttura di una trasformazione, il che è peggio che
eliminarle tutte. `devices-write`, `plugins-and-max-devices` e
`specialized-devices` dipendono tutti allo stesso modo da `devices`, così come
`arrangement-write` da `arrangement` e `automation-write` da `automation`. Anche
la parte di scrittura di ogni notazione dipende dalla sua guida:
`barbeat-standard-write` da `barbeat-standard`, `stark-basic-write` da
`stark-basic` e così via. Ecco perché le righe qui sopra vanno dal più specifico
al più generale e dicono quali frammenti vanno insieme.

`time-and-values` è il più ampio: definisce le unità in cui conta tutto il
resto, oltre alla convenzione delle ottave (C3 = MIDI 60). La guida bar|beat,
`transforms-core`, `devices` e `working-with-live` si appoggiano tutti su di
esso, quindi è meglio lasciarlo attivo.

Se elimini un frammento di cui un altro ha bisogno, Producer Pal te lo dice: la
vista **Preview** delle skill mostra un avviso, e lo stesso fa la finestra di
Max.

:::

::: tip Controlla il risultato

Dopo le modifiche, usa la vista **Preview** della scheda Skills per vedere il
documento assemblato, e avvia una nuova conversazione perché la modifica abbia
effetto. L'anteprima usa per impostazione predefinita **Enabled tools only**, la
vista filtrata che riceve una chat; deselezionala per vedere il documento
completo, cioè quello che riceve un client MCP esterno con tutti i tool attivi.

:::

::: warning Cosa blocca la sostituzione del documento Full skills

Sostituire `standard` blocca _l'elenco stesso_ alla tua copia: se una release
futura aggiunge un nuovo frammento, il tuo documento non lo includerà finché non
lo ripristini o non lo copi di nuovo. I frammenti che includi ancora con
`@include` non ne sono toccati; continuano a usare le versioni integrate più
recenti. Per cambiare ciò che _dice_ una sezione, sostituisci quel frammento
invece del documento Full skills.

:::

::: details Small model mode

Small model mode usa il documento `basic`, che è già molto ridotto: include la
guida alla notazione e la sua parte di scrittura, `object-paths-basic`,
`transforms-basic`, `arrangement-basic`, il frammento del contesto e
`getting-help-basic`, e scrive direttamente un breve elenco di regole generali.
Per personalizzarlo, sostituisci `basic` (o i frammenti `*-basic` per notazione,
percorsi degli oggetti, trasformazioni, arrangiamento, contesto e getting-help)
allo stesso modo.

:::
