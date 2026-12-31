---
description:
  Collega Claude Desktop ad Ableton Live. Scarica e installa l'estensione
  Producer Pal, e Claude può configurare il dispositivo Max for Live per te.
sourceHash: "597514a38fbf1d24"
---

# Installazione su Claude Desktop {#claude-desktop-installation}

L'app Claude Desktop di Anthropic è un modo semplice per usare Producer Pal con
un account Claude.

<!--@include: ../_partials/plan-usage-note.md-->

## Requisiti {#requirements}

<div class="download-band download-band-compact download-band-dual">
  <p class="download-subtitle">Scarica l'estensione, poi segui i passaggi qui sotto. Claude può installare il dispositivo per te.</p>
  <div class="download-actions">
    <a class="download-btn download-btn-primary" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
      <span class="download-btn-label">Estensione per Claude Desktop</span>
      <span class="download-btn-sub">Producer_Pal.mcpb: per Claude Desktop</span>
    </a>
    <a class="download-btn" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
      <span class="download-btn-label">Dispositivo Max for Live (facoltativo)</span>
      <span class="download-btn-sub">Producer_Pal.amxd: per installarlo tu stesso</span>
    </a>
  </div>
</div>

<!--@include: ../_partials/live-version.md-->

- [Claude Desktop](https://claude.ai/download) (richiede un account Anthropic)

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Scarica l'estensione per Claude Desktop {#_1-download-the-claude-desktop-extension}

Scarica
[l'estensione Producer Pal per Claude Desktop (`Producer_Pal.mcpb`)](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)

### 2. Installa l'estensione in Claude Desktop {#_2-install-the-extension-in-claude-desktop}

Vai su Claude Desktop → Settings → Desktop app, scorri fino a **Extensions** e
clicca su "Manage":

![Extensions nelle impostazioni di Claude Desktop](/img/claude-desktop-extensions-setting.png)

Poi trascina `Producer_Pal.mcpb` nella schermata Extensions:

![Installazione in Claude Desktop](/img/install-in-claude.png)

### 3. Completa l'installazione {#_3-complete-the-installation}

Non dimenticare di cliccare su "Install" per completare l'installazione in
Claude Desktop:

![Installazione in Claude Desktop, parte 2](/img/install-in-claude-2.png)

**Sull'avviso di sicurezza:** Anthropic mostra questo avviso per tutte le
estensioni come misura di sicurezza generale. Producer Pal è open source e puoi
esaminare tutto il codice su
[GitHub](https://github.com/adamjmurray/producer-pal) prima di installarlo.

Gli altri modi di collegarsi evitano questo avviso ma non sono più sicuri,
perché Producer Pal esegue lo stesso software in Live in ogni caso. Questa
estensione offre anche delle comodità: può rispondere quando Live non è aperto,
installare il [Remote Script](/guide/remote-script) e il dispositivo Max for
Live per te, e aggiungere il dispositivo a un Live Set che non lo contiene.

### 4. Verifica l'installazione {#_4-verify-installation}

Producer Pal ora compare nella schermata Extensions:

![Producer Pal installato in Claude Desktop](/img/claude-desktop-extension-installed.png)

In una chat, dovresti vedere Producer Pal nel menu "+" sotto "Plugins"
(assicurati che sia attivo quando inizi una conversazione):

![Producer Pal nel menu Plugins di Claude](/img/tools-in-claude.png)

### 5. Inizia a usare Producer Pal {#_5-start-using-producer-pal}

Con Live aperto, inizia una conversazione con "connettiti ad Ableton". Consenti
i tool di Producer Pal quando Claude prova a usarli:

![Consentire i tool di Producer Pal](/img/producer-pal-permission.png)

::: tip Salta le richieste di autorizzazione

Invece di approvare i tool uno alla volta, puoi:

- Andare su Settings → Desktop app → Extensions, cliccare su "Configure" accanto
  a Producer Pal e impostare **Tool permissions** su "Always allow":

  ![Autorizzazioni dei tool di Producer Pal](/img/claude-desktop-tool-permissions.png)

- Oppure passare la chat in modalità **Auto**. Claude smette di chiedere per la
  maggior parte dei tool (come quelli di sola lettura), ma per alcuni può ancora
  chiedere.

:::

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Iniziare una conversazione con Producer Pal](/img/screenshot.png)

<!--@include: ../_partials/check-it-works.md-->

## Impostazioni avanzate {#advanced-settings}

L'estensione offre alcune impostazioni facoltative in cima alla sua schermata
"Configure" (**Claude Desktop → Settings → Desktop app → Extensions → Producer
Pal → Configure**). La maggior parte delle persone non ha mai bisogno di
toccarle: i valori predefiniti sono quelli consigliati.

![Impostazioni dell'estensione Producer Pal](/img/claude-desktop-extension-settings.png)

- **Ableton device URL**: dove raggiungere il dispositivo Max for Live (valore
  predefinito `http://127.0.0.1:3350`). Cambialo solo se hai spostato la porta
  del dispositivo o ti colleghi tramite la rete.
- **MIDI notation**: come Producer Pal legge e scrive le note delle clip. Tre
  valori validi: `barbeat` (consigliato per Claude Sonnet, Opus e Fable),
  `stark` (si abbina bene a **Small model mode**) o `midi-json` (si abbina bene
  a **JSON output**). Lascia vuoto, o inserisci qualsiasi altro valore, per
  seguire l'impostazione attuale del dispositivo (`barbeat` per impostazione
  predefinita).
- **Small model mode**: semplifica i tool e le istruzioni per i modelli più
  piccoli. Può migliorare i risultati con **Claude Haiku**; altrimenti non è
  consigliato, perché Claude Sonnet, Opus e Fable gestiscono il set completo di
  tool. Attivalo solo dopo che il dispositivo è nel tuo Live Set: nasconde il
  tool che configura Producer Pal.
- **Direct Live API**: attiva il tool avanzato
  [`ppal-live-api`](/features/tools#ppal-live-api) per l'accesso diretto al
  [Live Object Model](https://docs.cycling74.com/apiref/lom/). Una via di fuga
  per il controllo personalizzato e il debug quando i tool standard non bastano,
  non consigliato come impostazione predefinita.
- **JSON output**: restituisce i risultati dei tool in JSON invece che nel
  formato compatto predefinito. Non consigliato per l'uso normale (aumenta il
  consumo di token), ma utile quando vuoi che Claude esegua codice sui
  risultati.
- **Tools** / **Disable tools**: restringono il [set di tool](/features#toolset)
  che Claude Desktop vede. Nomi di tool separati da virgole (`read-clip` o
  `ppal-read-clip`) e/o gruppi: `core`, `session`, `actions`, `live-set`,
  `track`, `scene`, `clip`, `device`, `advanced`, `read-only`. Escludere un tool
  elimina anche le [skill](/features#skills) che lo insegnano, quindi ogni
  conversazione diventa più piccola. `ppal-connect` viene sempre mantenuto.

::: info Queste impostazioni sono proprie dell'estensione

Valgono per Claude Desktop e nient'altro:
l'[interfaccia di chat](/guide/chat-ui) e qualsiasi altro client MCP collegato
mantengono le proprie impostazioni.

Per le tre caselle di controllo vale in entrambi i sensi: **Small model mode**,
**Direct Live API** e **JSON output** sono disattivate qui a meno che tu non le
attivi qui. Attivarle nella scheda Setup del dispositivo non cambia ciò che vede
Claude Desktop. **MIDI notation**, **Tools** e **Disable tools** sono diverse:
lasciane una vuota e l'estensione segue il dispositivo.

:::

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[guida alla risoluzione dei problemi](/support/troubleshooting).
