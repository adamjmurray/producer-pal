---
layout: home
title: "Producer Pal: Ableton MCP for AI music production"
titleTemplate: false
translate: true
description:
  The open Ableton MCP server and REST API. Bring any AI to Ableton Live
  (Claude, Gemini, ChatGPT, Ollama), or script Live with no AI at all. Free and
  open-source.

hero:
  name: Producer Pal™
  text: Control Ableton Live with words
  tagline:
    The open Ableton MCP server and REST API. Bring any AI (Claude, Gemini,
    ChatGPT, Ollama), or script Live with no AI at all. Free and open-source.
  image:
    src: /producer-pal-logo-animated.svg
    alt: Producer Pal
  actions:
    - theme: brand
      text: Install
      link: "#install"
    - theme: alt
      text: User Guide
      link: /guide

features:
  - title: Just Say What You Want
    details: >
      Manage tracks, edit MIDI and audio clips, tweak instruments and effects,
      and build arrangements. Do tedious edits in seconds and explore ideas
      quickly.
    link: /features
    linkText: See all features

  - title: Bring Your Own AI, or None
    details: >
      Use cloud AI (Claude, Gemini, ChatGPT), run free and private with local
      models (Unsloth, Ollama, Bionic), or skip AI entirely and script Live
      through the open REST API. No lock-in.
    link: /installation
    linkText: Setup guide

  - title: Open Source & Free Forever
    details: >
      Built on shared knowledge, shared back to all of us. No subscriptions, no
      paywalls, no premium tiers. MIT licensed and developed completely in the
      open.
    link: https://github.com/adamjmurray/producer-pal
    linkText: View on GitHub
---

<div class="quick-install">
<h2 class="quick-install-title" id="install">Install in one step</h2>
<p class="quick-install-subtitle">Add Producer Pal to your AI app, open Ableton Live, and say <strong>"connect to ableton"</strong>. The AI sets up the rest.</p>
<p class="quick-install-cost">Producer Pal is free. The AI is not, unless you run a local model: your AI provider charges for usage, including mistakes and results you don't keep.</p>
<div class="quick-install-grid">
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Code</h3>

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/claude-code">Claude Code
guide</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Codex CLI</h3>

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/codex-cli">Codex CLI guide</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Desktop</h3>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
<span class="quick-install-download-label">Download the extension</span>
<span class="quick-install-download-sub">Producer_Pal.mcpb</span>
</a>
<a class="quick-install-more" href="/installation/claude-desktop">Claude Desktop guide</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Any other MCP app</h3>

```bash
npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/other-mcp">Use it as the MCP
server command</a>
</div>
</div>
<div class="quick-install-device">
<div class="quick-install-device-text">
<h3 class="quick-install-name">No AI app? Use the built-in chat</h3>
<p>Download the Max for Live device and drop it on a MIDI track. It works with API keys and local models.</p>
<p><a class="quick-install-more" href="/installation/chat-ui">Built-in chat guide</a></p>
</div>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
<span class="quick-install-download-label">Download the device</span>
<span class="quick-install-download-sub">Producer_Pal.amxd · v{{ $frontmatter.version }}</span>
</a>
</div>
<div class="quick-install-card quick-install-api">
<h3 class="quick-install-name">No AI at all? Script Live with the REST API</h3>
<p class="quick-install-api-text"><a href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">Download the device</a> and drop it on a MIDI track. Then anything that can make an HTTP request can read and edit your Live Set.</p>

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

<a class="quick-install-more" href="/guide/rest-api">REST API guide</a>
</div>
<p class="quick-install-footnote">Needs Ableton Live 12.3+ with Max for Live. The commands need Node.js 20+. ChatGPT, Antigravity, Mistral Vibe and every other option are in the <a href="/installation">Installation Guide</a>.</p>
<p class="quick-install-footnote">Results vary by model and task and aren't guaranteed. See <a href="/support#ai-costs-and-results">AI Costs and Results</a>.</p>
</div>

## Demos

<div class="demo-grid">
  <div>
    <p class="demo-video-label">Ableton Live Project Management with Producer Pal</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/_pB3qESiIhw?si=6vrojGs5YENHtHDS"
        title="Ableton Live Project Management with Producer Pal"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Claude Desktop vs Ableton Live in 2026</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/_p6Qll5Mqcs"
        title="Claude Desktop vs Ableton Live in 2026"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Transforming MIDI with AI in Ableton via Producer Pal</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/2T_w5Roe6jY"
        title="Transforming MIDI with AI in Ableton via Producer Pal"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Talking to Ableton Live with AI (via OpenAI Realtime 2)</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/iz2dyftiSFU"
        title="Talking to Ableton Live with AI (via OpenAI Realtime 2)"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
</div>

**More helpful videos:**

- [How to setup Producer Pal with Gemini](https://www.youtube.com/watch?v=A_NXOtnR57M&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  ([written guide](/installation/api-keys#gemini)). _Note: the free use shown
  here is now very limited._
- [How to setup Producer Pal with Gemini CLI](https://www.youtube.com/watch?v=jd3wTdDqd4Y&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  (for command line users). _Note: Gemini CLI is now
  [Antigravity CLI](/installation/antigravity-cli), and the free use shown here
  is now very limited._

## About Producer Pal

Producer Pal is an **Ableton MCP** (Model Context Protocol) server packaged as a
Max for Live device, and a way to use **AI for Ableton Live** without leaving
Live. Connect an AI assistant, say what you want in plain language, and it makes
real edits in your Live Set: creating tracks, writing MIDI and audio clips,
tweaking instruments and effects, building arrangements.

It works with any MCP-compatible AI: Claude, Gemini, ChatGPT, Mistral, and local
models via Unsloth, Ollama or Bionic / LM Studio. The AI is optional. The same
device exposes an open [REST API](/guide/rest-api), so anything that can make an
HTTP request (scripts, coding agents, your own tools) can read and edit a Live
Set with no AI involved. There's also a portable [Agent Skill](/guide/skills)
for Claude Code, Codex CLI, Antigravity CLI, and any SKILL.md-compatible
runtime.

It goes beyond what one Max for Live device can do. A Python
[remote script](/guide/remote-script) (a Live control surface) adds clip
automation, undo, and loading plug-ins and presets. Small companion devices give
[full control of third-party plug-ins](/guide/plugins), add
[per-note (MPE) expression](/guide/automation#mpe), and listen to a track to
measure its level, stereo image and spectrum for mixing advice.

Producer Pal is free, open-source (MIT), and developed in the open. It is
regularly updated to support new Ableton Live features.

## Support

Join the [Discord community](https://discord.gg/rmU3DSzgwH) to ask questions,
share tips, and connect with other users. For bug reports, troubleshooting, and
more, visit the [Support page](/support).
