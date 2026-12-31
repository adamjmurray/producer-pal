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
on the Codex side, and the tools aren't reachable from ChatGPT mode. Switch with
the mode dropdown at the top of the sidebar:

<img src="/img/chatgpt-app-codex-mode.png" alt="Switching to Codex mode" width="300"/>

:::

::: info Formerly the Codex app

In July 2026, OpenAI merged the Codex app into the ChatGPT desktop app, which
now has ChatGPT and Codex together in one app. If you had the Codex app
installed, it updated into this app and kept your projects and settings.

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

If you added Producer Pal as a custom MCP server before, remove that entry
first. Otherwise every tool is listed twice, which wastes the AI's context, and
a disabled old entry can switch the plugin's server off.

1. Download
   <a href="/downloads/producer-pal-codex.zip" download>producer-pal-codex.zip</a>
   and leave it zipped.
2. In **Codex** mode, click **Plugins** in the left sidebar and choose **Add**
   &rarr; **Upload plugin archive**. Use the sidebar, not Settings &rarr;
   Plugins, which has no upload option:

   <img src="/img/chatgpt-app-plugin-upload-menu.png" alt="Upload plugin archive in the Plugins Add menu" width="500"/>

3. Drop in the ZIP, or pick it with **Choose file**, and click **Add plugin**.
4. On the Producer Pal plugin page, click **Connect** in the upper right. It
   should connect without errors:

   <img src="/img/chatgpt-app-plugin-connect.png" alt="The Producer Pal plugin page with the Connect button" width="650"/>

The plugin runs `npx -y producer-pal@latest` and reconnects when Live restarts.

::: details Manual setup if archive upload is unavailable

In the ChatGPT app, go to Settings &rarr; Plugins and choose **Add** &rarr;
**Add MCP server**. Use Settings here, not the sidebar's Plugins &rarr; Add
&rarr; Add custom MCP server, which only takes a URL:

<img src="/img/chatgpt-app-mcp-server-settings.png" alt="Add MCP server in the Settings Plugins Add menu" width="650"/><br>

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

With Live open, start the conversation one of two ways:

- On the Producer Pal plugin page, click **Connect to Ableton Live**. A new chat
  opens with the message ready to send.
- Or start a new chat, click **+** in the composer and pick **Producer Pal**
  under Plugins, then say "connect to ableton":

  <img src="/img/chatgpt-app-plugin-add-to-chat.png" alt="Adding the Producer Pal plugin to a new chat" width="650"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

### 3. Verify Connection

You should see a successful connection to Ableton Live:

<img src="/img/chatgpt-app-connected.png" alt="ChatGPT app successfully connected to Producer Pal" width="600"/>

You can also type `/mcp` in the composer to see the connected MCP servers.

<!--@include: ../_partials/check-it-works.md-->

## Troubleshooting

If it doesn't work, see the [Troubleshooting Guide](/support/troubleshooting).
