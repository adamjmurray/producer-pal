---
title: Remote Script
description:
  Installa, attiva, aggiorna e rimuovi il Remote Script di Producer Pal, che
  aggiunge ad Ableton Live automazione delle clip, annullamento e caricamento
  dei plug-in.
sourceHash: "b7f5e61f269fa60f"
---

# Remote Script {#remote-script}

Il Remote Script è un piccolo script di superficie di controllo di Ableton che
gira dentro Live e lavora insieme al dispositivo Producer Pal. Installalo come
parte della configurazione standard. Aggiunge:

- **Automazione delle clip**: legge e scrive l'automazione sulle clip (volume,
  pan, mandate, parametri dei dispositivi) con
  [Update Clip](/features/tools#ppal-update-clip). Le clip dell'arrangiamento si
  possono scrivere, ma non rileggere. Scriverla richiede Live 12.4 o successivo.
  Vedi [Automazione delle clip](/guide/automation).
- **Annulla e ripeti**: ogni richiesta è un solo passaggio di annullamento in
  Live, quindi Cmd+Z / Ctrl+Z annulla solo quella richiesta
  ([alcune ne richiedono due](/support/known-issues#undo-redo-behavior)). L'AI
  può anche annullare e ripetere con il tool
  [Manage](/features/tools#ppal-manage). La cronologia di Live include le tue
  modifiche, quindi un annullamento può annullare qualcosa che hai fatto tu.
- **Plug-in e dispositivi Max for Live**: carica plug-in VST/AU e dispositivi
  Max for Live per nome, ad esempio "aggiungi Pro-Q 4 alla traccia del basso".
  L'AI li trova con il tool [Library](/features/tools#ppal-library). Senza lo
  script, [Create Device](/features/tools#ppal-create-device) aggiunge solo i
  dispositivi nativi di Live. Anche il
  [controllo completo dei plug-in](/guide/plugins) ne ha bisogno. Quando un
  plug-in è installato in più formati, il suo nome carica il VST3, poi l'AU, poi
  il VST2. Per averne un altro, dai all'AI il suo percorso nel browser di Live,
  ad esempio `Plug-Ins/AUv2/FabFilter/Pro-Q 4`.
- **Preset**: crea un dispositivo o un rack da un preset (`.adv` o `.adg`),
  compresi i drum kit dei tuoi Pack, oppure applica un preset a un dispositivo
  con [Update Device](/features/tools#ppal-update-device). Un preset per un
  dispositivo diverso, o un rack, sostituisce il dispositivo, e la sua
  automazione va persa.
- **Da audio a MIDI**: i comandi
  [Convert to New MIDI Track](https://www.ableton.com/en/manual/converting-audio-to-midi/)
  di Live. Ognuno crea una nuova traccia MIDI con uno strumento e una clip con
  le note che Live rileva: **drums** prende il ritmo di audio percussivo senza
  intonazione (cassa, rullante e hi-hat finiscono in un Drum Rack), **melody**
  le altezze di audio monofonico come una voce o uno strumento solista, e
  **harmony** le altezze di audio polifonico come accordi o un mix completo.
- **Più impostazioni dei dispositivi**: gli intervalli di pitch bend di Simpler,
  e quali macro dei rack sono mappate.
- **Aggiungere Producer Pal a un nuovo Set** da un agente di programmazione o
  dall'estensione di Claude Desktop. Serve anche il dispositivo nella tua
  Libreria Utente (vedi sotto).

Funziona su macOS e Windows. Ascolta su `http://127.0.0.1:3349`, o sulla
successiva porta libera (da 3351 a 3358) quando qualcos'altro, come un secondo
Live, la sta già usando. Producer Pal lo trova in ogni caso.

## Installare dall'interfaccia di chat {#install-from-the-chat-ui}

Clicca su **Finish installation…** nella scheda Main del dispositivo. Oppure
apri l'[interfaccia di chat](/guide/chat-ui) con **Open Chat UI** e vai in
**Settings → Installation**.

<img src="/img/producer-pal-chat-settings-remote-script-pre-install.png" alt="La scheda Installation prima dell'installazione: la cartella della Libreria Utente, il dispositivo non ancora nella Libreria Utente e il Remote Script non installato" width="500"/>

1. **Conferma la cartella della tua Libreria Utente.** Producer Pal la legge dal
   database del browser o dalle impostazioni di Live, oppure la trova nel
   percorso predefinito. Se è sbagliata o manca, incolla tu il percorso: Live lo
   mostra in **Impostazioni → Library → Location of User Library**.
   - macOS: `~/Music/Ableton/User Library`
   - Windows: `C:\Users\you\Documents\Ableton\User Library`
2. **Dispositivo Max for Live:** clicca su **Copy** (o **Update copy**) per
   copiare il dispositivo Producer Pal in
   `<User Library>/Presets/MIDI Effects/Max MIDI Effect/Producer_Pal.amxd`. Una
   sola copia lì serve per tutti i tuoi progetti, e permette a un agente di
   programmazione o all'estensione di Claude Desktop di aggiungere Producer Pal
   a un nuovo progetto.
3. **Remote Script della Superficie di Controllo:** clicca su **Install** (o
   **Update**). Lo script viene scritto in
   `<User Library>/Remote Scripts/Producer_Pal`, sostituendo eventuali copie più
   vecchie.

### Sostituire il dispositivo in uso con la copia nella Libreria Utente {#swap-the-running-device-for-the-user-library-copy}

Il tuo Live Set ricorda da quale file è stato caricato il dispositivo, quindi un
dispositivo caricato da Download resta legato a quel file. Quando il Remote
Script è in esecuzione e la copia nella Libreria Utente è della stessa versione
o più recente, clicca su **Swap** nella scheda del dispositivo Max for Live. La
connessione con l'AI cade per un momento mentre si avvia il nuovo dispositivo.
**Poi salva il tuo Live Set**, così continua a usare la copia nella Libreria
Utente.

### Il promemoria {#the-reminder}

La scheda Main del dispositivo mostra **Finish installation…** finché la copia
nella Libreria Utente manca o è più vecchia, il Remote Script manca o non è
aggiornato, oppure un dispositivo complementare (come un
[dispositivo wrapper per plug-in](/guide/plugins)) manca o non è aggiornato.
Resta nascosto mentre è visibile **Update available**. Per disattivarlo, togli
la spunta a **Warn when installation is incomplete** in **Settings →
Installation**.

## Installare chiedendo all'AI {#install-by-asking-the-ai}

Se usi `npx producer-pal` o l'estensione di Claude Desktop, chiedi all'AI
"connettiti ad Ableton". Usa il tool [Manage](/features/tools#ppal-manage) per
installare lo script (trova la tua Libreria Utente, o te la chiede) e ti indica
i passaggi qui sotto. Funziona prima che il dispositivo sia in esecuzione, e non
è disponibile in [small model mode](/features#small-model-mode). Vedi
[Claude Desktop](/installation/claude-desktop) per la configurazione completa.

## Attivarlo in Live {#enable-it-in-live}

Uno script appena installato **non è ancora in esecuzione**:

<img src="/img/producer-pal-chat-settings-remote-script-post-install.png" alt="La scheda Installation dopo l'installazione, con Installed (not running) e i passaggi Enable it in Live" width="500"/>

1. **Riavvia Live.** Analizza i Remote Script solo all'avvio.
2. Vai in **Impostazioni → Link, Tempo & MIDI** e imposta uno slot libero di
   **Superficie di Controllo** su **Producer Pal**. Lascia **Ingresso** e
   **Uscita** su **None**. Lo script non usa il MIDI, quindi le tue altre
   superfici di controllo continuano a funzionare.

<img src="/img/producer-pal-remote-script-control-surface-setup.png" alt="La scheda Link, Tempo & MIDI delle Impostazioni di Live, con Superficie di Controllo 1 impostata su Producer Pal e Ingresso e Uscita su None" width="500"/>

## Verificare che funzioni {#check-it-s-working}

Dopo aver riavviato Live, clicca su **Check again** (o **Refresh**) nella scheda
Installation. Mostra la versione installata e se Live lo sta eseguendo.
"Running" significa che Live l'ha caricato e che risponde sulla sua porta:

<img src="/img/producer-pal-chat-settings-remote-script-running.png" alt="La scheda Installation con il dispositivo nella Libreria Utente e il Remote Script installato e in esecuzione in Live" width="500"/>

Se risulta installato ma non in esecuzione, hai saltato il riavvio oppure lo
slot della Superficie di Controllo non è impostato.

## Aggiornamento {#updating}

Quando lo script installato è più vecchio di quello della tua build di Producer
Pal, la scheda offre **Update**. Cliccaci sopra, poi riavvia Live.
L'impostazione della Superficie di Controllo viene mantenuta.

Se lo script installato è più recente del tuo dispositivo Producer Pal, la
scheda offre invece **Downgrade to match**.

Non serve aprire le impostazioni per accorgertene. L'intestazione
dell'interfaccia di chat mostra **(script update)** quando lo script installato
non corrisponde alla tua build di Producer Pal, e **(restart Live)** quando Live
sta ancora eseguendo una versione diversa da quella installata. Clicca su uno
dei due per aprire la scheda Installation. L'indicatore sparisce quando Live
esegue lo script installato.

## Disinstallazione {#uninstalling}

Non c'è ancora un pulsante per disinstallarlo, quindi rimuovilo a mano:

1. In Live, reimposta quello slot di **Superficie di Controllo** su **None**.
2. Elimina la cartella `Remote Scripts/Producer_Pal` dalla tua Libreria Utente.
3. Riavvia Live.

## Note {#notes}

- **Solo in locale.** Lo script ascolta su `127.0.0.1`, quindi niente al di
  fuori del tuo computer può raggiungerlo. Rifiuta anche le richieste dalle
  pagine web nel tuo browser web.
- **Il primo elenco dei plug-in è lento.** Live analizza le cartelle dei tuoi
  plug-in la prima volta che glielo si chiede.
