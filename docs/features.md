---
translate: true
title: Features
description:
  Full feature list for Producer Pal, the Ableton MCP server that brings AI to
  Ableton Live, with 22 tools for tracks, MIDI/audio clips, devices, and
  arrangements.
---

# Features

Producer Pal is an Ableton MCP server that lets any AI read, create, and modify
your Live Set. Tell the AI what you want and it uses more than 20 tools to work
with tracks, clips, devices, and the arrangement.

It works with virtually any AI, including its
[built-in Chat UI](/guide/chat-ui), desktop apps like
[Claude Desktop](/installation/claude-desktop) and
[ChatGPT](/installation/chatgpt-app), CLI tools, and web apps. Coding agents can
use the portable [Agent Skill](/guide/skills) instead of MCP, and the
[REST API](/guide/rest-api) exposes the same tools over plain HTTP with no AI in
the loop.

[Get started →](/installation)

## What It Can Do

- **Tracks and mixing**: add MIDI, audio, and return tracks; set gain, pan,
  sends, routing, monitoring, mute/solo/arm, names, and colors.
  [Track tools →](/features/tools#track-tools)
- **MIDI clips**: write and edit notes in a
  [text notation](#custom-music-notation) built for language models, with
  velocity ranges, probability, and complex rhythms, then reshape them with
  [transforms](#transforms). [Clip tools →](/features/tools#clip-tools)
- **Audio clips**: place samples, set gain, pitch shift, and warp settings,
  reshape the region, and arrange them on the timeline. Producer Pal manages
  audio but can't listen to it; see [Limitations](/features/limitations). It can
  [send a clip's source file](/features/tools#sample-audio) to an AI that can,
  and with a [PPal Analyzer](#ppal-analyzer) on a track it can
  [measure the sound](/features/tools#ppal-read-track) for mixing advice.
  [Clip tools →](/features/tools#clip-tools)
- **Arrangement**: place, move, split, and duplicate clips along the timeline,
  add locators, and stack alternate versions on [take lanes](#take-lanes).
  [Clip tools →](/features/tools#clip-tools)
- **Automation**: draw envelopes on clips for mixer and device parameters, with
  ramps, jumps and curves. On Arrangement clips it writes the track's automation
  over the clip, with limits. Needs the [remote script](/guide/remote-script);
  see [Clip Automation](/guide/automation) and
  [Limitations](/features/limitations).
- **Session view**: create scenes, capture what's playing into a new one, and
  give a scene its own tempo and time signature.
  [Scene tools →](/features/tools#scene-tools)
- **Devices and instruments**: add and control native Live instruments and
  effects, build Drum Racks and Simpler instruments from samples, move devices
  into racks, and drive macro variations. Third-party VST/AU plug-ins can be
  added with [full control](/guide/plugins) so every parameter is controllable
  (remote script and Live 12.4+); one Live already loaded needs a mapping step,
  see [Limitations](/features/limitations).
  [Device tools →](/features/tools#device-tools)
- **Library**: search Live's browser by name or tag, browse its category
  taxonomy, rank samples by similarity to a seed sample, and list installed
  plug-ins (Live 12.4+). Folders you add to Places in Live's browser are
  searched too. [Library →](/features/tools#ppal-library)
- **Playback**: start and stop Session or Arrangement playback, launch clips and
  scenes, set loop points, and jump to locators.
  [Playback →](/features/tools#ppal-playback)
- **Project settings and overview**: read every track and scene in one call,
  with a clip count per track; change tempo, time signature, and scale.
  [Live Set tools →](/features/tools#live-set-tools)
- **Context & memory**: project notes, global preferences, and memory the AI
  builds as you work. [Context & Memory →](/guide/context)

Every tool, with its full parameter list:
**[Tool Reference →](/features/tools)**

What it can't do (recognizing or generating audio, seeing time signature
changes, grouping tracks): **[Limitations →](/features/limitations)**

### PPal Analyzer {#ppal-analyzer}

A companion audio effect that measures a track while Live plays: level, stereo
width, phase and frequency balance. The AI uses the numbers for mixing advice,
and asks before adding one. By default it keeps itself the last device on the
track, so it measures all the others.
[Read Track →](/features/tools#ppal-read-track)

## MIDI Notation {#custom-music-notation}

Producer Pal gives the AI a text-based music notation to compose in, rather than
raw MIDI note data, so it can translate "bar 3, beat 2" into the right position
in a clip or on the arrangement timeline. Used by
[Create Clip](/features/tools#ppal-create-clip),
[Update Clip](/features/tools#ppal-update-clip), and
[Read Clip](/features/tools#ppal-read-clip).

Three notations are available. The device setting picks the default, and a
client can [override it per request](/guide/rest-api#per-request-notation):

- **[`bar|beat`](/features/midi-notation#bar-beat)**: the default. Compact and
  expressive: pitches are names (`C3`, `F#4`), time is `bar|beat` (`1|1`,
  `2|3`), durations are note values (`n/4`, `n/8`), plus velocity ranges,
  probability, and bar copying.
- **[MIDI JSON](/features/midi-notation#midi-json)**: notes as a compact JSON
  array. The most exact, and the easiest for coding agents to generate and
  parse.
- **[Stark](/features/midi-notation#stark)**: a literal, round-trippable
  notation with chord symbols and event-based drum lines, friendly to small and
  local models.

[Read the full notation guide →](/features/midi-notation)

## Transforms {#transforms}

Apply complex changes to clips using math expressions via
[Create Clip](/features/tools#ppal-create-clip),
[Update Clip](/features/tools#ppal-update-clip), and
[Duplicate](/features/tools#ppal-duplicate). Transforms work the same way in
every notation. When updating or duplicating multiple clips at once, one
transform string broadcasts across every clip/copy. Use `clip.index` arithmetic
or `clipseq()` inside the string for per-clip variation:

- **Transform MIDI notes**: velocity, pitch, timing, duration, probability
- **Transform audio clips**: gain, pitch shift
- **Shapes**: LFO waveforms (`sin`, `cos`, `tri`, `saw`, `square`), ramps,
  curves, randomization with arbitrary ranges, choose from sets of values (e.g.
  chord notes)
- **Context variables**: Access note order (`note.index`), clip metadata
  (`clip.duration`, `clip.index`, `clip.position`) in expressions
- **Selectors**: Target specific pitch ranges (e.g., `C3:`, `C3-C5:`) or time
  ranges (e.g., `1|1-2|4:`), or both in either order (e.g., `C3 1|1-2|4:` or
  `1|1-2|4 C3:`)

[Read the full transforms guide →](/features/midi-notation#transforms)

## Paths {#paths}

Everything in your Live Set has a short address, counting from 0: `t2` is the
third track, `t2/s3` a clip slot, `s3` a scene, `rt0` the first return track,
`mt` the main track, `t1/d0` a device, and `t1/d0/pC1` a Drum Rack pad. Reads
report a path next to every id and the write tools accept one, so the AI can act
on what it just read instead of looking it up again.

An arrangement clip is addressed by a position on the timeline: `t0[5|1]` is the
clip playing at bar 5 on track 0, even if it started earlier, and `t0/l1[5|1]`
the one on its second [take lane](#take-lanes). A position can name a locator
rather than counting bars, `t0[loc:Chorus]`, which still lands right after you
move that section.

A `+` names a place that doesn't exist yet, for creating or moving: `t+` appends
a track, `s+` a scene, `rt+` a return track, and deeper in a path `t0/d+` a
device, `t0/d0/c+` a rack chain, and `t0/l+` a take lane.

A device can also be named by kind: `t0/inst` is the track's instrument wherever
it sits, and `t0/afx0` / `t0/mfx0` its first audio / MIDI effect.

## Take Lanes {#take-lanes}

Live's take lanes stack alternate versions of an arrangement clip at the same
position, and only the active take plays, so you can audition variations without
cluttering the timeline.

- A lane is part of the path: `t2/l0` is the third track's first take lane.
  Plain `t2` is the main lane. The AI can create clips on lanes, stack copies,
  and move clips between lanes and tracks.
- Limits: up to 10 take lanes per track from Producer Pal, and Live's API can't
  remove take-lane clips. Expand the take-lane arrow on a track header in Live
  to see them.

Full details are in the [tool reference](/features/tools#take-lanes).

## Network Control

Control Ableton Live from another computer on your local network by turning on
[one device setting](/installation/remote-access#local-networks). For fully
remote control, use [web tunnels](/installation/remote-access#web-tunnels).

## Small Model Mode {#small-model-mode}

Adapts Producer Pal for less capable AI models by returning simplified
[skills](#skills) and removing advanced parameters and tools from tool schemas
(for example [Manage](/features/tools#ppal-manage)). This is an ongoing R&D
effort aimed at making [local models](/installation/choose-local) viable for
completely offline, free, and private usage. Enable it on the
[device's Setup tab](/guide/device#behavior) (the default MCP clients pick up),
in the [Chat UI](/guide/chat-ui) settings, or for one MCP client with the
[`--small-model-mode` flag](/guide/npx-cli#flags). A single request can also
[override it](/guide/rest-api#per-request-small-model-mode). It's also the
biggest reduction in what a conversation costs; see
[Optimizing](/guide/optimizing#small-model-mode) for the trade-off.

## Choosing a Toolset {#toolset}

You don't have to run every tool. Withholding one drops its schema _and_ the
part of the [skills](#skills) that teaches it, so a narrower toolset makes every
conversation cheaper: `read-only` alone cuts the schemas and skills by about
65%. Worth doing if you only ever use part of Producer Pal, or if you're running
a [small/local model](/installation/choose-local) that does better with a short
tool list. See [Optimizing](/guide/optimizing) for the numbers and the other
levers.

::: info Counting the tools

Producer Pal has **22 tools** on by default. Two more are experimental and off
by default: [Direct Live API](/features/tools#ppal-live-api) and
[Subagent](#subagents). The Chat UI counts all 24, so it shows `22/24`. Other AI
apps only see the tools that are switched on: 22, or 23 with Direct Live API on.
Subagent is only in the Chat UI.

:::

Where you set it depends on the client:

- **[Chat UI](/guide/chat-ui#tools)**: the Tools tab, per conversation and per
  [preset](/guide/chat-ui#presets).
- **MCP clients via [`npx producer-pal`](/guide/npx-cli#toolset)**: the
  `--tools` and `--disable-tools` flags. Run
  `npx producer-pal@latest --list-tools` for the group names and the tools your
  device currently offers.
- **[Claude Desktop](/installation/claude-desktop)**: the extension's **Tools**
  and **Disable tools** settings.
- **[REST API](/guide/rest-api#per-request-toolset)**: the
  `x-producer-pal-disabled-tools` header, per request. This is also what the
  [Agent Skill](/guide/skills)'s `--disable-tools` flag sends.

All of these are per client, so narrowing one client's toolset leaves the Chat
UI and everything else alone, as do the
[notation and small-model-mode headers](/guide/rest-api#per-request-settings)
that travel with it. Each of the clients above keeps `ppal-connect`, since it is
how the AI connects and receives the skills. Only the raw header lets you drop
it.

## Subagents {#subagents}

In the [Chat UI](/guide/chat-ui#subagents), AI can hand a self-contained task to
a nested assistant working in the same Live Set: plan a track's arrangement,
then delegate each part and check the results. Independent tasks run in
parallel, and a subagent can be given follow-up work rather than replaced by a
fresh one.

The point is cost and context as much as speed: a worker's transcript never
enters the main conversation, only its final answer, and each worker can run a
cheaper model with a narrower toolset than the assistant directing it. That
pairing is what [presets](/guide/chat-ui#presets) are for: a named bundle of
provider, model, tool set, and notation, with one designated as what subagents
run as. This is experimental and off by default.

[Set up subagents →](/guide/chat-ui#subagents)

## Skills {#skills}

The [Connect tool](/features/tools#ppal-connect) returns a skill set that
teaches the AI how to use Producer Pal's [notation](/features/midi-notation),
[transforms](/features/midi-notation#transforms), device paths, and other
conventions. It's sent to external MCP clients in the `ppal-connect` result and
used by the built-in [Chat UI](/guide/chat-ui) on every conversation.

The exact text depends on the active [notation](/features/midi-notation), on
[small model mode](#small-model-mode), on which [tools](#toolset) are on, and on
whether the [remote script](/guide/remote-script) is running and
[sample audio](/features/tools#sample-audio) is turned on, so rather than
reproduce it here:

- **Read them** in the Chat UI's [Skills tab](/guide/context#skills) →
  **Preview**, which assembles the whole document for any notation and model
  size, with your own overrides applied. A ★ marks the combination your current
  settings use, and a size readout shows what it costs you per conversation.
- **Change them**: every fragment can be overridden or dropped. See
  [Customizing Skills](/guide/customizing-skills).
- **Browse the source** in
  [`src/skills/`](https://github.com/adamjmurray/producer-pal/tree/main/src/skills)
  on GitHub.

### Agent Skill (for coding agents) {#agent-skill}

Not to be confused with the skills above: an **[Agent Skill](/guide/skills)** is
the portable `SKILL.md` convention that Claude Code, Codex CLI, and Antigravity
CLI share. Producer Pal ships one: a drop-in folder that drives the
[REST API](/guide/rest-api), so a coding agent can control Ableton Live with no
MCP client at all.

It stays a thin bootstrap rather than a copy of the guidance: it tells the agent
to call [`ppal-connect`](/features/tools#ppal-connect) first, which returns the
same skill set described above. New tools and skill updates land in that
response automatically, so the `SKILL.md` never needs to change.

[Set up the Agent Skill →](/guide/skills)
