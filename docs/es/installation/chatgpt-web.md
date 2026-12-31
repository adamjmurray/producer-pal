---
description:
  Usa ChatGPT en tu navegador con Ableton Live. Añade Producer Pal en
  chatgpt.com mediante un túnel web, lo que expone Live a la internet pública.
sourceHash: "a821a2930ea650ff"
---

# Aplicación web de ChatGPT {#chatgpt-web-app}

Usa Producer Pal en tu navegador web en [chatgpt.com](https://chatgpt.com/), la
aplicación web ChatGPT de OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Cuenta de ChatGPT](https://chatgpt.com) (puede que necesites una suscripción
  de pago para añadir un servidor MCP personalizado)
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

### 3. Añade un servidor MCP personalizado {#_3-add-a-custom-mcp-server}

Ve a [ChatGPT → Plugins](https://chatgpt.com/plugins) y elige Add → Add custom
MCP server:

![Añadir un servidor MCP personalizado en los Plugins de ChatGPT](/img/chatgpt-setup.png)

Rellena el formulario y elige "Create as a plugin":

- Name: el que quieras (p. ej., `Producer Pal`)
- Server URL: la URL de tu túnel + `/mcp` (p. ej.,
  `https://abc-xyz.trycloudflare.com/mcp`)
- Sin autenticación
- Marca "I understand and want to continue"

![Formulario de servidor MCP personalizado de ChatGPT](/img/chatgpt-setup2.png)

### 4. Conecta el plugin {#_4-connect-the-plugin}

Conecta el nuevo plugin cuando se te pida:

![Conectar el plugin de Producer Pal en ChatGPT](/img/chatgpt-connect.png)

### 5. Selecciona el plugin en una conversación {#_5-select-the-plugin-in-a-conversation}

En cada conversación en la que quieras usar Producer Pal, selecciona el plugin
en el menú +:

![Seleccionar el plugin de Producer Pal en ChatGPT](/img/chatgpt-enable-tools.png)

### 6. Empieza a usar Producer Pal {#_6-start-using-producer-pal}

Empieza el chat con "conéctate a Ableton":

![ChatGPT conectado correctamente a Producer Pal](/img/chatgpt-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
