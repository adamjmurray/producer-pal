---
description:
  Usa la app web de Mistral Vibe (antes Le Chat) con Ableton Live. Añade
  Producer Pal mediante un túnel web, que deja Live expuesto en internet
  público.
sourceHash: "9220c8e9b54870e4"
---

# App web de Mistral Vibe {#mistral-vibe-web-app}

Usa Producer Pal en tu navegador web en
[chat.mistral.ai](https://chat.mistral.ai/), la app web de Mistral Vibe (antes
Le Chat).

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Cuenta de Mistral](https://chat.mistral.ai) (se necesitan permisos de
  administrador para crear conectores)
- [Túnel web](./remote-access#web-tunnels) (p. ej., Cloudflare o Pinggy)

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/install-device.md-->

### 2. Configura un túnel web {#_2-set-up-a-web-tunnel}

Configura [un túnel web](./remote-access#web-tunnels) para exponer tu servidor
local de Producer Pal.

Por ejemplo:

```bash
cloudflared tunnel --url http://localhost:3350
```

te dará una URL pública como `https://abc-xyz.trycloudflare.com`:

![Túnel web de Cloudflare](/img/cloudflare-tunnel.png)

### 3. Añade un conector MCP personalizado {#_3-add-custom-mcp-connector}

1. En Vibe, abre el panel lateral y ve a **Intelligence** → **Connectors**
2. Haz clic en **+ Add Connector** y cambia a la pestaña **Custom MCP
   Connector**
3. Rellena los datos:
   - **Connector name:** `producer-pal` (sin espacios ni caracteres especiales)
   - **Connection server:** la URL de tu túnel + `/mcp` (p. ej.,
     `https://abc-xyz.trycloudflare.com/mcp`)
   - **Authentication method:** No Authentication
4. Haz clic en **Connect**

<img src="/img/le-chat-setup.png" alt="Configuración del conector MCP personalizado en Mistral Vibe" width="450"/>

### 4. Activa el conector {#_4-enable-the-connector}

Al empezar una conversación nueva, haz clic en el botón **+** y ve a
**Connectors**. Asegúrate de que **producer-pal** esté marcado:

![Activar el conector de Producer Pal](/img/le-chat-enable-connector.png)

### 5. Empieza a usar Producer Pal {#_5-start-using-producer-pal}

Empieza una conversación con "conéctate a Ableton":

![Mistral Vibe conectado correctamente a Producer Pal](/img/le-chat-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
