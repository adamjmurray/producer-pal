---
title: Automazione delle clip
description:
  Chiedi a Producer Pal di automatizzare volume, pan, mandate e parametri dei
  dispositivi nelle clip di Sessione e Arrangiamento. Cosa può fare, cosa no e
  come chiederlo.
sourceHash: "77ae53245eeb256d"
---

# Automazione delle clip {#clip-automation}

Producer Pal può leggere e scrivere l'automazione delle tue clip: **volume**,
**pan** e **mandate** del mixer, e **parametri dei dispositivi**. Chiedila a
parole semplici, come "fai entrare il pad in dissolvenza nelle prime quattro
battute".

Serve il [Remote Script](/guide/remote-script). Per scrivere l'automazione serve
anche Live 12.4 o successivo. Su Live 12.3 la lettura e la cancellazione
funzionano comunque.

## Clip di Sessione {#session-clips}

Una clip di Sessione contiene la propria automazione (gli inviluppi della clip).
Producer Pal può leggerla, scriverla e cancellarla, e l'automazione segue la
clip quando la duplichi.

Una lettura ti dice quando gli inviluppi di una clip audio senza Warp non
verranno riprodotti, e quando una clip ha inviluppi che Producer Pal non vede
(modulazione, Gain o MIDI CC).

## Clip dell'Arrangiamento {#arrangement-clips}

Puoi scrivere l'automazione anche sulle clip dell'Arrangiamento.
Nell'Arrangiamento l'automazione appartiene alla _traccia_, non alla clip,
quindi Producer Pal scrive la corsia di automazione della traccia esattamente
sull'intervallo della clip. Ne derivano alcune cose:

- **Non può rileggere i punti né cancellarla.** L'API di Live non mostra
  l'automazione dell'Arrangiamento di una traccia (Producer Pal può sapere quali
  parametri hanno una corsia). Per cambiarla, scrivila di nuovo: così
  sovrascrivi la corsia sull'intervallo della clip. Dopo la fine della clip, la
  corsia torna al valore precedente.
- **L'automazione resta sulla traccia.** Se sposti la clip, l'automazione resta
  dov'era. Automatizza l'Arrangiamento per ultimo, quando le clip non si
  spostano più.
- **La clip riceve un nuovo ID.** La clip in sé (note, audio, impostazioni)
  viene mantenuta.
- **Prima disattiva Lock Envelopes.** Con **Options > Lock Envelopes** attivo,
  Live lascia l'automazione dov'è e le scritture di Producer Pal non arrivano
  alla traccia. Producer Pal te lo dice quando se ne accorge, ma non sempre ci
  riesce: se non sembra succedere nulla, controlla questa impostazione. Lo
  stesso vale quando copi una clip di Sessione automatizzata nell'Arrangiamento.

Copiare una clip di Sessione automatizzata nell'Arrangiamento scrive anche la
sua automazione sulla traccia, sull'intervallo della copia. Per ogni parametro
che la clip automatizza, questo sostituisce ciò che la corsia conteneva in quel
punto. Le corsie degli altri parametri, e la corsia fuori dall'intervallo,
vengono mantenute. Una copia più lunga della clip ripete in loop la sua
automazione, come farebbe la riproduzione.

### Automazione scavalcata {#overridden-automation}

Se muovi un parametro a mano, o chiedi un nuovo valore per un parametro che ha
un'automazione nell'Arrangiamento, Live ignora l'intera corsia finché non premi
**Re-Enable Automation**. Producer Pal te lo dice quando una sua scrittura
provoca questo. Scrivere un nuovo inviluppo riattiva per te l'automazione del
parametro.

Più dettagli:
[L'automazione dell'Arrangiamento sostituisce la corsia sulla clip](/features/limitations#arrangement-automation-replaces-the-lane-over-the-clip)
e
[Alcuni spostamenti eliminano gli inviluppi delle clip](/features/limitations#some-moves-drop-clip-envelopes).

## Plug-in con controllo completo {#hosted-plug-ins}

Anche i parametri di un plug-in aggiunto con il
[controllo completo](/guide/plugins) si possono automatizzare. Live li mostra
con nomi di slot generici, come "Slot 002". Vedi
[Controllo completo dei plug-in: automazione](/guide/plugins#automation).

## Espressione per nota (MPE) {#mpe}

Producer Pal può piegare, premere o far scorrere una nota di un accordo mentre
le altre restano ferme. Lo fa con **PPal MPE Adapter**, un effetto MIDI Max for
Live che ha i propri parametri Bend, Pressure e Slide per ogni altezza. Le curve
sono normale automazione della clip su quei parametri.

Oltre al Remote Script e a Live 12.4, ti servono:

- **Uno strumento che supporti MPE**, come Wavetable, sulla stessa traccia dopo
  l'adattatore. L'AI può aggiungere l'adattatore per te.
- **L'adattatore nella tua Libreria Utente.** Si installa con Producer Pal. Se
  manca, installalo da **Settings → Installation** nell'interfaccia di chat,
  oppure chiedi all'AI di installare Producer Pal.
- **Un'estensione del bend corrispondente.** Il **Bend Range** dell'adattatore
  (da 1 a 48 semitoni, 48 di default) deve essere uguale all'estensione del bend
  per nota dello strumento, altrimenti i bend finiscono sull'altezza sbagliata.

Alcune cose da sapere:

- **Una curva appartiene a un'altezza, non a una nota.** Modella ogni nota di
  quell'altezza nella clip mentre è in corso. Se trasponi le note, le curve
  restano sulle vecchie altezze.
- **È pensato per aggiungersi all'MPE già presente nelle note**, registrato da
  un controller o disegnato in Live. Producer Pal non può vedere né modificare
  quell'MPE, e
  [alcune modifiche alle note lo rimuovono](/features/limitations#replacing-a-note-removes-its-mpe).
  Le curve dell'adattatore non sono salvate nelle note, quindi le modifiche alle
  note non le toccano.
- **Copiare la clip su un'altra traccia elimina le curve**, come per qualsiasi
  automazione di un dispositivo. Duplicare l'intera traccia le mantiene.
- **La temporizzazione non è precisa al campione.** I valori si aggiornano ogni
  10 ms.

## Prova a chiedere {#try-asking}

- "Leggi l'automazione della clip nella traccia 2, scena 1."
- "Fai entrare in dissolvenza il volume della clip del pad nelle prime quattro
  battute."
- "Alza gradualmente la frequenza dell'Auto Filter nella clip del basso lungo
  tutte e otto le battute."
- "Sposta lentamente il pan della clip dell'hi-hat da sinistra a destra."
- "Aggiungi un crescendo sulla mandata 1 nell'ultima battuta della clip della
  voce."
- "Cancella l'automazione del volume di quella clip di Sessione."
- "Fai salire di due semitoni solo la nota più alta di quell'accordo durante la
  prima battuta."
- "Aggiungi un lento aumento di pressione sull'E3 nella clip del pad."

## Come viene scritta {#how-it-s-written}

Per i curiosi: l'AI scrive ogni riga di automazione come un parametro più un
elenco di punti, usando le stesse posizioni `bar|beat` delle note. I punti sono
uniti da:

| Unione | Significato                                                                                  |
| ------ | -------------------------------------------------------------------------------------------- |
| `/`    | rampa dritta fino al punto successivo                                                        |
| `_`    | mantiene il valore, poi salta al punto successivo                                            |
| `~N`   | rampa curva, `N` da -1 a 1: sopra la linea dritta quando è positivo, sotto quando è negativo |

Per esempio, `1|1 0 / 3|1 0.8 _ 4|1 0.2 ~0.5 5|1 1` sale da 0 a 0.8 in due
battute, mantiene il valore fino alla battuta 4, salta a 0.2, poi curva fino a 1
alla battuta 5.

- **Un valore semplice è grezzo**, di solito da 0 a 1, non nelle unità che
  mostra Live (un filtro in Hz, una percentuale). Il volume del mixer 0.85
  corrisponde a 0 dB. Il pan va da -1 (tutto a sinistra) a 1 (tutto a destra).
- **Un valore tra parentesi è quello che mostra Live**:
  `1|1 (-12 dB) / 3|1 (0 dB)`, `(2 kHz)`, oppure un'opzione per nome come
  `(High-pass)`. Una rampa tra due di questi valori resta una linea dritta nei
  valori grezzi, quindi potrebbe non sembrare dritta nelle unità di Live.
- **Mod wheel, pitch bend e altri MIDI CC** si automatizzano tramite l'effetto
  MIDI CC Control di Live, posto prima dello strumento. I suoi valori usano
  l'intervallo MIDI (da 0 a 127; pitch bend da -64 a 64), non da 0 a 1.
- **Ogni riga sostituisce l'intero inviluppo di quel parametro.** Su una clip di
  Sessione, una riga vuota lo cancella.
- **Su una clip dell'Arrangiamento**, la battuta 1 è dove inizia la clip. I
  punti scorrono una sola volta lungo la clip, comunque sia impostato il loop.
- **Le clip audio di Sessione devono avere il Warp attivo.** Una clip audio
  senza Warp non può riprodurre inviluppi, quindi la scrittura viene rifiutata
  finché il Warp non è attivo. Le clip dell'Arrangiamento non ne hanno bisogno,
  perché la loro automazione è sulla traccia.

Le impostazioni dei tool sono `include: ["envelopes"]` su
[Read Clip](/features/tools#ppal-read-clip) ed `envelopes` su
[Update Clip](/features/tools#ppal-update-clip). La lettura degli inviluppi
funziona solo sulle clip di Sessione.
