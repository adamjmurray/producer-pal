---
title: Ableton Live Agent Skills
description:
  A portable Agent Skill for Ableton Live. Use it as a Claude Skill, Codex
  Skill, or Gemini Skill in any coding agent that supports SKILL.md. No MCP
  needed.
head:
  - - meta
    - name: keywords
      content:
        Agent Skills, Coding Agent Skills, Claude Skills, Claude Code Skills,
        Codex Skills, Codex CLI Skills, Gemini Skills, Antigravity CLI Skills,
        SKILL.md, Ableton Live Agent Skill, Ableton Skill, Ableton Live skill,
        Ableton AI agent, AI music production skill, Producer Pal skill
  - - meta
    - property: og:title
      content: "Ableton Live Agent Skills: Producer Pal"
  - - meta
    - property: og:description
      content:
        Drop-in Agent Skill for Ableton Live. Works with Claude Code, Codex CLI,
        Antigravity CLI, and any coding agent that supports the SKILL.md
        convention. No MCP client required.
---

# Ableton Live Agent Skills

Producer Pal ships a portable Agent Skill that lets coding agents control
Ableton Live through Producer Pal's [REST API](/guide/rest-api), with no MCP
client required.

::: warning Not the same as Producer Pal Skills

Two different things are called "skills" around here. An **Agent Skill**, the
subject of this page, is an integration package that teaches a coding agent how
to connect to Producer Pal. The
[**Producer Pal Skills**](/guide/customizing-skills) are instructions the model
receives after connecting, whichever route it took.

:::

Agent Skills are a small, open convention shared across the major coding-agent
CLIs: a folder containing a `SKILL.md` (with frontmatter describing when to use
it) plus optional scripts and resources. The folder is loaded lazily when the
agent decides the skill is relevant. The same folder works across all three:

| Tool                                                              | Global skills location             |
| ----------------------------------------------------------------- | ---------------------------------- |
| [Claude Code](https://docs.claude.com/en/docs/claude-code/skills) | `~/.claude/skills/<name>/SKILL.md` |
| [Codex CLI](https://developers.openai.com/codex/skills/)          | `~/.codex/skills/<name>/SKILL.md`  |
| [Antigravity CLI](https://antigravity.google/docs/skills)         | `~/.gemini/skills/<name>/SKILL.md` |

::: info When to use this vs MCP or REST

Both agent paths give the AI the same thing. The skill's bootstrap discovers the
tools and their schemas (`--list-tools`) and calls `ppal-connect`, which returns
the same Producer Pal Skills and [context](/guide/context) an MCP client gets
from its own `ppal-connect` call, so neither route is "more automatic" than the
other.

Use **MCP** when your client speaks it and isn't a coding agent: chat apps like
[Claude Desktop](/installation/claude-desktop), the [Chat UI](/guide/chat-ui),
and web clients. Tools appear natively in the client and nothing has to shell
out.

Use the **skill** with coding agents that can run commands. Because it drives
the [REST API](/guide/rest-api) directly, it can pick its own
[notation](/features/midi-notation), toolset, and small-model mode per request
and re-read the schemas mid-session, without moving your Chat UI or any other
client off theirs. MCP clients bake the tool descriptions at the start of a
conversation, so the same switch means starting a new one.

For scripts and pipelines with no agent involved, skip both and use the
[REST API](/guide/rest-api) directly.

:::

## Install

Download
<a href="/downloads/producer-pal-skill.zip" download>producer-pal-skill.zip</a>
and unzip it into your agent's skills directory:

```bash
curl -L https://producer-pal.org/downloads/producer-pal-skill.zip -o /tmp/ppal-skill.zip
unzip -o /tmp/ppal-skill.zip -d ~/.claude/skills/
# or ~/.codex/skills/, or ~/.gemini/skills/
```

The zip holds one folder, `producer-pal/`, so it lands in the right place with
no reshuffling. It tracks the repo's `main` branch, same as this site.

Those paths install it **globally**, for every project. Most agents also read a
skills folder inside a project (for Claude Code that's `.claude/skills/` in the
project root), which keeps the skill to that one project. Consult your coding
agent's docs for its exact project-local path.

To take it from a git checkout instead:

```bash
git clone --depth 1 https://github.com/adamjmurray/producer-pal.git
cp -r producer-pal/examples/skills/producer-pal ~/.claude/skills/
```

The skill folder contains a `SKILL.md` (frontmatter + instructions for the
agent) and a `ppal.mjs` (the Node CLI it shells out to).

## How it works

When the user asks the agent something Producer-Pal-shaped ("set tempo to 120",
"what's in track 2", "make a 4-bar drum loop"), the agent loads `SKILL.md` and
follows its bootstrap:

1. **List tools.** `node ppal.mjs --list-tools --notation midi-json` returns the
   full tool catalog with input schemas, so the agent knows what's available
   without baking it into the skill. The notation is baked into every tool and
   argument description, so it rides on this first call already. Coding agents
   get `midi-json` (MIDI notes as a JSON array) because they can generate and
   parse it programmatically.
2. **Call `ppal-connect`.** Its response includes the up-to-date Producer Pal
   Skills (the note syntax for the notation it asked for,
   [transforms](/features/midi-notation#transforms), conventions), the same
   instructions an MCP client gets from its own `ppal-connect` call. The skill
   stays small; the heavy guidance comes from Producer Pal itself.
3. **Use the other tools** per those instructions, via
   `node ppal.mjs <tool> [json-args] --notation midi-json`.

`--notation` applies to the one request that carries it, so the skill passes it
every time.

Because the skill is just a thin pointer + bootstrap, it stays correct as
Producer Pal evolves: new tools, schema changes, and skill updates land in
`ppal-connect`'s response automatically.

### Adding Producer Pal to a Live Set

If the open Live Set has no Producer Pal device, the agent can add it, on macOS
or Windows:

```bash
node ppal.mjs --add-to-live-set
```

It adds a MIDI track with the device, and does nothing if Producer Pal is
already running. The agent asks first unless you asked for Producer Pal. This
needs the [remote script](/guide/remote-script) installed and selected in Live,
and the device installed in your User Library's Max MIDI Effect folder (see
[installing](/installation#install-the-device)). The skill can't install the
remote script itself: add the device to a MIDI track by hand once, click
**Finish installation…** on it, then click **Install** next to the remote
script.

### Notation and small-model mode

Producer Pal encodes MIDI notes in one of three
[notations](/features/midi-notation):
[`bar|beat`](/features/midi-notation#bar-beat) (the default, compact
human-readable text), [`midi-json`](/features/midi-notation#midi-json) (notes as
a JSON array), and [`stark`](/features/midi-notation#stark) (a literal
`type: content` format with event-based drum hits). The choice changes the note
syntax in every tool/argument description and in the `ppal-connect` Skills.

The skill asks for `midi-json` **per request**, with `--notation`, rather than
writing the device setting, so your Chat UI and any connected MCP clients keep
whatever notation they were using while the agent works in its own.

The skill also assumes **small-model mode is off**. Coding agents generally run
capable models that handle the full tool descriptions, so it's left at the
default. If you drive Producer Pal from a _local_ coding agent on a smaller
model, edit `SKILL.md` to pass small-model mode (which trims the tool
descriptions) and consider `stark` instead of `midi-json`:

```bash
node ppal.mjs --list-tools --notation stark --small-model-mode
```

### Narrowing the toolset

`--disable-tools <names>` withholds tools from a request. They vanish from
`--list-tools`, and `ppal-connect` comes back without the parts of the Skills
that teach them, so the agent stops paying for guidance it will never use. See
[Choosing a Toolset](/features#toolset).

```bash
node ppal.mjs ppal-connect --disable-tools ppal-library,ppal-create-device
```

`SKILL.md` tells the agent to decide once and pass the same list on every call,
since the header applies per request, same as `--notation`, and equally
invisible to the Chat UI and your MCP clients. [Optimizing](/guide/optimizing)
has the numbers.

### Direct Live API (advanced)

The `ppal-live-api` tool gives direct, low-level access to the
[Live Object Model](https://docs.cycling74.com/apiref/lom/) for reads and writes
the higher-level tools don't cover. It's off by default (absent from
`--list-tools`). An agent can turn it on itself, though the setting is global to
the device:

```bash
node ppal.mjs --set-config '{"liveApiEnabled":true}'
```

It's not the default for a reason: the specialized tools are tuned for reliable
results, while the raw Live API is easy to misuse. Reach for it for custom
integrations, scripting, or debugging directly against the Live API when the
standard tools aren't enough.

::: tip Saving tokens: compact responses

The REST API returns JSON by default (a parsed `result` plus a separate
`warnings` list), which is what you want when the agent generates or parses MIDI
data in scripts. If you're mostly reading state or having a conversational
back-and-forth (not processing the data programmatically), you can save tokens
by requesting the compact format instead: pass `?format=compact` on tool calls
(a one-line change in `ppal.mjs`'s `callTool`:
`params.set("format", "compact")`). The trade-off is that `result` then comes
back as a raw string rather than parsed JSON, and warnings fold into it.

:::

## The bundled script

`ppal.mjs` is a zero-dependency Node 18+ script that wraps Producer Pal's REST
API. It's both the CLI the skill shells out to and a small library you can
`import` in your own code:

<<< ../../examples/skills/producer-pal/ppal.mjs{js}

::: tip Prefer Python?

The skill ships with the Node script because nearly every agent runtime has Node
available, but a zero-dependency Python equivalent is also maintained; see the
[Python sample script](/guide/rest-api#python). To use it, swap the
`node ppal.mjs` commands in `SKILL.md` for `python ppal.py` and drop `ppal.py`
into the skill folder. Leave the `--add-to-live-set` and `--set-config` commands
on `ppal.mjs`: the Python script doesn't have them.

:::

## Companion skills

The `producer-pal` skill is the connection. Seven more skills come with it:

- **`ableton-audio-generator`**: synthesize audio from scratch with plain
  Node.js DSP and place it in Live: drum kits and Drum Racks, samples for
  Simpler, wavetables, reverb impulse responses, and open-ended clips like
  drones and textures. The agent writes the DSP for what you asked for; a shared
  library handles WAV encoding so custom algorithms are cheap to try.
- **`ableton-export-audio`**: get audio back out of Live. Bounce the mix, a
  single track, or one Session clip to a file. macOS and Windows, no API key
  needed.
- **`ableton-record-audio`**: record a bar range of one track, or the whole mix,
  to an audio file (WAV by default) in real time, and get its path. Better than
  a bounce for a short passage or one sound at any point in its chain; a bounce
  suits a full mix. Any platform.
- **`ableton-analyze-audio`**: listen to any audio file with Google's Gemini API
  for feedback on timbre, mix, and arrangement: any platform, no Ableton
  involved, needs a `GEMINI_API_KEY`. It uses the export or record skill to get
  the file out of Live first. The analysis is one short script against one HTTP
  endpoint, so swapping in a different audio-capable model or service is a small
  edit.
- **`ableton-section-snapshot`**: save a bar range of the arrangement, see what
  changed since, and put it back, for when a section was better before. Saves
  clips and the mixer, not devices or automation. Any platform.
- **`ableton-read-als`**: read Live Set files straight from disk, without
  opening Live or needing the device in the Set. Tracks, device chains with
  racks and macros, parameters, clips, mixer, routing, scenes. Point it at a
  whole projects folder to compare many Sets at once, like "what master chain do
  I usually use?". Live 11 and 12 files, any platform, read-only.
- **`ableton-open-live-set`**: open a Live Set by path, or create a new one, and
  wait until it has loaded, answering the dialogs in the way. It never throws
  away unsaved changes or crash-recovered work unless you agree. It can also add
  Producer Pal to that Set, or to the one open now, through the Producer Pal
  [remote script](/guide/remote-script). macOS and Windows; opening needs no
  device.

<a href="/downloads/producer-pal-all-skills.zip" download>producer-pal-all-skills.zip</a>
has all eight. Unzip it the same way:

```bash
curl -L https://producer-pal.org/downloads/producer-pal-all-skills.zip -o /tmp/ppal-skills.zip
unzip -o /tmp/ppal-skills.zip -d ~/.claude/skills/
```

Same global-vs-project choice as above: unzip into a project's own skills folder
(`.claude/skills/`) to scope them all to that project.

::: tip Platforms

`ableton-export-audio` and `ableton-open-live-set` drive Live's own UI, because
Live has no API for rendering or opening Sets. They run on macOS and Windows.
Everything else in the bundle (audio generation, recording, Gemini analysis,
reading `.als` files) runs anywhere Node does.

:::

See the
[skills README](https://github.com/adamjmurray/producer-pal/tree/main/examples/skills)
for the full list.

## Source

- Skill folder:
  [`examples/skills/producer-pal/`](https://github.com/adamjmurray/producer-pal/tree/main/examples/skills/producer-pal)
- REST API reference: [REST API guide](/guide/rest-api)
