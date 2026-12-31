---
description:
  Passa all'ultima versione di Producer Pal. Aggiorna dispositivo Max for Live e
  Remote Script a mano o con la tua AI, e risolvi i problemi di aggiornamento.
outline: [2, 3]
sourceHash: "aca8ff564b6ef6ba"
---

# Aggiornare Producer Pal {#upgrading-producer-pal}

L'ultima versione è
v{{ $frontmatter.version }} ([cosa c'è di nuovo?](https://github.com/adamjmurray/producer-pal/releases/latest)).

Controlla la versione mostrata sul tuo dispositivo, poi scegli una sezione.

## Aggiornamento a mano {#update-by-hand}

Usa questa sezione se hai la 2.4 o precedente, se usi l'interfaccia di chat,
un'app web, l'API REST o la skill per agenti, oppure se la sezione successiva
non va bene per la tua configurazione. L'AI non può aggiornare un dispositivo
2.4, quindi fallo a mano. Ci vogliono pochi minuti.

1. Scarica il nuovo
   [Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd).
2. Salvalo sopra la vecchia copia. <!--@include: ../_partials/save-device.md-->

3. Live chiede se sovrascrivere quello vecchio. Clicca su **OK**:

<img src="/img/upgrade-amxd-in-user-library.png" alt="Live chiede se sovrascrivere il Producer_Pal.amxd esistente" width="450"/>

4. Riapri il tuo Live Set e verifica che il dispositivo mostri
   v{{ $frontmatter.version }}.
5. Sul dispositivo, clicca su **Finish installation…** (oppure su **Open Chat
   UI**, poi **Settings → Installation**). Clicca su **Install** (o **Update**)
   accanto a Control Surface remote script. Se **Max for Live device** mostra
   **Install the companion devices**, clicca anche lì: i dispositivi
   complementari (come i [dispositivi wrapper per plug-in](/guide/plugins)) si
   installano separatamente dal Remote Script.
6. <!--@include: ../_partials/control-surface.md-->
   Se avevi già configurato il Remote Script, Live ricorda la tua scelta di
   Superficie di Controllo, quindi basta il riavvio.
7. **Solo Claude Desktop:** vai su Settings → Desktop app → Extensions, clicca
   sul menu `...` di Producer Pal e scegli **Uninstall**. Poi apri il nuovo
   [Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)
   (vedi [installazione di Claude Desktop](./claude-desktop)).
8. Riavvia la tua app di AI e inizia una nuova conversazione.

Le app configurate con `npx -y producer-pal@latest` (Claude Code, Codex,
Antigravity CLI e altre) si aggiornano da sole, e così anche la chat integrata.

## Lascia che sia l'AI ad aggiornarlo {#let-your-ai-update-it}

Per la 2.5 o successive, se usi `npx producer-pal` o l'estensione di Claude
Desktop (non in small model mode), con il [Remote Script](/guide/remote-script)
attivo.

1. Aggiorna la connessione. Claude Desktop: disinstalla la vecchia estensione
   (Settings → Desktop app → Extensions, menu `...`, **Uninstall**) e apri il
   nuovo
   [Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb).
   `npx -y producer-pal@latest`: non devi fare nulla. Poi riavvia la tua app di
   AI e inizia una nuova conversazione.
2. Chiedi all'AI di **aggiornare Producer Pal e il suo Remote Script**.
3. Riavvia Live. L'impostazione della Superficie di Controllo resta. L'AI
   potrebbe chiederti di riavviare a metà: fallo, poi lascia che continui.

## Situazioni meno comuni {#less-common-situations}

La maggior parte delle persone può saltare questa sezione. Ogni parte conta solo
se descrive la tua configurazione.

### Dispositivo salvato fuori dalla Libreria Utente {#device-saved-outside-the-user-library}

D'ora in poi installalo nella cartella Max MIDI Effect come indicato sopra.
Alcune funzioni lo cercano lì, come un agente di programmazione che aggiunge
Producer Pal a un Live Set, e altre lo faranno. I tuoi Set esistenti usano
ancora la vecchia copia: in ognuno, elimina il dispositivo Producer Pal e
aggiungilo di nuovo dalla cartella Max MIDI Effect.

### Progetti salvati con "Collect All and Save" {#projects-saved-with-collect-all-and-save}

Se **Files from User Library** era impostato su **Yes**, il progetto conserva
una sua copia del dispositivo, quindi l'aggiornamento non la raggiunge. In
ognuno di questi progetti, elimina il dispositivo Producer Pal e aggiungilo di
nuovo dalla cartella Max MIDI Effect.

<img src="/img/collect-all-and-save.png" alt="La finestra Collect All and Save di Live con Files from User Library impostato su Yes" width="450"/>

### Aggiornare da una versione precedente alla 2.1.0 {#upgrading-from-a-version-before-2-1-0}

Copia il contesto del progetto (il testo nella scheda Context del dispositivo)
in un posto sicuro prima di sostituire il dispositivo, poi incollalo in quello
nuovo. Dalla 2.1.0, il contesto del progetto viene salvato nella cartella del
tuo Live Project e passa al nuovo dispositivo da solo
([un'eccezione](/support/known-issues#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices)).

### Usare `npx producer-pal` senza `@latest` {#using-npx-producer-pal-without-latest}

Cambialo in `npx -y producer-pal@latest`, così scarica sempre la versione
attuale. Vedi
[`npx` esegue una versione vecchia](/support/troubleshooting#npx-is-running-an-old-version).

### Chiamare Producer Pal dai tuoi script {#calling-producer-pal-from-your-own-scripts}

Tramite [MCP](/guide/npx-cli), l'[API REST](/guide/rest-api) o una
[skill per agenti](/guide/skills), i formati di input e output possono cambiare
un po' a ogni release. Vedi la [Guida alla migrazione](/guide/migration) per
sapere cosa è cambiato dalla tua versione.

## Se qualcosa non funziona {#if-something-s-not-working}

- Assicurati di aver sostituito il file `.amxd`, non di averne aggiunto una
  seconda copia
- Prova a eliminare il dispositivo Producer Pal dal tuo Set e ad aggiungerlo di
  nuovo dalla cartella Max MIDI Effect
- Claude Desktop: assicurati di aver prima disinstallato la vecchia estensione
- Il Remote Script dice di non essere aggiornato: **Settings → Installation →
  Update**, poi riavvia Live
- **Finish installation…** compare ancora dopo aver aggiornato il Remote Script:
  **Settings → Installation → Install the companion devices**
- Riavvia completamente la tua app di AI e inizia una nuova conversazione

Vedi la [Guida alla risoluzione dei problemi](/support/troubleshooting) per
altro aiuto.

## Cronologia delle versioni {#version-history}

Vedi la
[cronologia completa delle release](https://github.com/adamjmurray/producer-pal/releases)
su GitHub.
