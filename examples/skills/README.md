# Producer Pal example skills

Agent skills that pair with [Producer Pal](https://producer-pal.org) to compose
music in Ableton Live. Each is a self-contained folder with a `SKILL.md` and,
where relevant, zero-dependency Node.js scripts.

## Install

Download a zip and unzip it into your agent's skills directory —
[`producer-pal-skill.zip`](https://producer-pal.org/downloads/producer-pal-skill.zip)
for just the main skill,
[`producer-pal-all-skills.zip`](https://producer-pal.org/downloads/producer-pal-all-skills.zip)
for all of them:

```bash
curl -L https://producer-pal.org/downloads/producer-pal-all-skills.zip -o /tmp/ppal-skills.zip
unzip -o /tmp/ppal-skills.zip -d ~/.claude/skills/
# or ~/.codex/skills/, or ~/.gemini/skills/
```

The zips are built from `main`. From a checkout, copy the folders you want into
that same directory instead.

## Connect first

- **[`producer-pal`](producer-pal/)** — the foundation. Connects to Ableton Live
  over Producer Pal's local REST API and bundles a dependency-free CLI
  (`ppal.mjs`) plus the bootstrap steps (notation, tool discovery,
  `ppal-connect`). **Use this first.**

The skills below are focused follow-ups that assume the connection is already
made (via `producer-pal`'s `ppal.mjs` or any connected MCP client).

## Audio generation

- **[`ableton-audio-generator`](ableton-audio-generator/)** — synthesize audio
  from scratch with plain Node.js DSP and place it in Live. The AI writes the
  algorithm for what was actually asked for; a shared `lib/` handles WAV
  encoding, normalization, and declicking, so custom DSP costs nothing extra.

The audio generator's `cookbook.md` translates the words people actually use —
"gritty", "boomy", "808", "dusty", "sounds cheap" — into concrete parameters
with starting numbers, so a described sound doesn't become a guessed one.

One skill covers five targets, each documented in its own `targets/*.md` that
the agent loads on demand:

| Target         | Makes                                       | How it lands                                  |
| -------------- | ------------------------------------------- | --------------------------------------------- |
| Audio clip     | Drones, textures, risers, beds — open-ended | **Automated** — `ppal-create-clip`            |
| Simpler sample | One sound, played chromatically             | **Automated** — `replace_sample`              |
| Drum kit       | One-shots across Drum Rack pads             | **Automated** — one `ppal-create-device` call |
| Wavetable      | Multi-frame tables for the Wavetable device | **Generate-and-drag** — you drop it on an osc |
| Reverb IR      | Stereo impulse responses for Hybrid Reverb  | **Generate-and-drag** — you drop it on the IR |

### Why the two tiers?

Ableton's Simpler exposes a native `replace_sample` API, so anything landing in
a Simpler — a lone sample, a whole Drum Rack — is automated end to end.
Wavetable and Hybrid Reverb have **no file-load API**, only integer selectors
for content that's already associated, so those two need a manual drag. The
skill still does the hard part (generate a correct file, optionally stage it as
a draggable Session clip); only the final drop is manual.

## Export and analyze

- **[`ableton-export-audio`](ableton-export-audio/)** — get audio _out_ of Live:
  the Main mix, a single track, or one Session clip to an MP3 (a render always
  spans the whole arrangement). **macOS and Windows** — Ableton exposes no Live
  API for rendering, so this drives the Export dialog (AppleScript on macOS, UI
  Automation on Windows) and polls for the file. No API key needed.
- **[`ableton-record-audio`](ableton-record-audio/)** — record a bar range of
  one track, or the Main mix, to an audio file (WAV by default) in real time
  through Producer Pal, and print the path. Taps the track after its devices by
  default, so mute and solo don't matter. Any platform. Better than a bounce for
  a short passage or one sound; a bounce suits a full mix.
- **[`ableton-analyze-audio`](ableton-analyze-audio/)** — listen to any audio
  file with Google's Gemini API for feedback on timbre, mix, and arrangement.
  Needs `GEMINI_KEY` (or `GEMINI_API_KEY`); works on files from anywhere, no
  Ableton involved. Uses `ableton-export-audio` or `ableton-record-audio` to get
  the file out of Live first.

## Save and restore a section

- **[`ableton-section-snapshot`](ableton-section-snapshot/)**: save a bar range
  of the arrangement, see what changed since, and put it back. For "it was
  better before". Saves clips and the mixer, not devices or automation. Any
  platform.

## Read Sets without opening Live

- **[`ableton-read-als`](ableton-read-als/)** — read `.als` files straight from
  disk: tracks, device chains (racks, drum pads, macros, parameters, presets),
  clips, mixer, routing, scenes, locators. Point it at one Set or a whole
  projects folder. The one skill here that needs neither Live nor the device, so
  it's the way to compare many projects at once ("what master chain do I usually
  use?"). Live 11 and 12 files, any platform, read-only.

## Open Sets

- **[`ableton-open-live-set`](ableton-open-live-set/)** — open a `.als` file in
  Live, or create a new Set, and wait until it has loaded, answering the dialogs
  in the way. It never throws away unsaved changes or crash-recovered work
  unless the user agrees. Can also add Producer Pal to that Set, or to the one
  open now, through the Producer Pal remote script. **macOS and Windows**;
  opening doesn't need the device.

## Shared conventions

- **Plain-Node DSP** — oscillators, envelopes, filters, and WAV headers written
  by hand. Libraries (`fft.js`, `fili`, `wavefile`) are optional sound-design
  upgrades, never required to produce valid files.
- **Stable file paths** — Live references the audio file and writes an `.asd`
  analysis sidecar next to it. Generate into a kept folder (e.g. under
  `~/Music/…` or the current Live project's `Samples/Imported/`), not a temp
  dir.

## Prerequisites

- Ableton Live running with the **Producer Pal** Max for Live device loaded
  (shows "Producer Pal Running"). Default endpoint `http://localhost:3350`. The
  exceptions: `ableton-read-als` only reads files, `ableton-analyze-audio` only
  sends them to Gemini, and `ableton-open-live-set` opens Sets through Live's
  own UI.
- Node.js 18+.
