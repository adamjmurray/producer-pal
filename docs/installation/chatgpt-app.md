---
translate: true
description:
  Connect the ChatGPT desktop app (formerly the Codex app) to Ableton Live.
  Install the Producer Pal plugin in Codex mode and start a conversation.
---

# ChatGPT App

OpenAI's ChatGPT desktop app is an easy way to use Producer Pal with an OpenAI
account.

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Use Codex mode, not ChatGPT

Producer Pal only works in the app's **Codex** mode. MCP servers are configured
on the Codex side, and the tools aren't reachable from ChatGPT (Chat or Work).
Switch with the mode dropdown at the top of the sidebar:

<img src="/img/chatgpt-app-codex-mode.png" alt="Switching to Codex mode" width="300"/>

:::

::: info Formerly the Codex app

In July 2026, OpenAI merged the Codex app into the ChatGPT desktop app, which
now has ChatGPT (Chat and Work) and Codex together in one app. If you had the
Codex app installed, it updated into this app and kept your projects and
settings.

The older ChatGPT desktop app is now called "ChatGPT Classic". Setup there is
similar, but it's no longer officially supported — the new app is recommended.

:::

## Requirements

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download) (required by Codex; Producer Pal
  itself only needs 20+)
- [ChatGPT desktop app](https://chatgpt.com/download) (requires an OpenAI
  account) — use the main download button. The same page also offers **ChatGPT
  Classic**, which is the older app, not this one.
- A paid ChatGPT plan is recommended

## Installation Steps

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Install the Producer Pal plugin

1. Download
   <a href="/downloads/producer-pal-codex.zip" download>producer-pal-codex.zip</a>
   and leave it zipped.
2. In **Codex** mode, open **Plugins** and choose **Upload plugin archive**.
3. Select the ZIP and confirm installation.

The plugin runs `npx -y producer-pal@latest` and reconnects when Live restarts.
If you already added Producer Pal as a custom MCP server, remove that entry
before using the plugin. A disabled entry with the same server name overrides
the plugin's server.

::: details Manual setup if archive upload is unavailable

In the ChatGPT app, go to Settings &rarr; Plugins &rarr; MCPs and click "+ Add
server":

<img src="/img/chatgpt-app-mcp-server-settings.png" alt="ChatGPT app MCP Servers settings page" width="650"/><br>

<!--@include: ../_partials/mcp-option-npx.md-->

Set **Type** to **STDIO** and fill in:

- **Name:** `Producer Pal`
- **Command to launch:** `npx`
- **Arguments:** `-y` and `producer-pal@latest` as separate entries (click "+
  Add argument" for each one)

<img src="/img/chatgpt-app-add-mcp-stdio.png" alt="STDIO MCP configuration for Producer Pal" width="650"/><br>

<!--@include: ../_partials/mcp-option-http.md-->

Set **Type** to **Streamable HTTP** and fill in:

- **Name:** `Producer Pal`
- **URL:** `http://localhost:3350/mcp`

<img src="/img/chatgpt-app-add-mcp-http.png" alt="Streamable HTTP MCP configuration for Producer Pal" width="650"/>

Save the server, then select **Restart** so ChatGPT picks it up.

**Shared with Codex CLI**

The desktop app, [Codex CLI](./codex-cli), and the Codex IDE extension share the
same MCP configuration (`~/.codex/config.toml`), so adding Producer Pal in one
place makes it available in the others.

:::

### 2. Start a Conversation

Check that the mode dropdown at the top of the sidebar says **Codex**.

Codex works in a project, chosen with **Choose project** above the composer. An
empty folder is recommended for Producer Pal sessions (shown as **Producer Pal**
in the screenshot). Feel free to put reference documents in it, such as common
workflow instructions or details of your preferred musical style and production
techniques.

With Live open, start a conversation with "connect to ableton":

<img src="/img/chatgpt-app-conversation-start.png" alt="Starting a conversation in the ChatGPT app" width="600"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

### 3. Verify Connection

You should see a successful connection to Ableton Live:

<img src="/img/chatgpt-app-connected.png" alt="ChatGPT app successfully connected to Producer Pal" width="600"/>

You can also type `/mcp` in the composer to see the connected MCP servers.

<!--@include: ../_partials/check-it-works.md-->

## Troubleshooting

If it doesn't work, see the [Troubleshooting Guide](/support/troubleshooting).
