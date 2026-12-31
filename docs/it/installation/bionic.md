---
description:
  Controlla Ableton Live offline dalla finestra di chat di Bionic / LM Studio.
  Scegli un modello locale che supporta i tool, aggiungi Producer Pal e
  ottimizzalo.
sourceHash: "7ebf2b4807134fe3"
---

# Bionic / LM Studio {#bionic-lm-studio}

Usa Producer Pal completamente offline con Bionic / LM Studio, un'app gratuita
che scarica ed esegue i modelli AI sul tuo computer e ha una propria finestra di
chat. Preferisci la finestra di chat di Producer Pal? Vedi
[Bionic / LM Studio nell'interfaccia di chat integrata](./local-ai#bionic-lm-studio).

<!--@include: ../_partials/local-app-warning.md-->

Questa guida è per Bionic. Funziona anche la vecchia app LM Studio: segui la
configurazione MCP di LM Studio e usa le stesse impostazioni.

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Bionic](https://lmstudio.ai/bionic)
- [Node.js 20+](https://nodejs.org/en/download)

Bionic è gratuito, e lo è anche eseguire i modelli sul tuo computer. Non ti
serve un account LM Studio.

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Installa un modello compatibile {#_1-install-a-compatible-model}

Scarica un modello in Bionic da Settings &rarr; Explore, per esempio una
versione recente di Qwen, Inkling, Gemma, Mistral o Nemotron. Se il tuo computer
lo regge, usa le varianti più grandi di un modello.

Deve supportare i tool. I modelli scaricati sono elencati in Settings &rarr;
Library, dove un'icona a forma di martello indica quelli che li supportano:

<img src="/img/bionic-tool-icon.png" alt="L'icona a forma di martello indica un modello che supporta i tool" width="400"/>

### 2. Aggiungi Producer Pal a Bionic {#_2-add-producer-pal-to-bionic}

Vai in Settings &rarr; Connected Apps e clicca su "+ Add custom MCP" sotto
**Manual MCP server setup**:

<img src="/img/bionic-connected-apps.png" alt="Le impostazioni Connected Apps di Bionic" width="650"/>

Compila:

- **Name:** `Producer Pal`
- **Connection:** **On this computer**
- **Command:** `npx`
- Attiva **Show advanced options**, poi usa **+ Add argument** per aggiungere
  `-y` e `producer-pal@latest` come due argomenti separati

<img src="/img/bionic-mcp-server-setup.png" alt="Aggiunta di Producer Pal come server MCP personalizzato in Bionic" width="650"/>

Così Bionic può avviarsi prima di Live, e ti avvisa quando Live o il dispositivo
non sono in esecuzione.

Clicca su **Add MCP**. Producer Pal dovrebbe risultare connesso, con i suoi tool
pronti:

<img src="/img/bionic-mcp-server-connected.png" alt="Producer Pal connesso in Bionic" width="650"/>

::: warning Riavvia Bionic dopo aver cambiato le impostazioni MCP

L'aggiunta di un server o la modifica dei suoi argomenti potrebbe non avere
effetto finché non riavvii l'app.

:::

### 3. Inizia a usare Producer Pal {#_3-start-using-producer-pal}

Bionic lavora in un progetto legato a una cartella locale, quindi creane uno con
**New Project** prima di iniziare una conversazione. Per le sessioni con
Producer Pal è consigliata una cartella vuota. Puoi metterci dei documenti di
riferimento, come istruzioni per i flussi di lavoro più comuni o dettagli sul
tuo stile musicale e sulle tecniche di produzione che preferisci.

Con Live aperto, inizia una conversazione e scrivi "connettiti ad Ableton".

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/bionic-success.png" alt="Bionic connesso correttamente a Producer Pal" width="700"/>

### 4. Ottimizzalo per il tuo modello (consigliato) {#_4-tune-it-for-your-model-recommended}

**Fallo solo dopo il passaggio 3,** quando il dispositivo è nel tuo Live Set. La
Small model mode nasconde il tool che configura Producer Pal.

Bionic non ha un selettore dei tool, quindi gli argomenti del server MCP sono
l'unico posto dove restringere ciò che Producer Pal offre, e i modelli piccoli
funzionano molto meglio con un elenco di tool breve. Gli stessi argomenti
attivano anche le impostazioni che rendono Producer Pal più facile da usare per
un modello locale:

<!--@include: ../_partials/small-model-flags.md-->

Modifica il server in Settings &rarr; Connected Apps e aggiungili come
argomenti, uno per campo (un flag e il suo valore sono due argomenti separati):

<img src="/img/bionic-mcp-server-settings.png" alt="Producer Pal configurato per un piccolo modello locale in Bionic" width="650"/>

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## Consigli per i modelli locali {#local-model-tips}

<!--@include: ../_partials/local-model-tips.md-->

### Consigli avanzati {#advanced-tips}

- Evita `npx` impostando **Connection** su **Web address** con l'URL
  `http://localhost:3350/mcp`. In questo caso Live e il dispositivo devono
  essere in esecuzione prima che Bionic si connetta (installa tu il
  dispositivo), e non si riconnetterà da solo.
- Aggiungi di nuovo dei tool a `--tools` quando ti mancano delle funzioni. Ogni
  tool che aggiungi occupa spazio in ogni conversazione.
- I messaggi successivi sono spesso più veloci del primo: il modello riutilizza
  il lavoro dei turni precedenti.
- Esegui Ableton Live su un altro computer della tua rete locale (attiva
  **Remote Control** nella scheda Setup del dispositivo).
- Con un modello GGUF, prova l'impostazione sperimentale Flash Attention e
  imposta la quantizzazione delle cache K/V su Q8 o Q4.
- Per andare oltre,
  [personalizza le skill di Producer Pal](/guide/customizing-skills) per il tuo
  modello. Se trovi una configurazione che funziona bene, condividila nelle
  [GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions).

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[guida alla risoluzione dei problemi](/support/troubleshooting).
