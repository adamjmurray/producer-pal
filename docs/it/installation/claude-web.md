---
description:
  Usa Claude nel tuo browser web con Ableton Live. Aggiungi Producer Pal a
  claude.ai tramite un tunnel web, che espone Live su internet pubblico.
sourceHash: "2d14a62b9282b33a"
---

# App web di Claude {#claude-web-app}

Usa Producer Pal nel tuo browser web su [claude.ai](https://claude.ai/), l'app
web di Claude di Anthropic.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Requisiti {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Account Claude](https://claude.ai)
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

### 3. Configura l'app web di Claude {#_3-configure-claude-web-app}

1. Vai su
   [impostazioni di claude.ai → connettori](https://claude.ai/settings/connectors)
2. Aggiungi un connettore personalizzato con l'URL del tuo tunnel + `/mcp`

   (ad es. `https://abc-xyz.trycloudflare.com/mcp`):

   ![Configurazione del connettore web di Claude](/img/claude-web-setup.png)

### 4. Verifica l'installazione {#_4-verify-installation}

Dovresti vedere i tool di Producer Pal nel menu "Connectors" di Claude
(assicurati che sia attivo quando inizi una conversazione):

![Tool di Producer Pal nell'app web di Claude](/img/claude-web-tool-list.png)

### 5. Inizia a usare Producer Pal {#_5-start-using-producer-pal}

1. Inizia una conversazione con "connettiti ad Ableton"
2. Consenti l'uso dei tool di Producer Pal quando Claude prova a usarli:

![Richiesta di autorizzazione dei tool nell'app web di Claude](/img/claude-web-permissions.png)

![L'app web di Claude connessa correttamente a Producer Pal](/img/claude-web-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[guida alla risoluzione dei problemi](/support/troubleshooting).
