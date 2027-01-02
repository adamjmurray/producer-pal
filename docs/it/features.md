---
title: Funzioni
description:
  "Tutte le funzioni di Producer Pal, il server MCP per Ableton che porta l'AI
  in Ableton Live: 22 tool per tracce, clip MIDI/audio, dispositivi e
  arrangiamenti."
sourceHash: "7ba18e49dfb19d39"
---

# Funzioni {#features}

Producer Pal è un server MCP per Ableton che permette a qualsiasi AI di leggere,
creare e modificare il tuo Live Set. Dici all'AI cosa vuoi e lei usa più di 20
tool per lavorare con tracce, clip, dispositivi e arrangiamento.

Funziona praticamente con qualsiasi AI, inclusa la sua
[interfaccia di chat integrata](/guide/chat-ui), app desktop come
[Claude Desktop](/installation/claude-desktop) e
[ChatGPT](/installation/chatgpt-app), programmi da riga di comando e app web.
Gli agenti di programmazione possono usare l'[Agent Skill](/guide/skills)
portabile invece di MCP, e l'[API REST](/guide/rest-api) espone gli stessi tool
tramite semplice HTTP, senza nessuna AI di mezzo.

[Inizia →](/installation)

## Cosa può fare {#what-it-can-do}

- **Tracce e mix**: aggiunge tracce MIDI, audio e di ritorno; imposta gain, pan,
  mandate, routing, monitoraggio, mute/solo/arm, nomi e colori.
  [Tool per le tracce →](/features/tools#track-tools)
- **Clip MIDI**: scrive e modifica le note in una
  [notazione testuale](#custom-music-notation) pensata per i modelli
  linguistici, con intervalli di velocity, probabilità e ritmi complessi, poi le
  rimodella con le [trasformazioni](#transforms).
  [Tool per le clip →](/features/tools#clip-tools)
- **Clip audio**: posiziona campioni, imposta gain, trasposizione e impostazioni
  di warp, rimodella la regione e le dispone sulla timeline. Producer Pal
  gestisce l'audio ma non può ascoltarlo; vedi
  [Limitazioni](/features/limitations). Può
  [inviare il file sorgente di una clip](/features/tools#sample-audio) a un'AI
  in grado di farlo, e con un [PPal Analyzer](#ppal-analyzer) su una traccia può
  [misurare il suono](/features/tools#ppal-read-track) per dare consigli sul
  mix. [Tool per le clip →](/features/tools#clip-tools)
- **Arrangiamento**: posiziona, sposta, divide e duplica le clip lungo la
  timeline, aggiunge localizzatori e impila versioni alternative sulle
  [take lane](#take-lanes). [Tool per le clip →](/features/tools#clip-tools)
- **Automazione**: disegna inviluppi sulle clip per i parametri del mixer e dei
  dispositivi, con rampe, salti e curve. Sulle clip dell'Arrangiamento scrive
  l'automazione della traccia sopra la clip, con dei limiti. Richiede il
  [Remote Script](/guide/remote-script); vedi
  [Automazione delle clip](/guide/automation) e
  [Limitazioni](/features/limitations).
- **Vista Sessione**: crea scene, cattura ciò che sta suonando in una nuova
  scena e assegna a una scena tempo e divisione metrica propri.
  [Tool per le scene →](/features/tools#scene-tools)
- **Dispositivi e strumenti**: aggiunge e controlla strumenti ed effetti nativi
  di Live, crea Drum Rack e strumenti Simpler a partire da campioni, sposta
  dispositivi nei rack e gestisce le variazioni delle macro. I plug-in VST/AU di
  terze parti possono essere aggiunti con [controllo completo](/guide/plugins),
  così ogni parametro è controllabile (Remote Script e Live 12.4+); per uno già
  caricato in Live serve un passaggio di mappatura, vedi
  [Limitazioni](/features/limitations).
  [Tool per i dispositivi →](/features/tools#device-tools)
- **Libreria**: cerca nel browser di Live per nome o tag, esplora la sua
  tassonomia di categorie, ordina i campioni per somiglianza a un campione di
  riferimento ed elenca i plug-in installati (Live 12.4+). Anche le cartelle che
  aggiungi a Posizioni nel browser di Live vengono incluse nella ricerca.
  [Libreria →](/features/tools#ppal-library)
- **Riproduzione**: avvia e ferma la riproduzione in Sessione o Arrangiamento,
  lancia clip e scene, imposta i punti di loop e salta ai localizzatori.
  [Riproduzione →](/features/tools#ppal-playback)
- **Impostazioni e panoramica del progetto**: legge ogni traccia e scena con una
  sola chiamata, con il numero di clip per traccia; cambia tempo, divisione
  metrica e scala. [Tool per il Live Set →](/features/tools#live-set-tools)
- **Contesto e memoria**: note di progetto, preferenze globali e una memoria che
  l'AI costruisce mentre lavori. [Contesto e memoria →](/guide/context)

Tutti i tool, con l'elenco completo dei parametri:
**[Riferimento dei tool →](/features/tools)**

Cosa non può fare (riconoscere o generare audio, vedere i cambi di divisione
metrica, raggruppare tracce): **[Limitazioni →](/features/limitations)**

### PPal Analyzer {#ppal-analyzer}

Un effetto audio complementare che misura una traccia mentre Live suona:
livello, ampiezza stereo, fase e bilanciamento delle frequenze. L'AI usa i
numeri per dare consigli sul mix e chiede prima di aggiungerne uno. Per
impostazione predefinita resta l'ultimo dispositivo della traccia, quindi misura
tutti gli altri. [Read Track →](/features/tools#ppal-read-track)

## Notazione MIDI {#custom-music-notation}

Producer Pal dà all'AI una notazione musicale testuale in cui comporre, invece
dei dati grezzi delle note MIDI, così può tradurre "battuta 3, movimento 2"
nella posizione giusta in una clip o sulla timeline dell'arrangiamento. Usata da
[Create Clip](/features/tools#ppal-create-clip),
[Update Clip](/features/tools#ppal-update-clip) e
[Read Clip](/features/tools#ppal-read-clip).

Sono disponibili tre notazioni. L'impostazione del dispositivo sceglie quella
predefinita, e un client può
[cambiarla per singola richiesta](/guide/rest-api#per-request-notation):

- **[`bar|beat`](/features/midi-notation#bar-beat)**: quella predefinita.
  Compatta ed espressiva: le altezze sono nomi (`C3`, `F#4`), il tempo è
  `bar|beat` (`1|1`, `2|3`), le durate sono valori di nota (`n/4`, `n/8`), più
  intervalli di velocity, probabilità e copia di battute.
- **[MIDI JSON](/features/midi-notation#midi-json)**: le note come array JSON
  compatto. La più precisa, e la più facile da generare e analizzare per gli
  agenti di programmazione.
- **[Stark](/features/midi-notation#stark)**: una notazione letterale, che si
  può convertire avanti e indietro senza perdite, con sigle degli accordi e
  righe di batteria basate su eventi, adatta ai modelli piccoli e locali.

[Leggi la guida completa alla notazione →](/features/midi-notation)

## Trasformazioni {#transforms}

Applica modifiche complesse alle clip con espressioni matematiche tramite
[Create Clip](/features/tools#ppal-create-clip),
[Update Clip](/features/tools#ppal-update-clip) e
[Duplicate](/features/tools#ppal-duplicate). Le trasformazioni funzionano allo
stesso modo in ogni notazione. Quando aggiorni o duplichi più clip insieme, una
sola stringa di trasformazione si applica a ogni clip/copia. Usa l'aritmetica su
`clip.index` o `clipseq()` nella stringa per variare da una clip all'altra:

- **Trasformare le note MIDI**: velocity, altezza, timing, durata, probabilità
- **Trasformare le clip audio**: gain, trasposizione
- **Forme**: forme d'onda LFO (`sin`, `cos`, `tri`, `saw`, `square`), rampe,
  curve, randomizzazione con intervalli arbitrari, scelta da insiemi di valori
  (ad es. le note di un accordo)
- **Variabili di contesto**: accedi all'ordine delle note (`note.index`) e ai
  metadati della clip (`clip.duration`, `clip.index`, `clip.position`) nelle
  espressioni
- **Selettori**: punta a intervalli di altezza specifici (ad es. `C3:`,
  `C3-C5:`) o a intervalli di tempo (ad es. `1|1-2|4:`), o a entrambi in
  qualsiasi ordine (ad es. `C3 1|1-2|4:` o `1|1-2|4 C3:`)

[Leggi la guida completa alle trasformazioni →](/features/midi-notation#transforms)

## Percorsi {#paths}

Ogni elemento del tuo Live Set ha un indirizzo breve, contando da 0: `t2` è la
terza traccia, `t2/s3` uno slot clip, `s3` una scena, `rt0` la prima traccia di
ritorno, `mt` la traccia Main, `t1/d0` un dispositivo e `t1/d0/pC1` un pad di
Drum Rack. Le letture riportano un percorso accanto a ogni id e i tool di
scrittura lo accettano, così l'AI può agire su ciò che ha appena letto invece di
cercarlo di nuovo.

Una clip dell'arrangiamento si indica con una posizione sulla timeline:
`t0[5|1]` è la clip che suona alla battuta 5 sulla traccia 0, anche se è
iniziata prima, e `t0/l1[5|1]` quella sulla sua seconda
[take lane](#take-lanes). Una posizione può indicare un localizzatore invece di
contare le battute, `t0[loc:Chorus]`, e resta corretta anche dopo che sposti
quella sezione.

Un `+` indica un punto che non esiste ancora, per creare o spostare: `t+`
aggiunge una traccia in fondo, `s+` una scena, `rt+` una traccia di ritorno, e
più in profondità in un percorso `t0/d+` un dispositivo, `t0/d0/c+` una catena
di rack e `t0/l+` una take lane.

Un dispositivo si può anche indicare per tipo: `t0/inst` è lo strumento della
traccia ovunque si trovi, e `t0/afx0` / `t0/mfx0` il suo primo effetto audio /
MIDI.

## Take lane {#take-lanes}

Le take lane di Live impilano versioni alternative di una clip
dell'arrangiamento nella stessa posizione, e suona solo la take attiva, così
puoi provare varianti senza ingombrare la timeline.

- Una lane fa parte del percorso: `t2/l0` è la prima take lane della terza
  traccia. `t2` da solo è la lane principale. L'AI può creare clip sulle lane,
  impilare copie e spostare clip tra lane e tracce.
- Limiti: fino a 10 take lane per traccia da Producer Pal, e l'API di Live non
  può rimuovere le clip delle take lane. Espandi la freccia delle take lane
  sull'intestazione di una traccia in Live per vederle.

Tutti i dettagli sono nel [riferimento dei tool](/features/tools#take-lanes).

## Controllo in rete {#network-control}

Controlla Ableton Live da un altro computer della tua rete locale attivando
[un'impostazione del dispositivo](/installation/remote-access#local-networks).
Per un controllo completamente remoto, usa i
[tunnel web](/installation/remote-access#web-tunnels).

## Small model mode {#small-model-mode}

Adatta Producer Pal ai modelli AI meno capaci restituendo [skill](#skills)
semplificate e rimuovendo parametri e tool avanzati dagli schemi dei tool (per
esempio [Manage](/features/tools#ppal-manage)). È un lavoro di ricerca e
sviluppo in corso, con l'obiettivo di rendere i
[modelli locali](/installation/choose-local) utilizzabili in modo completamente
offline, gratuito e privato. Attivala nella
[scheda Setup del dispositivo](/guide/device#behavior) (il valore predefinito
che usano i client MCP), nelle impostazioni
dell'[interfaccia di chat](/guide/chat-ui) oppure per un singolo client MCP con
il [flag `--small-model-mode`](/guide/npx-cli#flags). Anche una singola
richiesta può [cambiarla](/guide/rest-api#per-request-small-model-mode). È anche
la riduzione più grande di quanto costa una conversazione; vedi
[Ottimizzazione](/guide/optimizing#small-model-mode) per il compromesso.

## Scegliere i tool {#toolset}

Non devi per forza usare tutti i tool. Escluderne uno elimina il suo schema _e_
la parte delle [skill](#skills) che lo insegna, quindi un set di tool più
ristretto rende ogni conversazione più economica: `read-only` da solo riduce
schemi e skill di circa il 65%. Conviene se usi sempre solo una parte di
Producer Pal, o se usi un [modello piccolo/locale](/installation/choose-local)
che funziona meglio con un elenco di tool breve. Vedi
[Ottimizzazione](/guide/optimizing) per i numeri e le altre leve.

::: info Contare i tool

Producer Pal ha **22 tool** attivi di default. Altri due sono sperimentali e
disattivati di default: [Direct Live API](/features/tools#ppal-live-api) e
[Subagent](#subagents). L'interfaccia di chat li conta tutti e 24, quindi mostra
`22/24`. Le altre app di AI vedono solo i tool attivi: 22, o 23 con Direct Live
API attivo. Subagent esiste solo nell'interfaccia di chat.

:::

Dove impostarlo dipende dal client:

- **[Interfaccia di chat](/guide/chat-ui#tools)**: la scheda Tools, per
  conversazione e per [preset](/guide/chat-ui#presets).
- **Client MCP tramite [`npx producer-pal`](/guide/npx-cli#toolset)**: i flag
  `--tools` e `--disable-tools`. Esegui `npx producer-pal@latest --list-tools`
  per i nomi dei gruppi e i tool che il tuo dispositivo offre al momento.
- **[Claude Desktop](/installation/claude-desktop)**: le impostazioni **Tools**
  e **Disable tools** dell'estensione.
- **[API REST](/guide/rest-api#per-request-toolset)**: l'header
  `x-producer-pal-disabled-tools`, per richiesta. È anche ciò che invia il flag
  `--disable-tools` dell'[Agent Skill](/guide/skills).

Tutte queste impostazioni valgono per singolo client, quindi restringere i tool
di un client non tocca l'interfaccia di chat né il resto, e lo stesso vale per
gli
[header di notazione e small model mode](/guide/rest-api#per-request-settings)
che viaggiano con esso. Ciascuno dei client sopra mantiene `ppal-connect`,
perché è il modo in cui l'AI si connette e riceve le skill. Solo l'header grezzo
ti permette di toglierlo.

## Subagenti {#subagents}

Nell'[interfaccia di chat](/guide/chat-ui#subagents), l'AI può affidare un
compito autonomo a un assistente annidato che lavora nello stesso Live Set:
pianificare l'arrangiamento di un brano, poi delegare ogni parte e controllare i
risultati. I compiti indipendenti vengono eseguiti in parallelo, e a un
subagente si può dare altro lavoro invece di sostituirlo con uno nuovo.

Il punto sono il costo e il contesto tanto quanto la velocità: la trascrizione
di un subagente non entra mai nella conversazione principale, solo la sua
risposta finale, e ogni subagente può usare un modello più economico con un set
di tool più ristretto rispetto all'assistente che lo dirige. È a questo che
servono i [preset](/guide/chat-ui#presets): un insieme con nome di provider,
modello, set di tool e notazione, uno dei quali designato come quello con cui
girano i subagenti. È una funzione sperimentale e disattivata di default.

[Configura i subagenti →](/guide/chat-ui#subagents)

## Skill {#skills}

Il [tool Connect](/features/tools#ppal-connect) restituisce un insieme di skill
che insegna all'AI come usare la [notazione](/features/midi-notation), le
[trasformazioni](/features/midi-notation#transforms), i percorsi dei dispositivi
e le altre convenzioni di Producer Pal. Viene inviato ai client MCP esterni nel
risultato di `ppal-connect` e usato dall'[interfaccia di chat](/guide/chat-ui)
integrata in ogni conversazione.

Il testo esatto dipende dalla [notazione](/features/midi-notation) attiva, dalla
[small model mode](#small-model-mode), da quali [tool](#toolset) sono attivi e
dal fatto che il [Remote Script](/guide/remote-script) sia in esecuzione e che
l'opzione [sample audio](/features/tools#sample-audio) sia attiva, quindi invece
di riportarlo qui:

- **Leggile** nella [scheda Skills](/guide/context#skills) dell'interfaccia di
  chat → **Preview**, che assembla l'intero documento per qualsiasi notazione e
  dimensione del modello, con le tue personalizzazioni applicate. Una ★ indica
  la combinazione usata dalle tue impostazioni attuali, e un'indicazione della
  dimensione mostra quanto ti costa per conversazione.
- **Modificale**: ogni frammento può essere sovrascritto o eliminato. Vedi
  [Personalizzare le skill](/guide/customizing-skills).
- **Consulta il codice sorgente** in
  [`src/skills/`](https://github.com/adamjmurray/producer-pal/tree/main/src/skills)
  su GitHub.

### Agent Skill (per agenti di programmazione) {#agent-skill}

Da non confondere con le skill qui sopra: un'**[Agent Skill](/guide/skills)** è
la convenzione portabile `SKILL.md` condivisa da Claude Code, Codex CLI e
Antigravity CLI. Producer Pal ne include una: una cartella pronta all'uso che
pilota l'[API REST](/guide/rest-api), così un agente di programmazione può
controllare Ableton Live senza alcun client MCP.

Resta un semplice punto di partenza invece di una copia delle istruzioni: dice
all'agente di chiamare prima [`ppal-connect`](/features/tools#ppal-connect), che
restituisce lo stesso insieme di skill descritto sopra. I nuovi tool e gli
aggiornamenti delle skill arrivano automaticamente in quella risposta, quindi il
`SKILL.md` non deve mai cambiare.

[Configura l'Agent Skill →](/guide/skills)
