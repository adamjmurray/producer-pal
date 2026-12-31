---
description:
  Controlla Ableton Live da un telefono o da un altro computer. Attiva Remote
  Control di Producer Pal per la tua rete, o usa un tunnel web per i siti di
  chat.
sourceHash: "b444456cb34173ef"
---

# Accesso remoto {#remote-access}

Raggiungi Producer Pal da un posto diverso dal computer di Live: un altro
computer sulla tua rete, o un sito di chat (claude.ai, ChatGPT, Mistral Vibe)
tramite un tunnel web.

## Reti locali {#local-networks}

Per studi, aule o esibizioni su una rete locale, non ti serve un tunnel. Di
default solo il computer di Live può connettersi. Per far entrare telefoni e
altri computer, attiva **Remote Control** nella
[scheda Setup](/guide/device#setup-tab) del dispositivo. L'impostazione viene
salvata per questo computer, non nei tuoi Live Set. Ha effetto subito, e le
connessioni aperte cadono per un momento. Puoi attivarla anche nell'interfaccia
di chat in Settings → Installation → Remote Control. Funziona dall'interfaccia
di chat aperta su `localhost` sul computer di Live. Altri telefoni e computer
sulla tua rete, i tunnel web e altri siti web non possono attivarla.

::: warning Nessuna password

Con l'impostazione attiva, chiunque sulla stessa rete può controllare Ableton
Live. Producer Pal non ha password, quindi attivala solo su una rete di cui ti
fidi, e disattivala quando hai finito. Cambiare la porta (default: 3350) rende
meno probabile una scoperta accidentale, ma non è un vero controllo degli
accessi.

Un client connesso può anche attivare
l'[audio dei campioni](/features/tools#sample-audio) e ricevere i file audio
usati nel tuo Live Set.

:::

**Aggiornamento alla 2.6:** prima altri telefoni e computer potevano connettersi
senza questa impostazione. Ora non possono finché non la attivi.

Aggiorna il `:3350` nelle impostazioni di connessione della tua AI se cambi la
porta nel dispositivo Max for Live di Producer Pal.

### Chattare da un telefono o da un altro computer {#chat-from-a-phone-or-another-computer}

1. Attiva **Remote Control** nella scheda Setup del dispositivo.
2. Connetti il telefono o l'altro computer alla stessa rete Wi-Fi del computer
   di Live.
3. Trova l'indirizzo IP del computer di Live. Su Mac: Impostazioni di Sistema →
   Wi-Fi → Dettagli → TCP/IP. Su Windows: Impostazioni → Rete e Internet → Wi-Fi
   → la tua rete.
4. Nel browser web del telefono, apri `http://<that address>:3350`, per esempio
   `http://192.168.1.20:3350`.
5. Configura l'AI nelle impostazioni della chat. Ogni browser web conserva le
   sue impostazioni, quindi incolla di nuovo la tua chiave API.

Alcune cose funzionano solo sul computer di Live: la modalità vocale e la
modifica delle impostazioni del dispositivo stesso. Nelle impostazioni
dell'interfaccia di chat su un altro dispositivo, **small model mode** e
**notation** valgono solo per quel browser web, mentre **Live API** e **Send
sample audio to MCP clients** mostrano le loro impostazioni ma si possono
cambiare solo sul computer di Live.

Anche l'[AI locale](./local-ai) in esecuzione sul computer di Live funziona da
un telefono: lascia l'URL di Unsloth, Ollama o Bionic al suo valore di default
(`http://localhost:8888`, `http://localhost:11434` o `http://localhost:1234`), e
Producer Pal inoltra la chat al computer di Live. Un URL personalizzato viene
chiamato direttamente dal telefono. Mentre Remote Control o un tunnel web è
attivo, chiunque possa raggiungere Producer Pal può anche usare la tua AI locale
in questo modo, e caricare e scaricare dalla memoria i modelli di Bionic / LM
Studio (mai scaricarli dalla rete o eliminarli).

### Chiavi API su HTTP semplice {#api-keys-over-plain-http}

L'interfaccia di chat conserva la tua chiave API nel browser web, cifrata. La
chiave di un provider online va direttamente dal tuo browser web al provider,
senza passare da un server di Producer Pal. (La modalità vocale, che funziona
solo sul computer di Live, invia la chiave a Producer Pal su quel computer per
ottenere un token di breve durata dal provider.)

Una chiave per l'AI locale sul computer di Live, come quella di Unsloth, è
diversa: da un telefono o da un altro computer passa da Producer Pal per
raggiungere il server del modello, sulla stessa connessione non cifrata
descritta sotto.

La cifratura tiene la tua chiave fuori dallo storage in chiaro del browser web,
così un programma qualsiasi che scansiona i tuoi file in cerca di chiavi API non
la troverà. È un passo avanti rispetto a tenere le chiavi in un file di testo in
chiaro, come fanno molti tool. Non ferma qualcosa che prende di mira
l'interfaccia di chat di proposito: la chiave di decifratura si trova nello
stesso browser web, e qualsiasi script in esecuzione nella pagina può usarla.

Su un telefono o un altro computer, l'indirizzo inizia con `http://`, quindi la
connessione all'interfaccia di chat non è cifrata. La tua chiave resta
conservata cifrata, ma chiunque su quella rete potrebbe alterare la pagina. Per
una rete fidata di casa o di studio di solito va bene. Un
[tunnel web](#web-tunnels) offre una connessione cifrata ed è il modo migliore
per usare l'interfaccia di chat da un altro computer.

## Chat web {#web-chat}

Usa Producer Pal dal sito di chat di un provider. I siti web non possono
raggiungere Live sul tuo computer, quindi ognuno ha bisogno prima di un
[tunnel web](#web-tunnels).

<!--@include: ../_partials/web-chat-warning.md-->

| App web                            | Provider  | Costo                                      |
| ---------------------------------- | --------- | ------------------------------------------ |
| [Claude](./claude-web)             | Anthropic | Account Claude (abbonamento consigliato)   |
| [ChatGPT](./chatgpt-web)           | OpenAI    | Abbonamento (per le impostazioni avanzate) |
| [Mistral Vibe](./mistral-vibe-web) | Mistral   | Account Mistral                            |

L'AI è la stessa delle app desktop. Il compromesso è il tunnel: più
configurazione, e Live è raggiungibile da chiunque abbia il link.

## Tunnel web {#web-tunnels}

Un tunnel dà al tuo Producer Pal un indirizzo web pubblico. Un tunnel in
esecuzione sul computer di Live e puntato su `localhost` funziona con **Remote
Control** disattivato. Uno in esecuzione in WSL2, Docker o una VM, o puntato
sull'indirizzo di rete del computer, richiede l'impostazione attiva.

L'interfaccia di chat funziona tramite i tunnel qui sotto. Sul tuo dominio (un
tunnel Cloudflare con nome, un dominio ngrok personalizzato), la connessione di
claude.ai, ChatGPT o Mistral Vibe funziona, ma l'interfaccia di chat e l'API
REST non ancora.

::: danger Avviso di sicurezza

Producer Pal non ha autenticazione. Chiunque abbia l'URL del tuo tunnel può
controllare Ableton Live. Tieni segreto l'URL e condividilo solo con
collaboratori fidati. Se qualcuno lo scopre, riavvia il tunnel per ottenere un
nuovo URL.

Un client connesso può anche attivare
l'[audio dei campioni](/features/tools#sample-audio) e ricevere i file audio
usati nel tuo Live Set.

:::

### Cloudflare Quick Tunnels (consigliato) {#cloudflare-quick-tunnels-recommended}

- Nessun account necessario per iniziare
- Domini casuali, così puoi riavviare se uno trapela
- Installazione: `brew install cloudflared` (macOS) o
  [consulta il sito per le istruzioni di installazione](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
- Esecuzione: `cloudflared tunnel --url http://localhost:3350`

### Pinggy {#pinggy}

- Nessuna installazione richiesta su macOS
- Esecuzione: `ssh -R 80:localhost:3350 a.pinggy.io`
- Piano gratuito limitato a 60 minuti,
  [consulta il sito per maggiori informazioni](https://pinggy.io/)

### ngrok {#ngrok}

::: warning Dominio persistente

ngrok assegna un unico dominio persistente a tutti gli account gratuiti al
momento della registrazione, che, se trapela, non si può cambiare. Per questo
motivo è consigliato solo ai clienti paganti di ngrok.

:::

- Installazione: `brew install ngrok` (macOS) o
  [consulta il sito per le istruzioni di installazione](https://ngrok.com)
- Esecuzione: `ngrok http http://localhost:3350`
