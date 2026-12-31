---
description:
  Usa l'app web Mistral Vibe (ex Le Chat) con Ableton Live. Aggiungi Producer
  Pal tramite un tunnel web, che espone Live su internet pubblico.
sourceHash: "6bb9a7dcba51b104"
---

# App web di Mistral Vibe {#mistral-vibe-web-app}

Usa Producer Pal nel tuo browser web su
[chat.mistral.ai](https://chat.mistral.ai/), l'app web Mistral Vibe (ex Le
Chat).

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Account Mistral](https://chat.mistral.ai) (servono i privilegi di
  amministratore per creare connettori)
- [Tunnel web](./remote-access#web-tunnels) (ad es. Cloudflare o Pinggy)

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/install-device.md-->

### 2. Configura un tunnel web {#_2-set-up-a-web-tunnel}

Configura [un tunnel web](./remote-access#web-tunnels) per esporre il tuo server
Producer Pal locale.

Ad esempio:

```bash
cloudflared tunnel --url http://localhost:3350
```

ti darà un URL pubblico come `https://abc-xyz.trycloudflare.com`:

![Tunnel web Cloudflare](/img/cloudflare-tunnel.png)

### 3. Aggiungi un connettore MCP personalizzato {#_3-add-custom-mcp-connector}

1. In Vibe, apri il pannello laterale e vai su **Intelligence** → **Connectors**
2. Clicca su **+ Add Connector** e passa alla scheda **Custom MCP Connector**
3. Compila i dettagli:
   - **Connector name:** `producer-pal` (senza spazi né caratteri speciali)
   - **Connection server:** l'URL del tuo tunnel + `/mcp` (ad es.
     `https://abc-xyz.trycloudflare.com/mcp`)
   - **Authentication method:** No Authentication
4. Clicca su **Connect**

<img src="/img/le-chat-setup.png" alt="Configurazione del connettore MCP personalizzato in Mistral Vibe" width="450"/>

### 4. Attiva il connettore {#_4-enable-the-connector}

Quando inizi una nuova conversazione, clicca sul pulsante **+** e vai su
**Connectors**. Assicurati che **producer-pal** sia selezionato:

![Attivazione del connettore Producer Pal](/img/le-chat-enable-connector.png)

### 5. Inizia a usare Producer Pal {#_5-start-using-producer-pal}

Inizia una conversazione con "connettiti ad Ableton":

![Mistral Vibe connesso correttamente a Producer Pal](/img/le-chat-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[Guida alla risoluzione dei problemi](/support/troubleshooting).
