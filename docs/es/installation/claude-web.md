---
description:
  Usa Claude en tu navegador con Ableton Live. Añade Producer Pal a claude.ai
  mediante un túnel web, que expone Live públicamente en internet.
sourceHash: "6674372d76055758"
---

# App web de Claude {#claude-web-app}

Usa Producer Pal en tu navegador web en [claude.ai](https://claude.ai/), la app
web de Claude de Anthropic.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Cuenta de Claude](https://claude.ai)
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

### 3. Configura la app web de Claude {#_3-configure-claude-web-app}

1. Ve a
   [la configuración de claude.ai → conectores](https://claude.ai/settings/connectors)
2. Añade un conector personalizado con la URL de tu túnel + `/mcp`

   (p. ej., `https://abc-xyz.trycloudflare.com/mcp`):

   ![Configuración del conector en la web de Claude](/img/claude-web-setup.png)

### 4. Comprueba la instalación {#_4-verify-installation}

Deberías ver las herramientas de Producer Pal en el menú "Connectors" de Claude
(asegúrate de que esté activado al empezar una conversación):

![Herramientas de Producer Pal en la app web de Claude](/img/claude-web-tool-list.png)

### 5. Empieza a usar Producer Pal {#_5-start-using-producer-pal}

1. Empieza una conversación con "conéctate a Ableton"
2. Permite el uso de las herramientas de Producer Pal cuando Claude intente
   usarlas:

![Solicitud de permiso de herramientas en la web de Claude](/img/claude-web-permissions.png)

![La web de Claude conectada correctamente a Producer Pal](/img/claude-web-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
