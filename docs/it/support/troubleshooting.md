---
description:
  Cosa fare se l'AI non usa i tool di Producer Pal, la connessione fallisce o
  ogni chiamata ai tool va in timeout. Anche problemi di npx e del Remote
  Script.
sourceHash: "531c6fae084b79fb"
---

# Risoluzione dei problemi {#troubleshooting}

## L'AI non usa Producer Pal {#ai-won-t-use-producer-pal}

### Verifica la configurazione {#verify-your-setup}

- Il dispositivo Max for Live di Producer Pal è in esecuzione in Ableton Live e
  mostra "Producer Pal Running"
- I tool di Producer Pal sono attivi nella tua app AI (quasi tutte le app ti
  permettono di vedere i tool/le estensioni MCP disponibili)
- Se mancava una delle due cose, inizia una nuova conversazione. Se non basta,
  riavvia completamente la tua app AI.

### Se l'AI dice di non poter interagire con Ableton Live {#if-ai-claims-it-can-t-interact-with-ableton-live}

1. Chiedi "quali tool hai?"
2. Verifica che elenchi i tool di Producer Pal come `ppal-connect`
3. Scrivi "usa il tuo tool ppal-connect"

Dopo la chiamata a ppal-connect, Producer Pal dovrebbe funzionare. Se
"connettiti ad Ableton" non la attiva, prova:

- "connettiti ad Ableton con i tuoi tool"
- "connettiti ad Ableton con il tuo tool ppal-connect"

Se i tool sono visibili ma l'AI non li chiama, controlla di usare un modello che
supporta le chiamate ai tool. Molti modelli locali (compresi alcuni in Bionic)
non supportano i tool.

## Problemi di connessione {#connection-issues}

- Assicurati che il dispositivo Producer Pal sia caricato e in esecuzione in
  Ableton Live
- Controlla che la porta 3350 non sia bloccata dal firewall
- La protezione web dell'antivirus (ad esempio Norton Safe Web) può interrompere
  la connessione anche sullo stesso computer. Aggiungi un'eccezione per
  `127.0.0.1` nell'antivirus. Se la tua app AI si connette con un URL
  `localhost`, cambialo in `http://127.0.0.1:3350` perché l'eccezione valga.
  Claude Desktop e `npx producer-pal` usano `127.0.0.1` di default dalla v2.6.1.
- Ti connetti da un altro computer o da un telefono, da una VM, da WSL2 o da
  Docker? Attiva **Remote Control** nella
  [scheda Setup](/guide/device#setup-tab) del dispositivo. È disattivato di
  default.
- Per le connessioni remote, verifica che il tuo
  [tunnel](/installation/remote-access#web-tunnels) sia attivo

## Ogni chiamata ai tool va in timeout {#every-tool-call-times-out}

L'app AI si connette ed elenca i tool, ma ogni chiamata fallisce con "Tool call
timed out" (oppure, dalla v2.7.0, "Producer Pal's device isn't answering its
server"), anche in un Live Set vuoto.

Producer Pal ha bisogno che l'audio di Live sia attivo. In Impostazioni → Audio
di Live, imposta **Driver Type** su qualsiasi valore diverso da "No Audio" (su
macOS, "CoreAudio"). Torna a funzionare subito, senza bisogno di ricaricare il
dispositivo.

Dalla v2.7.0 puoi controllare da un terminale:

```bash
curl -s http://127.0.0.1:3350/status
```

`"deviceAnswered": false` significa che il server è in esecuzione ma non riesce
a raggiungere il dispositivo.

Se vanno in timeout solo le operazioni grandi, vedi
[Timeout dei tool](/guide/timeouts).

## Server MCP non trovato {#mcp-server-not-found}

- Se usi npx: assicurati che Node.js 20+ sia installato e accessibile dal tuo
  terminale
- Prova a eseguire `npx -y producer-pal@latest` a mano per vedere se funziona
  (non stampa nulla, ma non dovrebbe dare errori né chiudersi finché non premi
  ctrl+c)

## `npx` esegue una versione vecchia {#npx-is-running-an-old-version}

Se ti connetti con `npx producer-pal` (usato da Codex, Claude Code e dalla
maggior parte delle altre configurazioni CLI/MCP), il tuo agente di
programmazione può fallire con un **errore fuorviante**, spesso qualcosa come
"cannot connect to MCP server", anche se Ableton Live e il dispositivo Producer
Pal funzionano bene. Quando il dispositivo è stato aggiornato ma il bridge è
ancora a una versione più vecchia, i due possono essere incompatibili, e
l'agente segnala un generico errore di connessione che non indica il vero
problema.

La causa di solito è **una vecchia copia di `producer-pal` già presente sul tuo
computer**. Prima di scaricare qualcosa, `npx` cerca un comando `producer-pal`
già installato e, se lo trova, esegue quello, senza controllare la versione. Ne
trova uno se:

- hai eseguito in passato `npm install -g producer-pal`, oppure
- avvii il tuo agente da una cartella di progetto con il suo `producer-pal` in
  `node_modules`.

**Soluzione: fissa `@latest` nella tua configurazione MCP.**

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest"]
}
```

Con un tag di versione, `npx` ignora la copia già installata e risolve la
versione su npm ogni volta. Poi riavvia la tua app AI.

Se hai davvero un'installazione globale obsoleta, puoi anche rimuoverla così
niente oscura più `npx`:

```bash
npm uninstall -g producer-pal
```

::: tip Non risolvere il problema con `npm install -g producer-pal@latest`

Funziona oggi e si rompe alla prossima release. Ti ritrovi con una vecchia copia
globale che oscura `npx`, che è proprio il problema di partenza. Fissa invece
`@latest` nella configurazione.

:::

## L'AI non vede parte delle skill {#the-ai-misses-parts-of-the-skills}

La connessione carica le skill di Producer Pal, circa 70.000 caratteri. Alcune
app tagliano un risultato di un tool così lungo, oppure lo salvano in un file e
ne mostrano all'AI solo una parte. L'AI allora dice che il risultato della
connessione è stato troncato, o ignora indicazioni che dovrebbe conoscere, come
il flusso di lavoro per il mixaggio.

- **Unsloth:** porta **Settings** &rarr; **Chat** &rarr; **Tool output length**
  a 128.000.
- **Codex e l'app ChatGPT:** Producer Pal passa loro le skill in diversi
  risultati più piccoli. Vedi [sotto](#codex-misses-parts-of-the-skills) se
  succede ancora.
- **Mistral Vibe CLI:** non ha un'impostazione per questo, quindi Producer Pal
  gli passa le skill in diversi risultati più piccoli. La connessione richiede
  alcune chiamate.
- **Google Antigravity:** non ha un'impostazione per questo. Producer Pal chiede
  all'AI di leggere tutto il risultato. Se non lo fa, diglielo: "Leggi tutto il
  risultato della connessione."

## Codex non vede parte delle skill {#codex-misses-parts-of-the-skills}

In Codex (la CLI, la modalità Codex dell'app ChatGPT o l'estensione per l'IDE),
l'AI dice che il risultato della connessione è stato troncato, o ignora
indicazioni che dovrebbe conoscere, come il flusso di lavoro per il mixaggio.

Codex taglia i risultati lunghi dei tool a circa 10.000 token. Producer Pal
2.7.0 e successive passano invece a Codex le skill in diversi risultati più
piccoli, quindi la connessione richiede alcune chiamate e non servono
impostazioni di Codex. Se lo vedi ancora:

- Aggiorna il dispositivo Producer Pal in Live alla 2.7.0 o successiva.
- Se la tua configurazione di Codex esegue Producer Pal con `npx`, assicurati
  che indichi `producer-pal@latest`, poi riavvia Codex e inizia una nuova chat.

## I tool non compaiono {#tools-not-appearing}

- Disattiva e riattiva il dispositivo Producer Pal in Live
- Riavvia la tua interfaccia AI
- Controlla la console di Max per messaggi di errore (clicca sul menu con i tre
  puntini in alto a destra nel dispositivo e scegli "Open Max Window")

## Alcune funzioni richiedono Live 12.4+ {#some-features-require-live-12-4}

Producer Pal funziona su Live 12.3, ma alcune funzioni richiedono **Live 12.4 o
successivo**. Si basano su capacità della versione di Max inclusa in Live 12.4 e
successivi.

<!--@include: ../_partials/live-version.md-->

Sintomi nelle versioni più vecchie di Live:

- L'AI dice di non poter leggere la tua libreria di Live, o di non poter fare
  una delle cose elencate sopra, e che ti serve Live 12.4 o successivo.
- Con versioni più vecchie di Producer Pal il dispositivo può non avviarsi, con
  un errore che cita `node:sqlite` nella console di Max.

Cosa fare:

- **Aggiorna Ableton Live alla 12.4 o successiva** (consigliato).
- **Se usi un Max separato** (ad esempio per sviluppare in Max) invece del Max
  incluso in Live, assicurati che sia aggiornato all'ultima versione. Puoi anche
  disattivare l'opzione "Use Max Application" nelle preferenze di Live, così
  Live usa il Max incluso.

La connessione ad Ableton e gli altri tool continuano a funzionare su 12.3.

## Le funzioni del Remote Script non funzionano {#remote-script-features-not-working}

Se l'AI dice che automazione, annullamento o caricamento dei plug-in richiedono
il Remote Script, o dice di aggiornarlo, apri **Settings → Installation**
nell'interfaccia di chat (oppure clicca su **Finish installation…** sul
dispositivo) e controlla il Remote Script:

- **Non installato:** clicca su **Install**, riavvia Live e scegli Producer Pal
  come Superficie di Controllo.
- **Installato ma non in esecuzione:** riavvia Live e controlla che lo slot
  Superficie di Controllo sia impostato su Producer Pal.
- **Aggiornamento disponibile:** uno script non aggiornato viene ignorato finché
  non lo aggiorni. Clicca su **Update**, poi riavvia Live.

Vedi [Remote Script](/guide/remote-script#check-it-s-working) per i dettagli.

## Dopo un aggiornamento {#after-upgrading}

Se Producer Pal smette di funzionare dopo aver installato una nuova versione:

- **Utenti di Claude Desktop:** assicurati di aver disinstallato la vecchia
  estensione prima di installare la nuova
- **Tutti gli utenti:** verifica di aver sostituito il dispositivo `.amxd` (e
  l'estensione `.mcpb`, se fa parte della tua installazione)
- **Utenti del Remote Script:** aggiornalo in **Settings → Installation**, poi
  riavvia Live (vedi [Remote Script](/guide/remote-script#updating))
- Prova a eliminare e aggiungere di nuovo il dispositivo Producer Pal in Ableton
  Live
- Riavvia completamente la tua app AI
- Inizia una nuova conversazione

## Serve ancora aiuto? {#still-need-help}

Se questi passaggi non hanno risolto il problema, controlla
l'[elenco delle issue aperte](https://github.com/adamjmurray/producer-pal/issues)
o
[apri una nuova issue](https://github.com/adamjmurray/producer-pal/issues/new/choose).
Puoi anche chiedere nelle
[GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions).
