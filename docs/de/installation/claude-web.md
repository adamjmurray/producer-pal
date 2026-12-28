---
description:
  Nutze Claude im Browser mit Ableton Live. Füge Producer Pal über einen
  Web-Tunnel zu claude.ai hinzu, der Live ins öffentliche Internet stellt.
sourceHash: "fab8f53143014718"
---

# Claude-Web-App {#claude-web-app}

Nutze Producer Pal in deinem Webbrowser auf [claude.ai](https://claude.ai/), der
Claude-Web-App von Anthropic.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Voraussetzungen {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Claude-Konto](https://claude.ai)
- [Web-Tunnel](./remote-access#web-tunnels) (z. B. Cloudflare oder Pinggy)

## Installationsschritte {#installation-steps}

<!--@include: ../_partials/install-device.md-->

### 2. Web-Tunnel einrichten {#_2-set-up-a-web-tunnel}

Richte [einen Web-Tunnel](./remote-access#web-tunnels) ein, um deinen lokalen
Producer-Pal-Server öffentlich erreichbar zu machen.

Zum Beispiel liefert dir

```bash
cloudflared tunnel --url http://localhost:3350
```

eine öffentliche URL wie `https://abc-xyz.trycloudflare.com`:

![Cloudflare-Web-Tunnel](/img/cloudflare-tunnel.png)

### 3. Claude-Web-App konfigurieren {#_3-configure-claude-web-app}

1. Öffne
   [claude.ai-Einstellungen → Connectors](https://claude.ai/settings/connectors)
2. Füge einen benutzerdefinierten Connector mit deiner Tunnel-URL + `/mcp` hinzu

   (z. B. `https://abc-xyz.trycloudflare.com/mcp`):

   ![Einrichtung des Connectors in der Claude-Web-App](/img/claude-web-setup.png)

### 4. Installation überprüfen {#_4-verify-installation}

Im Menü „Connectors“ von Claude solltest du die Producer-Pal-Tools sehen (achte
darauf, dass sie aktiviert sind, wenn du eine Unterhaltung beginnst):

![Producer-Pal-Tools in der Claude-Web-App](/img/claude-web-tool-list.png)

### 5. Producer Pal verwenden {#_5-start-using-producer-pal}

1. Beginne eine Unterhaltung mit „verbinde dich mit Ableton“
2. Erlaube die Nutzung der Producer-Pal-Tools, wenn Claude sie verwenden will:

![Berechtigungsabfrage für Tools in der Claude-Web-App](/img/claude-web-permissions.png)

![Claude-Web-App erfolgreich mit Producer Pal verbunden](/img/claude-web-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh im
[Leitfaden zur Fehlerbehebung](/support/troubleshooting) nach.
