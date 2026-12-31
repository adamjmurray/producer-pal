---
title: "Il ponte: JSON sui cavi di patch"
description:
  Come Producer Pal collega il suo server MCP in Node.js al motore della Live
  API in un unico dispositivo Max for Live, inviando JSON sui cavi di patch di
  Max.
sourceHash: "d2f1a433bcfff40c"
---

# Il ponte: JSON sui cavi di patch {#the-bridge-json-over-patch-cables}

[In esecuzione dentro Ableton Live](/how-it-works/running-inside-live) spiega
_perché_ Producer Pal unisce un server Node.js e l'intera API di Live in un
unico dispositivo Max for Live. Qui vediamo come comunicano davvero: due runtime
JavaScript separati che si scambiano **JSON sui cavi di patch di Max**.

## Due runtime in un dispositivo {#two-runtimes-in-one-device}

Dentro il dispositivo Producer Pal ci sono due oggetti JavaScript collegati tra
loro nella patch di Max:

- **`node.script`** esegue `mcp-server.mjs`, il server MCP completo in
  **Node.js**. È qui che si connette l'AI, qui ci sono i pacchetti npm e la
  rete, ma **non** ha accesso alla Live API.
- **`v8`** esegue `live-api-adapter.js`, un motore JavaScript con **accesso
  diretto alla Live API**, ma senza Node.js, senza npm e senza rete.

Nessuno dei due può chiamare direttamente l'altro. L'unica cosa che li collega è
la patch di Max stessa: **cavi di patch** che trasportano messaggi Max avanti e
indietro. Quindi ogni richiesta e ogni risposta è un messaggio Max inviato lungo
un cavo da un runtime all'altro.

Un messaggio Max è una lista di "atomi" (simboli e numeri). Per far passare una
chiamata a un tool su quel filo, Producer Pal serializza tutto in **stringhe
JSON** e le spedisce come atomi.

Ecco la vera patch di primo livello:

![La patch Max principale di Producer Pal, con gli oggetti node.script e v8 collegati tra loro](/img/main-max-patch.png)

`node.script ./mcp-server.mjs` e `v8 ./live-api-adapter.js` sono vicino al
centro, con i cavi di patch che li collegano. Il resto è l'impianto del
dispositivo stesso: gli oggetti **`s ---…`** (send) e **`r ---…`** (receive)
sono connessioni senza fili verso le altre schede del dispositivo (**Context** e
**Setup**) e verso il display di stato del server (il subpatcher `p node-status`
mostrato come bpatcher). Il ponte vero e proprio è solo la coppia `node.script`
↔ `v8`.

## Un viaggio di andata e ritorno {#a-round-trip}

Quando l'AI chiama un tool, ecco il percorso dei dati:

1. **Node → V8 (richiesta).** Il server MCP emette un messaggio Max:

   ```
   mcp_request  <requestId>  <toolName>  <argsJSON>  <contextJSON>
   ```

   Il `requestId` è un UUID che serve ad abbinare la risposta finale alla
   promise in attesa. La patch instrada questo messaggio verso l'handler
   `mcp_request()` dell'oggetto `v8`.

2. **V8 fa il lavoro.** Analizza il JSON, esegue il tool sulla Live API (lancia
   clip, scrive note, legge tracce, qualunque cosa sia stata chiesta) e
   costruisce un oggetto risultato.

3. **V8 → Node (risposta).** Riserializza il risultato in JSON e lo rimanda
   indietro come messaggio `mcp_response`, che il server abbina al `requestId`
   originale e restituisce all'AI.

Concettualmente semplice. Due cose lo rendono più difficile di quanto sembri.

## Problema 1: i messaggi hanno una lunghezza massima {#problem-1-messages-have-a-maximum-length}

Un singolo atomo di un messaggio Max non può essere lungo a piacere. C'è un
limite rigido intorno ai **32.767 byte** di UTF-8 (un carattere giapponese ne
occupa 3, un'emoji 4). La maggior parte delle risposte resta ben al di sotto: il
[formato `compact`](/guide/optimizing#keep-responses-compact) predefinito è
ottimizzato per i token, e i tool di lettura restituiscono solo la lista
`include` richiesta. Ma una lettura abbastanza grande ci arriva comunque, come
una clip con migliaia di note. Inviala come un solo atomo e Max la tronca senza
avvisare, corrompendo il messaggio.

Per questo il lato V8 **divide in blocchi** la stringa JSON prima di inviarla,
in pezzi abbastanza piccoli da passare sul filo:

```
MAX_CHUNK_SIZE = 10000   // UTF-16 units: at most 30,000 bytes, whatever the text
MAX_CHUNKS     = 300     // up to ~3 MB per response
```

`planChunks()` taglia il JSON da sinistra a destra in blocchi (senza mai
spezzare un'emoji a metà) e li invia come **più atomi in un unico messaggio**.
Il ricevente li riunisce con un semplice `join("")`. Questo si basa su una
garanzia che Max ci dà: gli atomi di un singolo messaggio arrivano **nell'ordine
in cui sono stati inviati**, quindi non servono numeri di sequenza per ogni
blocco.

Se una risposta dovesse aver bisogno di più di 300 blocchi (~3 MB), Producer Pal
si rifiuta di inviare un blob corrotto e sostituisce il contenuto con un chiaro
errore "risposta troppo grande". (Trovi la logica di suddivisione in
[`mcp-responses.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/shared/mcp-responses.ts).)

## Problema 2: portare gli avvisi sulla risposta giusta {#problem-2-getting-warnings-onto-the-right-response}

Il secondo problema è più sottile. Mentre un tool è in esecuzione, il codice V8
può voler avvisare l'AI di qualcosa, per esempio di un parametro deprecato che
ha comunque accettato. Un avviso non fa fallire la chiamata, quindi deve
arrivare all'AI come parte della risposta.

Ma c'è un problema: **l'output di log e di errore di un runtime non viaggia sui
cavi di patch.** Quando l'oggetto `v8` scrive nella console di Max, quel testo
va nella finestra di Max. Non fa parte di nessun messaggio che esce
dall'oggetto, quindi gli avvisi vanno raccolti di proposito e **cuciti nel
messaggio di risposta** prima che torni a Node.

La parte difficile è capire _quale_ risposta. Una chiamata a un tool non è
l'unica cosa in esecuzione: le chiamate parallele sono normali, e parte della
gestione interna di Producer Pal viene eseguita dopo che una risposta è già
partita. Un avviso aggiunto alla prima risposta che capita di uscire è peggio di
nessun avviso: informa una richiesta di un errore commesso da un'altra.

Per questo `emitWarning()` affida ogni avviso alla richiesta in corso, che lo
mette da parte e lo aggiunge alla **propria** risposta (vedi
[`v8-warning-capture.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/shared/max/v8-warning-capture.ts)).
V8 è single-thread, quindi tenerlo puntato sulla richiesta giusta si riduce a
poche regole: una richiesta si riafferma dopo ogni `await` che esegue, ogni
attesa che lascia girare un'altra richiesta (un viaggio di andata e ritorno
verso Node o una breve pausa) esce dalla richiesta e ci rientra alla ripresa, e
una richiesta che ha già risposto non torna mai a essere quella corrente. Quando
non c'è niente in corso non c'è una risposta a cui aggiungere l'avviso, quindi
l'avviso va nella console di Max: un pubblico reale, e il risultato di nessun
altro tool viene inquinato.

Gli avvisi passano **dentro il JSON della risposta**, in una loro lista
`warnings`, quindi vengono divisi in blocchi insieme a tutto il resto. Dopo
l'ultimo blocco, V8 aggiunge un marcatore che indica che il messaggio è
completo:

```
$$___END_OF_CHUNKS___$$
```

Quindi il messaggio di risposta completo che torna al server Node è fatto così:

```
mcp_response  <requestId>  <chunk1> <chunk2> … <chunkN>   $$___END_OF_CHUNKS___$$
└─ message ─┘ └─ id ─────┘ └─ JSON, warnings included ──┘ └──── end marker ─────┘
```

Il lato Node poi lo smonta:

- Tutto ciò che sta **prima** del marcatore sono blocchi JSON → li riassembla e
  chiama `JSON.parse()`.
- La **lista `warnings`** si ricava dal JSON analizzato → ogni avviso viene
  aggiunto alla risposta come blocco di testo `WARNING:`, con le ripetizioni
  raggruppate in un conteggio `(xN)`.

Così gli avvisi emessi mentre si parla con la Live API diventano testo che l'AI
legge, non messaggi persi nella console di Max. Il marcatore serve anche come
controllo di integrità: se manca, il ricevente lancia un errore esplicito invece
di analizzare un messaggio malformato.

È più meccanismo di quanto servirebbe a un singolo processo, ed è ciò che
permette a [un solo dispositivo](/how-it-works/running-inside-live) di offrire
un server Node.js e il controllo di Live in tempo reale allo stesso tempo.
