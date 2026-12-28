---
description:
  Nutze ChatGPT im Browser mit Ableton Live. Füge Producer Pal auf chatgpt.com
  über einen Web-Tunnel hinzu, der Live ins öffentliche Internet stellt.
sourceHash: "f0e9affda6fc3901"
---

# ChatGPT-Web-App {#chatgpt-web-app}

Nutze Producer Pal in deinem Webbrowser auf [chatgpt.com](https://chatgpt.com/),
der ChatGPT-Web-App von OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [ChatGPT-Konto](https://chatgpt.com) (für einen eigenen MCP-Server ist
  eventuell ein kostenpflichtiges Abo nötig)
- [Web-Tunnel](./remote-access#web-tunnels) (z. B. Cloudflare oder Pinggy)

## Installationsschritte {#installation-steps}

<!--@include: ../_partials/install-device.md-->

### 2. Web-Tunnel einrichten {#_2-set-up-a-web-tunnel}

Richte [einen Web-Tunnel](./remote-access#web-tunnels) ein, um deinen lokalen
Producer-Pal-Server erreichbar zu machen.

Zum Beispiel liefert

```bash
cloudflared tunnel --url http://localhost:3350
```

eine öffentliche URL wie `https://abc-xyz.trycloudflare.com`:

![Cloudflare-Web-Tunnel](/img/cloudflare-tunnel.png)

### 3. Eigenen MCP-Server hinzufügen {#_3-add-a-custom-mcp-server}

Geh zu [ChatGPT → Plugins](https://chatgpt.com/plugins) und wähle Add → Add
custom MCP server:

![Eigenen MCP-Server in den ChatGPT-Plugins hinzufügen](/img/chatgpt-setup.png)

Füll das Formular aus und wähle „Create as a plugin“:

- Name: Beliebig (z. B. `Producer Pal`)
- Server-URL: Deine Tunnel-URL + `/mcp` (z. B.
  `https://abc-xyz.trycloudflare.com/mcp`)
- Keine Authentifizierung
- Hak „I understand and want to continue“ an

![Formular für einen eigenen MCP-Server in ChatGPT](/img/chatgpt-setup2.png)

### 4. Plug-in verbinden {#_4-connect-the-plugin}

Verbinde das neue Plug-in, wenn du dazu aufgefordert wirst:

![Das Producer-Pal-Plug-in in ChatGPT verbinden](/img/chatgpt-connect.png)

### 5. Plug-in in einer Unterhaltung auswählen {#_5-select-the-plugin-in-a-conversation}

Wähle in jeder Unterhaltung, in der du Producer Pal nutzen willst, das Plug-in
im +-Menü aus:

![Das Producer-Pal-Plug-in in ChatGPT auswählen](/img/chatgpt-enable-tools.png)

### 6. Producer Pal verwenden {#_6-start-using-producer-pal}

Beginne den Chat mit „verbinde dich mit Ableton“:

![ChatGPT erfolgreich mit Producer Pal verbunden](/img/chatgpt-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh dir die
[Anleitung zur Fehlerbehebung](/support/troubleshooting) an.
