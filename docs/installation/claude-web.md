---
translate: true
description:
  Use Claude in your browser with Ableton Live. Add Producer Pal to claude.ai
  through a web tunnel, which puts Live on the public internet.
---

# Claude Web App

Use Producer Pal in your web browser at [claude.ai](https://claude.ai/),
Anthropic's Claude web app.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Requirements

<!--@include: ../_partials/live-requirement.md-->

- [Claude account](https://claude.ai)
- [Web tunnel](./remote-access#web-tunnels) (e.g. Cloudflare or Pinggy)

## Installation Steps

<!--@include: ../_partials/install-device.md-->

### 2. Set Up a Web Tunnel

Set up [a web tunnel](./remote-access#web-tunnels) to expose your local Producer
Pal server.

For example:

```bash
cloudflared tunnel --url http://localhost:3350
```

will give you a public URL such as `https://abc-xyz.trycloudflare.com`:

![Cloudflare web tunnel](/img/cloudflare-tunnel.png)

### 3. Configure Claude Web App

1. Go to
   [claude.ai settings → connectors](https://claude.ai/settings/connectors)
2. Add a custom connector with your tunnel URL + `/mcp`

   (e.g. `https://abc-xyz.trycloudflare.com/mcp`):

   ![Claude web connector setup](/img/claude-web-setup.png)

### 4. Verify Installation

You should see Producer Pal tools in Claude's "Connectors" menu (make sure it's
enabled when starting a conversation):

![Producer Pal tools in Claude web app](/img/claude-web-tool-list.png)

### 5. Start Using Producer Pal

1. Start a conversation with "connect to ableton"
2. Allow Producer Pal tools to be used when Claude tries to use them:

![Claude web tool permission prompt](/img/claude-web-permissions.png)

![Claude web successfully connected to Producer Pal](/img/claude-web-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Troubleshooting

If it doesn't work, see the [Troubleshooting Guide](/support/troubleshooting).
