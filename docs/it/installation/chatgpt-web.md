---
description:
  Usa ChatGPT nel browser web con Ableton Live. Aggiungi Producer Pal su
  chatgpt.com tramite un tunnel web, che espone Live su internet pubblico.
sourceHash: "08a40cf0bce6b1c5"
---

# App web di ChatGPT {#chatgpt-web-app}

Usa Producer Pal nel tuo browser web su [chatgpt.com](https://chatgpt.com/),
l'app web ChatGPT di OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Account ChatGPT](https://chatgpt.com) (potrebbe servire un abbonamento a
  pagamento per aggiungere un server MCP personalizzato)
- [Tunnel web](./remote-access#web-tunnels) (ad es. Cloudflare o Pinggy)

## Passaggi di installazione {#installation-steps}

<!--@include: ../_partials/install-device.md-->

### 2. Configura un tunnel web {#_2-set-up-a-web-tunnel}

Configura [un tunnel web](./remote-access#web-tunnels) per esporre il tuo server
Producer Pal locale.

Per esempio:

```bash
cloudflared tunnel --url http://localhost:3350
```

ti darà un URL pubblico come `https://abc-xyz.trycloudflare.com`:

![Tunnel web Cloudflare](/img/cloudflare-tunnel.png)

### 3. Aggiungi un server MCP personalizzato {#_3-add-a-custom-mcp-server}

Vai su [ChatGPT → Plugins](https://chatgpt.com/plugins) e scegli Add → Add
custom MCP server:

![Aggiunta di un server MCP personalizzato in ChatGPT Plugins](/img/chatgpt-setup.png)

Compila il modulo e scegli "Create as a plugin":

- Name: quello che vuoi (ad es. `Producer Pal`)
- Server URL: l'URL del tuo tunnel + `/mcp` (ad es.
  `https://abc-xyz.trycloudflare.com/mcp`)
- Nessuna autenticazione
- Spunta "I understand and want to continue"

![Modulo del server MCP personalizzato in ChatGPT](/img/chatgpt-setup2.png)

### 4. Connetti il plugin {#_4-connect-the-plugin}

Connetti il nuovo plugin quando ti viene chiesto:

![Connessione del plugin Producer Pal in ChatGPT](/img/chatgpt-connect.png)

### 5. Seleziona il plugin in una conversazione {#_5-select-the-plugin-in-a-conversation}

In ogni conversazione in cui vuoi usare Producer Pal, seleziona il plugin dal
menu +:

![Selezione del plugin Producer Pal in ChatGPT](/img/chatgpt-enable-tools.png)

### 6. Inizia a usare Producer Pal {#_6-start-using-producer-pal}

Inizia la chat con "connettiti ad Ableton":

![ChatGPT connesso correttamente a Producer Pal](/img/chatgpt-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[Guida alla risoluzione dei problemi](/support/troubleshooting).
