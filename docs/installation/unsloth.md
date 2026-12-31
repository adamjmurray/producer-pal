---
translate: true
description:
  Control Ableton Live offline from Unsloth's own chat window. Download a local
  model, add Producer Pal as an MCP server, and adjust it for small models.
---

# Unsloth

Run Producer Pal fully offline with Unsloth, a free app that downloads and runs
AI models on your own computer and has its own chat window. Prefer Producer
Pal's chat window? See [Unsloth in the Built-in Chat UI](./local-ai#unsloth).

<!--@include: ../_partials/local-app-warning.md-->

## Requirements

<!--@include: ../_partials/live-requirement.md-->

- [Unsloth Desktop](https://unsloth.ai/docs/desktop)
- [Node.js 20+](https://nodejs.org/en/download)

Unsloth is free, and so is running models on your computer.

## Installation Steps

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Install a Compatible Model

Download a model in Unsloth under **Model hub** that supports tools. If your
computer can handle it, Qwen 3.8 Flash Next, Qwen 4 and Inkling 2 Mini work
best. Smaller versions of Qwen, Gemma or Mistral also work. Pick the size
Unsloth suggests for your computer.

### 2. Add Producer Pal to Unsloth

In the chat box, click **+** &rarr; **More** &rarr; **MCP**. An **MCP** button
appears in the chat box:

<img src="/img/unsloth-enable-mcp-servers.png" alt="Turning on MCP in Unsloth's chat box" width="450"/>

Click **MCP** &rarr; **Manage MCP servers**, then **Add server**:

<img src="/img/unsloth-manage-mcp-servers.png" alt="Manage MCP servers in Unsloth" width="550"/>

Fill in:

- **Display name:** `Producer Pal`
- **Executable:** `npx`
- **Arguments:** use **Add argument** to add `-y` and `producer-pal@latest` as
  two separate arguments

<img src="/img/unsloth-add-mcp-server.png" alt="Adding Producer Pal as an MCP server in Unsloth" width="450"/>

This way Unsloth can start before Live, and it tells you when Live or the device
isn't running.

Click **Test connection**, then **Add server**. Producer Pal shows in the list,
switched on:

<img src="/img/unsloth-mcp-server-list.png" alt="Producer Pal in Unsloth's MCP server list" width="450"/>

Close the list, click **MCP** again and check **Producer Pal**:

<img src="/img/unsloth-enable-producer-pal-mcp.png" alt="Producer Pal checked in Unsloth's MCP menu" width="550"/>

::: warning Important: let the Skills through

Unsloth shows the AI only the first 16,000 characters of a tool result.
Connecting loads Producer Pal's Skills, which are longer, so the AI misses most
of them. Open Unsloth's **Settings** &rarr; **Chat** and set **Tool output
length** to **128,000**:

<img src="/img/unsloth-tool-output-length.png" alt="Tool output length set to 128,000 in Unsloth's chat settings" width="650"/>

:::

::: tip Turned on Remote access or LAN access?

Unsloth then won't start `npx`. Run Live with the device first, and add
`http://localhost:3350/mcp` as the server's URL instead.

:::

### 3. Start Using Producer Pal

Load your model in the model picker in the chat box.

<!--@include: ../_partials/unsloth-context.md-->

With Live open, start a conversation and say "connect to ableton".

Unsloth asks before each tool call. Click **Always allow** to stop it asking for
that tool:

<img src="/img/unsloth-mcp-permissions.png" alt="Unsloth asking to allow a Producer Pal tool call" width="550"/>

To stop it asking at all, click the approval button in the chat box (a shield,
or **Ask for approval** in a wider window) and pick **Run Automatically**. This
applies to every tool, so only do it if none of your other tools could do harm
without asking first.

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/unsloth-connected.png" alt="Unsloth connected to Producer Pal" width="650"/>

### 4. Tune It for Your Model (Recommended)

**Do this only after step 3,** once the device is in your Live Set. Small model
mode hides the tool that sets Producer Pal up.

Small models do much better with a short tool list and simpler tools, and these
settings leave more room in a small context window. Skip this step if your
computer can run a big model such as Qwen 3.8 Flash Next, Qwen 4 or Inkling 2
Mini: those do better without it.

Edit Producer Pal under **MCP** &rarr; **Manage MCP servers** and add these
arguments, one field each (a flag and its value are two separate arguments):

<!--@include: ../_partials/small-model-flags.md-->

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## Local Model Tips

<!--@include: ../_partials/local-model-tips.md-->

## Troubleshooting

- **The model answers but never uses Producer Pal:** check that **Producer Pal**
  is checked under **MCP** in the chat box, that its switch is on under **Manage
  MCP servers**, and that the model supports tools.

If it doesn't work, see the [Troubleshooting Guide](/support/troubleshooting).
