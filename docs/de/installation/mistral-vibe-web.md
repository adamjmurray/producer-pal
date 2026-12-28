---
description:
  Nutze die Mistral Vibe Web-App (früher Le Chat) mit Ableton Live. Füge
  Producer Pal über einen Web-Tunnel hinzu, der Live ins öffentliche Internet
  stellt.
sourceHash: "850de0e9aae9a29a"
---

# Mistral Vibe Web-App {#mistral-vibe-web-app}

Nutze Producer Pal in deinem Webbrowser unter
[chat.mistral.ai](https://chat.mistral.ai/), der Mistral Vibe Web-App (früher Le
Chat).

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Mistral-Konto](https://chat.mistral.ai) (Admin-Rechte nötig, um Connectors zu
  erstellen)
- [Web-Tunnel](./remote-access#web-tunnels) (z. B. Cloudflare oder Pinggy)

## Installation {#installation-steps}

<!--@include: ../_partials/install-device.md-->

### 2. Web-Tunnel einrichten {#_2-set-up-a-web-tunnel}

Richte [einen Web-Tunnel](./remote-access#web-tunnels) ein, um deinen lokalen
Producer-Pal-Server erreichbar zu machen.

Zum Beispiel:

```bash
cloudflared tunnel --url http://localhost:3350
```

gibt dir eine öffentliche URL wie `https://abc-xyz.trycloudflare.com`:

![Cloudflare-Web-Tunnel](/img/cloudflare-tunnel.png)

### 3. Custom MCP Connector hinzufügen {#_3-add-custom-mcp-connector}

1. Öffne in Vibe die Seitenleiste und gehe zu **Intelligence** → **Connectors**
2. Klicke auf **+ Add Connector** und wechsle zum Tab **Custom MCP Connector**
3. Fülle die Angaben aus:
   - **Connector name:** `producer-pal` (keine Leerzeichen oder Sonderzeichen)
   - **Connection server:** Deine Tunnel-URL + `/mcp` (z. B.
     `https://abc-xyz.trycloudflare.com/mcp`)
   - **Authentication method:** No Authentication
4. Klicke auf **Connect**

<img src="/img/le-chat-setup.png" alt="Einrichtung des Custom MCP Connectors in Mistral Vibe" width="450"/>

### 4. Connector aktivieren {#_4-enable-the-connector}

Wenn du eine neue Unterhaltung beginnst, klicke auf den **+**-Button und gehe zu
**Connectors**. Achte darauf, dass **producer-pal** angehakt ist:

![Den Producer-Pal-Connector aktivieren](/img/le-chat-enable-connector.png)

### 5. Producer Pal verwenden {#_5-start-using-producer-pal}

Beginne eine Unterhaltung mit „verbinde dich mit Ableton“:

![Mistral Vibe erfolgreich mit Producer Pal verbunden](/img/le-chat-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh dir die
[Anleitung zur Fehlerbehebung](/support/troubleshooting) an.
