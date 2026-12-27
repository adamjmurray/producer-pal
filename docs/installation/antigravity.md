---
translate: true
description:
  Connect Google Antigravity, the desktop agent app for Gemini models, to
  Ableton Live by adding Producer Pal to its MCP config file.
---

# Google Antigravity

Google's agent app for Gemini models. Setup takes one extra step compared to the
other desktop apps, because custom MCP servers are added by editing a config
file instead of filling in a form.

<!--@include: ../_partials/plan-usage-note.md-->

## Requirements

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Google Antigravity](https://antigravity.google/) (requires a Google account)

Producer Pal doesn't need the IDE version — the standard app is enough. The IDE
works the same way if you'd rather use it (there's an "Install IDE" button in
the top right of the app).

## Installation Steps

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Open the MCP Config

Go to Settings &rarr; Customizations and find **Installed MCP Servers**. The
Skills list above it is long, so collapse **Skills** or scroll past it. Click
**Open MCP Config**:

<img src="/img/antigravity-mcp-server-setup.png" alt="Antigravity's Customizations settings with the Open MCP Config button" width="650"/>

That opens `~/.gemini/config/mcp_config.json` in an editor. Antigravity has no
in-app form for custom MCP servers, so you add them in this file.

::: tip Have Antigravity CLI installed?

[Antigravity CLI](./antigravity-cli) reads the same file and can write it for
you. Skip the editing and run:

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

Then click **Refresh** in Customizations (see step 2).

:::

### 2. Add Producer Pal

<!--@include: ../_partials/mcp-option-npx.md-->

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    }
  }
}
```

::: tip Only need some of the tools?

Narrow the toolset and every conversation gets smaller:

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
    }
  }
}
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```json
{
  "mcpServers": {
    "producer-pal": {
      "serverUrl": "http://localhost:3350/mcp"
    }
  }
}
```

Save the file, then click **Refresh** back in Customizations. Producer Pal
should appear under Installed MCP Servers with its tools enabled:

<img src="/img/antigravity-mcp-server-success.png" alt="Producer Pal listed as an installed MCP server in Antigravity" width="650"/>

### 3. Start Using Producer Pal

With Live open, start a conversation with "connect to ableton". Allow Producer
Pal tools when Antigravity asks:

<img src="/img/antigravity-permissions.png" alt="Antigravity asking permission to use a Producer Pal tool" width="650"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/antigravity-success.png" alt="Antigravity successfully connected to Producer Pal" width="650"/>

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## Troubleshooting

If it doesn't work, see the [Troubleshooting Guide](/support/troubleshooting).
