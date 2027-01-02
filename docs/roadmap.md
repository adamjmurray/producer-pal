---
description:
  What's next for Producer Pal, the AI assistant for Ableton Live. Upcoming
  features, ideas under consideration, and a changelog of past releases.
---

# Roadmap

## Upcoming

Planned for 2.8:

- **Hearing Live's output:** models that accept audio, such as GPT-6.3 Astra,
  can listen to the processed sound of one or more tracks directly, and compare
  it before and after a change
- **Plug-in presets:** search and load presets for select plug-ins such as Serum
  2, Omnisphere, Diva, Nexus, Vital, DUNE 3, EZkeys 2 and EZdrummer 3
- **Skills loaded on demand,** for far lower token use when first connected
- **Follow actions and launch settings** for Session clips, and capturing a
  Session performance of them in the Arrangement
- **More generative automation:** waveforms, value cycles and copying bars

## Under consideration

- **Your idea here:** say it on [Discord](https://discord.gg/rmU3DSzgwH), open a
  [GitHub Discussion](https://github.com/adamjmurray/producer-pal/discussions),
  or send the [feedback form](https://forms.gle/YTrnUJQTBrrdwNiu5)
- **Knowing what you changed in Live:** if you ask for an EQ adjustment and then
  tweak it by hand, the AI should know what you did
- **Generative UI:** describe an idea in chat and the AI builds a custom
  interface for Live, such as a step sequencer, that you keep changing by
  talking. Being explored
- Generated per-plug-in devices: a Max for Live device built for one plug-in,
  with a real Live parameter for each of the plug-in's parameters
- Max for Live instruments and effects generated on demand
- Reading arrangement automation
- Moving tracks, scenes and rack chains
- Full localization into German, French, Spanish, Italian and Japanese
- Built-in genre references for mix analysis

## Changelog

See [the list of releases](https://github.com/adamjmurray/producer-pal/releases)
for more detailed information.

### 2.7 - Mix Analysis, Recording, MPE, Simpler Slicing (December 2026) {#_2-7-mix-listening-recording-mpe-simpler-slicing-december-2026}

- **Mix analysis:** a companion Max for Live device that measures a track's
  levels, stereo image and spectrum to help with mixing decisions, or to compare
  your mix with a reference song. It works in real time, so the song or section
  has to play through
- **Recording:** record armed tracks into the Arrangement or into empty Session
  slots, and stop playback after a set time
- **Per-note (MPE) expression:** bend, press or slide single notes, for MPE
  instruments
- **Simpler slicing:** slice a sample and turn the slices into a Drum Rack. Move
  a track's devices onto a Drum Rack pad, or give a drum pad its own track
- **Better automation:** the AI can name parameters and use the units Live shows
  (dB, Hz), so it gets things right on the first try more often. Repeated and
  random points too. This also works on plug-ins

Also in this release:

- New Session clips start in time with what's already playing, and nothing is
  restarted to sync them
- Copy device settings from one device to others of the same type
- Unsloth joins Ollama and LM Studio in the built-in chat. Their models are
  listed for you (Ollama and LM Studio also get a context size setting), and
  they work from a phone or another computer
- Pick any thinking level a model offers in the built-in chat
- Link an automation slot to a plug-in control by hand, by moving the control in
  the plug-in's window
- Models that accept audio can listen to an audio clip's source file (off by
  default)
- Install Producer Pal in the ChatGPT desktop app by uploading a plugin. See
  [ChatGPT App](/installation/chatgpt-app)
- One undo step per write call, and a clear answer when a call times out or Live
  quits partway through

### 2.6.1 - Plug-in fixes (December 2026)

More plug-ins load, and their settings are saved and restored reliably.

### 2.6 - Plug-in Control, Live 13, Safer by Default (November 2026)

- **Full plug-in control:** add a VST3, AU or VST2 plug-in inside a Producer Pal
  wrapper and the AI can read and set every parameter in the plug-in's own
  units, and automate them in clips. Needs the remote script and Live 12.4+. See
  [Full Plug-in Control](/guide/plugins)
- **Live 13 support:** envelope clips on return tracks, 32 macros, and Mid-Side
  and Multiband racks. Step sequencer clips are recognized, but Live doesn't let
  Producer Pal read or edit their steps yet
- **Safer by default:** only Live's own computer can connect unless you turn on
  [Remote Control](/installation/remote-access), and web pages can no longer
  reach Producer Pal through your browser

Also in this release:

- Changing an arrangement clip's length resizes the clip in place. Before,
  lengthening a looped clip left a row of copies
- Clips have their own MIDI scale (Live 12.4.15+)
- Read, set and automate CC Control, so mod wheel and other MIDI CCs can get
  clip envelopes
- Folders in Live's Places replace the custom sample folder setting
- `ppal-library` pages long search results, and the plug-in list is current with
  the remote script
- `ppal-context` reads or deletes several memories in one call
- `ppal-connect` can re-check versions after an install or update without
  re-sending the Skills and context

### 2.5 - Automation (October 2026)

- Session clip automation and, to a limited degree, arrangement automation
- With the remote script, one Cmd+Z undoes one Producer Pal request. Before,
  everything it did since you last clicked in Live was a single undo step. The
  AI can also undo and redo for you
- Performance improvements: big arrangement edits are much faster (10-30 s down
  to under 2 s), and calls through the remote script answer faster
- Turn an audio clip's drums, melody or harmony into a new MIDI track, using
  Live's own audio-to-MIDI conversion
- Load any preset by name, anywhere in your library (packs, your own folders)
- Set up and update Producer Pal by asking the AI (coding agents / npx and
  Claude Desktop): it installs the remote script, adds the device to your Set,
  and swaps in a newer version. Producer Pal says when the portal, device or
  remote script needs updating
- Built-in chat: Support for Vercel AI Gateway

Producer Pal is now MIT licensed.

### 2.4 - Fewer dead ends (September 2026)

When something can't be done, the AI now finds out what and why for each target,
and keeps going with the rest.

- One consistent way for every tool to report a target it couldn't do, and why
- Read tools take a list, so several clips, tracks, scenes or devices can be
  read in one call
- Address a device by what it is instead of where it sits: `t0/inst` for a
  track's instrument, `t0/afx1` for its second audio effect
- `t0[5|1]` finds the clip playing at bar 5, even if it started earlier
- Attach images in the built-in chat, so a sketch of a song can become MIDI
  clips
- Library searches, including similar samples, show what Live's browser shows

The new Producer Pal remote script does what the Live API alone can't:

- Put Producer Pal into a freshly opened Live Set
- Add plug-ins and Max for Live devices
- Add a device from a preset, including racks
- Swap a preset onto a device already in the Set

### 2.3 - Consistency (September 2026)

The tools were built one at a time, each with its own idea of how to name a
thing, what to return, and what to refuse, so Producer Pal would sometimes
refuse something reasonable or say it had done something it hadn't. This release
set down ten principles for how a tool should behave and brought every tool to
them.

- Writes report what actually landed, read back off the object. A value Live
  ignored or snapped no longer comes back as a complete success
- Device parameters read and write in the units Live shows: `12 ms`, `0.4 s`,
  `1/16`, `-1.68 st`. A value in the wrong unit or out of range is refused
  instead of quietly written wrong. Dozens of parameters across Live's devices
  were being read in the wrong units, or not at all
- An arrangement clip is named by a position it covers: `t0[5|1]`, or
  `t0[loc:Chorus]`. A locator name works anywhere a bar|beat position does
- Arrangement clips move and copy across tracks and onto take lanes, audio
  included, even where Live's API has no way to do it directly
- Drum pads and rack chains go deeper: a pad stacking several chains reads,
  writes, splits and copies one layer at a time, pads are spelled by pitch
  everywhere, and any rack chain can be copied with its devices and mixer
- A track's or a rack chain's sends can be set together in one call, and report
  the level each one landed on
- Every result says where its object is, and every warning names its object by
  both path and id, in the spelling you used
- Batch operations do the shared work once instead of once per item. Splitting
  40 arrangement clips at 32 points went from 13.4s to 4.6s
- Built-in chat: leaving a conversation mid-response asks first, deleting a
  voice conversation is undoable, and several other ways a conversation could be
  lost are fixed
- Command-line flags and the Claude Desktop extension's settings apply to that
  client alone instead of changing what everyone connected sees

### 2.2 - Performance and paths (August 2026)

- Producer Pal no longer leaks Live API objects, so Ableton stays fast over a
  long session instead of slowing down and filling its log file
- Drum kit, Live Set, and arrangement operations do a fraction of the work they
  did; heavy arrangement edits could freeze Live
- One shorthand syntax locates anything in a Live Set: `t2/s3` is a clip slot,
  `t2/l0` a take lane, `t1/d0/pC1` a drum pad. `path` replaces `slot`, and clip
  results report it. **Breaking** for anything reading `slot` or `trackIndex`
- Every id param is just `id`, and a param sent as `null` reads as unset
- Drum Racks: copy a pad, delete a single chain, read and write chain mixers,
  and nested racks work
- Copy or move a clip to another track in the arrangement, and split arrangement
  clips at song positions
- Calls that run long report what landed instead of failing outright
- Built-in chat: the input is a markdown editor, and the per-turn tool-step
  budget is 25 and configurable

### 2.1 - Delegation (August 2026)

- Subagents: the built-in chat can delegate self-contained tasks to nested
  assistants that run in parallel, and be resumed for follow-up work
- Presets: named bundles of provider, model, tool set, and notation, including
  what subagents run as
- Skills fragments can be switched off individually, and are dropped
  automatically for tools you've turned off
- Notation and the tool set are pinned to each conversation
- Project context is backed up next to your Live Set, so it survives a device
  upgrade
- Audio clips: control warping when creating a clip, and correct timing for
  unwarped clips
- Voice mode on GPT Realtime 2.1, with cheaper transcription

### 2.0 - Personalization (July 2026)

- Global context: add your own reference material and custom instructions across
  all Live projects
- Global memory: Producer Pal can adapt over time to your needs and interaction
  style
- Customize the built-in skills and the built-in chat's system instructions
- Alternative MIDI syntaxes
- Context manager in the built-in chat UI for working with all the above

### 1.4 - MIDI Transforms, REST API, and Live API Access (February 2026)

MIDI transforms: math expressions for transforming note properties

- Ramps, curves, and LFO shapes (arrangement-relative or clip-relative)
- Randomization with arbitrary ranges, or choose from a set of values
- Helpers: `swing()`, `quant()`, `legato()`, `seq()`, `clipseq()`, `step()`,
  `wrap()`, `reflect()`
- Context variables like note index and clip position in the arrangement

REST API and agent skills:

- HTTP-based tool calls without MCP setup
- Drop-in agent skill for Claude Code, Codex CLI, Gemini CLI, and other
  SKILL.md-compatible runtimes

New tools and broader Live API coverage:

- `ppal-library` for searching the Live Library: samples, MIDI clips, and
  installed plugins (filterable by category, type, and folder)
- `ppal-live-api` for direct Live API access to cover gaps in specialized tools
- Simpler sample loading via `ppal-update-device` (requires Live 12.4+)
- Device-specific parameter control for 9 native devices (Drift, Wavetable,
  Simpler, Meld, Compressor, EQ Eight, Hybrid Reverb, Roar, Spectral Resonator),
  with auto-discovered device-specific actions and degree (°) unit display
- Take lane support

Other improvements:

- Split arrangement clips at specified positions
- Multi-object create / update / duplicate operations. `transforms` on
  update-clip and duplicate is a single string broadcast across every clip/copy.
  Use `clip.index` arithmetic or `clipseq()` inside the string for per-clip
  variation, or make separate calls for structurally-distinct edits.
- Per-project notes: improved UI, now always enabled by default (disable the
  `ppal-context` tool to prevent AI edits)
- Configurable Ollama and LM Studio URLs for remote hosting
- Experimental voice control in the chat UI (OpenAI realtime and Google Gemini
  Live), with adjustable voice volume up to 125%
- Many built-in chat UI improvements: conversation history, token usage
  reporting, grouped tool calls, message editing, encrypted API keys, a
  "Continue" button to resume long tasks, and more

### 1.3 - Device Control (January 2026)

- Full device control: add/delete/move native devices on any track, read/write
  parameters, insert into rack chains
- Rack macro and variation management
- A/B comparison for device parameters

Also added support for:

- Arrangement locators
- MIDI clip quantization

### 1.2 - Audio clip, mixer, and improved Arrangement support (November 2025)

- Audio clip support with a `read-samples` tool to scan folders for samples
  (since absorbed into `ppal-library`)
- Track mixer control: gain, panning, and sends
- Arrangement clip positioning and length control

### 1.1 - Built-in chat UI (November 2025)

A chat window built into the Producer Pal device, so no separate AI app is
needed. It started with Google Gemini, then added OpenAI, Mistral, OpenRouter,
Ollama, LM Studio and any OpenAI-compatible provider.

### 1.0 - First stable release (October 2025)

The end of the beta:

- The installation guide
- Better recovery when the AI makes a mistake
- Note repeats, triplets and other fractional timing in MIDI clips

### 0.9 - Public beta (July - October 2025)

The first open source release. It started with Claude Desktop only, creating and
editing MIDI clips and managing tracks and scenes. During the beta:

- Reading devices, racks and drum racks
- Track routing, return tracks and the master track
- Per-project notes saved with the Live Set
- Controlling Live on another computer
- More AI apps: Claude Code, claude.ai, Gemini, ChatGPT, Codex CLI, and locally
  running models, with a small model mode for them
- Large Live Sets work, and tools use far less of the AI's context window
