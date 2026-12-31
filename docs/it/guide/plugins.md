---
title: Controllo completo dei plug-in con l'AI
description:
  Fai leggere, impostare e automatizzare a Producer Pal ogni parametro di un
  plug-in VST3, AU o VST2, senza mappature manuali. Requisiti, cosa va e limiti.
sourceHash: "ad3a3062f0f35874"
---

# Controllo completo dei plug-in {#full-plug-in-control}

Live permette a Producer Pal di raggiungere solo i parametri dei plug-in che
mappi a mano in modalità Configure (vedi
[Limitazioni](/features/limitations#vst-au-plug-in-internals-can-t-be-controlled-directly)).
Un plug-in aggiunto con **controllo completo** non ha questo limite: l'AI può
leggere, impostare e automatizzare ogni parametro, senza mappature.

Funziona caricando il plug-in dentro un wrapper, un dispositivo Max for Live
personalizzato che si installa insieme a Producer Pal.

Chiedilo quando aggiungi un plug-in, ad esempio "aggiungi Serum 2 alla traccia
del basso con controllo completo". L'AI lo usa anche da sola quando le chiedi di
impostare o automatizzare i parametri di un plug-in.

Il compromesso riguarda l'automazione: un parametro ha bisogno di uno degli slot
del wrapper prima di poter essere automatizzato, e Live mostra le corsie come
"Slot 001" e così via invece del nome del parametro. Vedi
[Automazione](#automation) più sotto.

## Cosa ti serve {#what-you-need}

- Il [Remote Script](/guide/remote-script)
- Live 12.4 o successivo
- I due dispositivi wrapper, **PPal Plug-in Effect** e **PPal Plug-in
  Instrument**. Si installano con Producer Pal, nella tua Libreria Utente. Se ne
  manca uno, installalo dall'interfaccia di chat in **Settings → Installation**,
  oppure chiedi all'AI di installare Producer Pal. Il browser di Live può
  metterci qualche secondo a vederli.

## Cosa funziona {#what-works}

- **Formati:** strumenti ed effetti VST3, AU e VST2. Quando un plug-in è
  installato in più formati, Producer Pal usa VST3, poi AU, poi VST2. Chiedi un
  formato per nome per caricare quello al suo posto.
- **Ogni parametro**, letto e impostato nelle unità del plug-in, con un numero o
  con il testo che mostra (`"1/16"`, `"-6 dB"`). Un valore che il plug-in non
  mostra mai, o uno in un'unità che non usa (`"500 ms"` su una frequenza), viene
  rifiutato, indicando cosa mostra invece. Un'unità sbagliata può
  [passare inosservata](/support/known-issues#a-value-in-the-wrong-unit-can-be-set-without-a-warning)
  sulle impostazioni che mostrano numeri semplici o durate di note. Quando un
  plug-in dà lo stesso nome a più parametri, Producer Pal numera le ripetizioni:
  "Attack", "Attack (2)".
- **Automazione:** l'AI può automatizzare i parametri del plug-in nelle clip.
  Vedi [Automazione](#automation) più sotto.
- **Finestra del plug-in:** il wrapper ha un pulsante **Open Plug-in** che apre
  la finestra del plug-in. Se rinomini il dispositivo, il wrapper mostra anche
  il nome del plug-in accanto al pulsante.
- **Salvataggio:** le impostazioni del plug-in si salvano con il tuo Set, e una
  traccia o un dispositivo duplicato le mantiene.
- **Rack:** un plug-in con controllo completo può stare in una catena di un
  rack.
- **Latenza:** Live compensa la latenza del plug-in e la segue quando il plug-in
  la cambia.

## Limiti {#limits}

- **Un plug-in già presente nel tuo Set non può passare al controllo completo,
  né tornare indietro.** L'API di Live non può leggere né impostare le
  impostazioni di un plug-in caricato normalmente, quindi non verrebbero
  trasferite. Per passare, salva un preset nella finestra del plug-in, chiedi
  all'AI di aggiungere il plug-in nell'altro modo, carica il preset nel nuovo ed
  elimina il vecchio.
- **Un plug-in installato mentre Live è aperto** può comparire nel browser di
  Live prima che sia nel database dei plug-in di Live. Riavvia Live per
  aggiungere un nuovo plug-in VST3 o VST2 con controllo completo.
- **Solo stereo.** Live riceve le prime due uscite di uno strumento
  multi-uscita, e un effetto non riceve ingresso sidechain.
- **Solo ciò che il plug-in espone.** Producer Pal raggiunge i parametri che un
  plug-in offre a un host. Tutto il resto, compreso il caricamento dei preset
  del plug-in, è solo nella finestra del plug-in.
- **Non supportati:** plug-in AUv3, plug-in shell VST2 (come WaveShell di Waves)
  ed effetti MIDI AU.
- **Un plug-in che ignora il suo stato salvato** all'apertura del Set resta con
  quello stato finché non modifichi il plug-in: la tua modifica viene salvata,
  sopra il suono salvato. Se suona male, riapri il Set prima di cambiare
  qualsiasi cosa.
- **L'annullamento** ripristina tutto lo stato precedente del plug-in in una
  volta, non un parametro alla volta.
- **Impostare un valore fa scorrere il parametro.** Per impostare un valore
  nelle unità del plug-in, Producer Pal sposta per un attimo il parametro lungo
  la sua escursione per trovarlo, cosa che potresti sentire se il suono passa
  dal plug-in. Un parametro pulsante, come "Next Preset", reagirebbe a ogni
  passo, quindi [alcuni sono bloccati](#blocked-parameters).
- **Condividere un Set:** l'altra persona ha bisogno di Max for Live, del
  plug-in e del dispositivo wrapper. **Collect All and Save** di Live copia i
  wrapper usati dal Set nella sua cartella di progetto, purché l'opzione della
  Libreria Utente sia attiva (l'impostazione predefinita di Live). Quelle copie
  impediscono di aggiungere nuovi plug-in con controllo completo in quel Set:
  vedi
  [Problemi noti](/support/known-issues#full-control-fails-after-collect-all-and-save).

## Parametri bloccati {#blocked-parameters}

Alcuni plug-in, come quelli di Arturia, hanno parametri che funzionano come
pulsanti: preset successivo, o aggiungi ai preferiti. Impostarne uno lo
premerebbe più di 100 volte, quindi Producer Pal si rifiuta di impostare
qualsiasi parametro con "preset" nel nome.

Puoi cambiare cosa viene bloccato in `~/.producer-pal/settings.json`. Apri il
file in un editor di testo, o crealo se non esiste, e mantieni tutto ciò che
contiene già:

```json
{
  "blockedPluginParams": ["preset", "randomize"]
}
```

- Un parametro è bloccato quando il suo nome contiene una di queste parole, in
  maiuscolo o minuscolo.
- La tua lista sostituisce quella predefinita, quindi tieni `"preset"` al suo
  interno, a meno che tu non voglia impostare i parametri dei preset. Una lista
  vuota (`[]`) non blocca nulla.
- Per applicare una modifica, clicca su **Stop** e poi su **Start** nella scheda
  **Setup** del dispositivo. Una lista non utilizzabile viene segnalata nella
  console di Max.
- Servono i dispositivi wrapper di Producer Pal 2.7.0 o successivo.
- L'[automazione](#automation) scritta con semplici valori da 0 a 1 funziona
  ancora, perché non cerca il valore. I valori nelle unità del plug-in sono
  bloccati.

## Automazione {#automation}

Chiedi a Producer Pal di automatizzare un parametro per nome, ad esempio "fai
salire il cutoff lungo tutta la clip". Live può automatizzare solo i propri
parametri, quindi il wrapper ha 128 slot di automazione, e Producer Pal ne
assegna uno a ogni parametro che automatizzi. Puoi anche
[assegnare uno slot tu stesso](#assign-a-slot-yourself-with-map). In entrambi i
casi, puoi modificarne la corsia a mano.

- **Live mostra i nomi degli slot**, come "Slot 002", nel selettore
  dell'automazione, nelle intestazioni delle corsie, nell'editor degli inviluppi
  della clip e su Push. Per disegnare l'automazione a mano, guarda il pannello
  del wrapper: le sue manopole mostrano gli slot 16 alla volta (scegli una
  pagina con le schede), ciascuna etichettata con lo stesso nome dello slot e il
  parametro che controlla.
- **Le manopole del pannello si comportano come quelle del plug-in.** Una
  manopola mostra il valore attuale del parametro, qualunque cosa l'abbia mosso,
  e girarla cambia il parametro e il suo slot. Le manopole degli slot non
  assegnati sono disattivate.
- **Tutti i 128 slot sono sempre elencati** nel selettore dell'automazione.
- **Le corsie mostrano da 0 a 100%**, non le unità del plug-in.
- **Chiedi nelle unità del plug-in**, ad esempio "porta il cutoff da 500 Hz a 2
  kHz con una rampa". Per trovare dove si trovano quei valori, Producer Pal
  sposta il parametro per un istante e lo rimette a posto, cosa che potresti
  sentire se il Set è in riproduzione.
- **Gli slot seguono la finestra del plug-in.** Gira una manopola o carica un
  preset lì e anche il suo slot in Live si sposta, appena ti fermi. Annullarlo
  richiede due passaggi: il primo ripristina gli slot e il plug-in, e il secondo
  può sembrare non fare nulla (ripristina lo stato salvato del plug-in). Uno
  slot con automazione mantiene la sua automazione, e una modifica fatta mentre
  Live suona non viene copiata nel suo slot.
- **Mentre Live suona**, una modifica nella finestra del plug-in a un parametro
  automatizzato potrebbe non salvarsi con il Set finché non fai un'altra
  modifica con Live fermo. Un cambio di programma mentre l'automazione si muove
  si salva qualche secondo dopo che ti fermi, con
  [un'eccezione](/support/known-issues#a-preset-picked-right-after-automated-playback-may-not-be-saved).

Questa automazione segue le stesse regole di qualsiasi altra
[automazione delle clip](/guide/automation). Il wrapper deve trovarsi sulla
traccia della clip stessa.

### Assegna uno slot tu stesso con Map {#assign-a-slot-yourself-with-map}

1. Ferma la riproduzione e clicca su **Open Plug-in** per aprire la finestra del
   plug-in.
2. Attiva **Map** nel pannello del wrapper.
3. Clicca su una manopola nel pannello. Un bordo indica che è in attesa di un
   controllo.
4. Muovi un controllo nella finestra del plug-in. La manopola prende quel
   parametro.

La manopola resta in attesa, quindi se hai scelto il controllo sbagliato,
muovine semplicemente un altro. Quando hai finito, clicca su un'altra manopola
per assegnare lo slot successivo, oppure disattiva **Map**. Caricare un preset
mentre una manopola è in attesa può cambiarne anche il parametro.

Per liberare uno slot, clicca sulla sua manopola con **Map** attivo, poi clicca
sulla **X** rossa. La sua automazione resta in Live, ma non fa nulla finché non
assegni di nuovo lo slot.

Un controllo che ha già uno slot non viene scelto di nuovo. Le manopole del
pannello non si possono girare mentre **Map** è attivo.
