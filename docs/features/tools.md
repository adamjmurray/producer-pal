---
outline: [2, 3]
title: Ableton MCP Tool Reference
description:
  Every Producer Pal tool with its full parameter schema. Tracks, scenes, MIDI
  and audio clips, devices, arrangement, library, and playback.
head:
  - - meta
    - property: og:title
      content: "Ableton MCP Tool Reference: Producer Pal"
  - - meta
    - property: og:description
      content:
        Full parameter schemas for all of Producer Pal's Ableton Live tools.
        Clips, tracks, scenes, devices, arrangement, library, and playback.
---

# Tool Reference

Every Producer Pal tool and its parameters. For what Producer Pal can do in
plain terms, start with [Features](/features).

The AI picks these tools and fills in the parameters itself; you don't call them
by hand. Read this when you want to know exactly what a tool accepts, or when
you're driving Producer Pal from the [REST API](/guide/rest-api) or the
[Agent Skill](/guide/skills).

::: info About the example output

Every tool shows one example call and what it returns. They all run against the
same made-up Live Set (three tracks: Drums, Bass, Vocals, plus one return and
two scenes), so the names, IDs, colors, and file paths are invented. IDs are
opaque in real Live Sets too: read one from a tool result, don't guess it.

The examples are pretty-printed here. Producer Pal sends a more compact form
over the wire by default; `?format=json` on the [REST API](/guide/rest-api)
gives you this shape.

:::

## Core Tools

### Connect (`ppal-connect`) {#ppal-connect}

- Summarizes the state of the current Live Set
- Returns a [skill set](/features#skills) and [context](/guide/context) that
  teach the AI how to use Producer Pal effectively. Standard skills cover the
  full feature set. [Small model mode](/features#small-model-mode) provides
  simplified skills and schemas for less capable models.
- Call it first when a model is driving Producer Pal. That's how the AI learns
  the notation and conventions. A plain REST script can skip it.
- Re-check versions after an install or update with `versionCheck`, without
  re-sending the Skills and context (not in
  [small model mode](/features#small-model-mode))

<!--@include: ../_generated/ppal-connect-schema.md-->

<!--@include: ../_generated/ppal-connect-output.md-->

### Context (`ppal-context`) {#ppal-context}

- Read and write the three [context layers](/guide/context): project context
  (notes about this Live Set), global context (preferences that apply to every
  project), and memory (facts AI records about you as you work)
- Read or delete several memory entries in one call

<!--@include: ../_generated/ppal-context-schema.md-->

<!--@include: ../_generated/ppal-context-output.md-->

### Manage (`ppal-manage`) {#ppal-manage}

- Install the [Producer Pal remote script](/guide/remote-script) and the
  Producer Pal device into your User Library, without opening the Chat UI.
  Restart Live afterwards.
- Add the Producer Pal device to the open Live Set, on a new MIDI track, and
  install it in your User Library first if needed. Works while Producer Pal
  isn't running yet, through `npx producer-pal` or the Claude Desktop extension.
  Needs the remote script.
- Update the Producer Pal device in the open Live Set to the version your
  `npx producer-pal` or Claude Desktop extension ships. It replaces the device
  in place and keeps your project context. Your AI offers this when the device
  is older. Needs the remote script.
- Undo and redo in Live's own history, one step or several at a time. One
  Producer Pal tool call that changed the Live Set is one step.
  [A few are two](/support/known-issues#undo-redo-behavior): converting devices
  and changing something else as well is two for each thing converted, and
  changing a [full-control plug-in](/guide/plugins) parameter that has an
  automation slot is two. It never removes Producer Pal itself. The history also
  holds your own edits in Live, so an undo can revert something you did. Needs
  the remote script.
- Not available in [small model mode](/features#small-model-mode).

<!--@include: ../_generated/ppal-manage-schema.md-->

<!--@include: ../_generated/ppal-manage-output.md-->

## Session Tools

### Playback (`ppal-playback`) {#ppal-playback}

- Start/stop playback in Session or Arrangement view
- Play specific scenes or clips
- Start clips in sync with what's already playing, at the next loop start and
  without restarting anything (`play-session-clips-synced`). It can wait a few
  seconds for that loop start
- Play one section of the arrangement and stop at its end (`endTime`), so the AI
  can play bars for itself, for example to measure them with a
  [PPal Analyzer](#ppal-read-track). A long section answers while it still
  plays; `wait-for-stop` waits for the rest
- Play the arrangement, a scene or Session clips for a set time and stop
  (`endAfter`, such as `4bar`), counting each pass of a loop
- Cut a play like that short with `stop`, from any connected client. If another
  change is already waiting for its turn, or it is a synced launch, the stop
  waits too
- Record armed tracks into the arrangement over an exact range (`record` with
  `startTime` and `endTime`), for example to bounce a track to audio. Session
  clips that are playing stop, so copy one into the arrangement first to record
  it
- Record into empty Session slots on armed tracks, each for its own length
  (`record` with `slotRecordLength`), like a looper
- Set loop points and playback position
- Jump to arrangement locators by ID or name
- Set loop start/end using locators
- Playback always follows the Arrangement (no per-track override)
- Stop all clips or specific clips

<!--@include: ../_generated/ppal-playback-schema.md-->

<!--@include: ../_generated/ppal-playback-output.md-->

### Library (`ppal-library`) {#ppal-library}

::: warning Requires Live 12.4+

The library tools require Ableton Live 12.4 or later. On older versions they
return an error explaining the requirement. Use the version of Max bundled with
Live, or make sure your standalone Max is up to date. See
[Troubleshooting](/support/troubleshooting) for details.

:::

- Search Live's browser library by name, tags, content kind, device kind, or
  source category (User Library, Pack, Built-in, Cloud, Plugin, or plug-in
  preset folders). The other files in plug-in preset folders (`Audio/Presets`),
  such as sample libraries, are hidden by Live's browser and left out unless you
  ask for them; plug-in presets there stay listed under Plugin
- Finds the files in any folder you add to Places in Live's browser, listed
  under User. A folder or file added while Live is running may not show up until
  Live restarts
- Long results come in pages: a search that hit its `limit` (200 at most)
  returns `nextOffset`, to pass back as `offset`
- Sort by `use-count` (Live's persistent usage counter, which surfaces what you
  actually use most), `mod-date`, or `name`
- Enumerate available tags with `action: "list-tags"` so the AI can discover the
  tag vocabulary on your machine, or browse Live's category taxonomy (Sounds,
  Drums, Genres, …) with `action: "list-categories"`
- Run many filtered searches in one call by passing `searches` (an array of
  query objects, each with its own filters); results grouped per query, so the
  AI can assemble a whole drum kit in one round trip
- List the VST/VST3/AU plug-ins Live knows about with `action: "list-plugins"`
  (filter by query, vendor, format, device kind, or subcategory)
- Rank samples by audio similarity to a seed sample with
  `action: "find-similar"` (Live's own similarity index, not Producer Pal
  listening), or group library samples with identical audio (re-shipped
  duplicates) with `action: "find-duplicates"`. Both can be narrowed with the
  search filters

<!--@include: ../_generated/ppal-library-schema.md-->

<!--@include: ../_generated/ppal-library-output.md-->

### Select (`ppal-select`) {#ppal-select}

- Read current selection and view state (when no arguments)
  - Returns only non-null fields: selected track, scene, clip, device
  - Rich object shapes with IDs, types, and context (path, etc.)
- Update selection and return only relevant fields
  - Select any object by ID (auto-detects track/scene/clip/device)
  - Select by path: a clip slot (e.g., `t0/s3`), a track (`t0`), a return track
    (`rt0`), the main track (`mt`), a scene (`s3`), or a device (e.g., `t0/d1`)
  - Switch between Session and Arrangement views
  - Auto-switches to session view for scene/clipSlot selection
  - Detail views auto-managed: clip detail opens on clip selection, device
    detail on device selection

<!--@include: ../_generated/ppal-select-schema.md-->

<!--@include: ../_generated/ppal-select-output.md-->

## Action Tools

### Delete (`ppal-delete`) {#ppal-delete}

- Remove tracks, return tracks, scenes, clips, devices, drum pads, or a single
  chain on a Drum Rack pad (Live can't delete other racks' chains)
- Bulk delete multiple objects

<!--@include: ../_generated/ppal-delete-schema.md-->

<!--@include: ../_generated/ppal-delete-output.md-->

### Duplicate (`ppal-duplicate`) {#ppal-duplicate}

- Copy tracks, scenes, clips, devices, or drum pads
- Create multiple copies at once
- Copy clips anywhere in the Session, Arrangement, or from Session to
  Arrangement
  - A clip slot past the last scene creates the scenes up to it, reported as
    `created`
  - Position in the Arrangement by bar|beat or locator
  - Lengthen or shorten a copy to fit an arrangement duration, as one clip
  - Copy just part of a clip to the Arrangement (say, bars 3-4 of an 8-bar
    clip). On a looping clip the part can run past the loop's end and wrap
    around
  - A session clip's automation is written onto the track's lane over the copy's
    span, replacing what that parameter's lane held there (see
    [Clip Automation](/guide/automation#arrangement-clips))
- Apply [transforms](/features#transforms) to each duplicated clip (e.g.
  transpose copies, vary velocities) without a separate update step
- Stack variations on [take lanes](#take-lanes), or copy or promote a whole lane
  (see [Take Lanes](#take-lanes) below)
- Copy devices to any track, return track, or rack chain
- Copy a drum pad or a rack chain with its settings and devices (see
  [Drum pads and rack chains](#duplicate-pads-chains) below)
- Route duplicated tracks to source instrument for MIDI layering
- With the remote script, effects and effect racks are copied in place

Note: Return tracks can't be duplicated. Devices on return and main tracks can
be copied when the Producer Pal remote script is running.

#### Drum pads and rack chains {#duplicate-pads-chains}

- Copy a whole drum pad to another pad in the same rack, bringing its chain
  trim, pan, sends, choke group, and devices. A device-only copy leaves the
  chain (and its trim) behind
- Copy a drum pad's devices to a new MIDI track with `toPath: "t+"`, to give one
  drum sound its own track. Needs the [remote script](/guide/remote-script)
- Copy a chain of any rack with `type: "chain"`, carrying its name, color,
  mute/solo, chain trim, and devices. `toPath` names the destination rack and
  may cross racks of the same kind; omit it to append to the chain's own rack.
  Sends carry when the destination rack has a return chain of the same name.
  Macro mappings can't be reproduced through the Live API, so a rack that has
  them says so

<!--@include: ../_generated/ppal-duplicate-schema.md-->

<!--@include: ../_generated/ppal-duplicate-output.md-->

## Live Set Tools

### Read Live Set (`ppal-read-live-set`) {#ppal-read-live-set}

- Get complete Live project overview
- View all tracks and scenes at once, with a clip count per track (clip contents
  come from [Read Track](#ppal-read-track), [Read Scene](#ppal-read-scene), and
  [Read Clip](#ppal-read-clip))
- See tempo, time signature, and scale settings
- View arrangement locators with times and names
- Check what's playing and track states
- See whether the tempo has arrangement automation

<!--@include: ../_generated/ppal-read-live-set-schema.md-->

<!--@include: ../_generated/ppal-read-live-set-output.md-->

### Update Live Set (`ppal-update-live-set`) {#ppal-update-live-set}

- Change tempo, time signature, scale
- Create, rename, or delete arrangement locators, several per call
- Says when a tempo write overrides arrangement automation: Live then ignores
  that lane until you press **Re-Enable Automation**

<!--@include: ../_generated/ppal-update-live-set-schema.md-->

<!--@include: ../_generated/ppal-update-live-set-output.md-->

## Track Tools

### Create Track (`ppal-create-track`) {#ppal-create-track}

- Add MIDI, audio, or return tracks
- Position tracks exactly where you want
- Set initial mute/solo/arm states

<!--@include: ../_generated/ppal-create-track-schema.md-->

<!--@include: ../_generated/ppal-create-track-output.md-->

### Read Track (`ppal-read-track`) {#ppal-read-track}

- Get detailed track information
- View all clips in Session and Arrangement
- List [take lanes](#take-lanes) and their clips (with the `arrangement-clips`
  include), or read one lane on its own from a lane path (`t2/l0`)
- See devices, routing options, and drum pad mappings
- See which instrument plays the track, including what's inside an Instrument
  Rack: `Instrument Rack (Operator, Wavetable)`
- Check track states (muted, soloed, armed)
- View mixer properties: gain, pan, panning mode, and send levels
- See which mixer fields have arrangement automation. Left out, with a reason,
  while the track plays from Session
- With a PPal Analyzer on the track, measure it while Live plays: level, stereo
  width, phase and frequency balance. On the main track or a group, also see
  left vs right per band, and which tracks make up each band after their faders
  and pans

<!--@include: ../_generated/ppal-read-track-schema.md-->

<!--@include: ../_generated/ppal-read-track-output.md-->

### Update Track (`ppal-update-track`) {#ppal-update-track}

- Change track gain (volume), panning, and send levels, several sends at once
  with `sends: [{return, gainDb}]` (each return named by id, exact name, or
  letter)
- Change mute, solo, arm, I/O routings, and monitoring state
- Change track name and color
- Add and name [take lanes](#take-lanes) from a lane path: `t2/l+` appends one,
  `t2/l2` names an existing lane (adding the lanes up to it), and `name` is the
  only param a lane takes
- Says when a write overrides arrangement automation: Live then ignores that
  lane until you press **Re-Enable Automation**
- Put a track's devices on a pad of a new Drum Rack (`convert: "drum-rack"`), on
  a new track right after it. A track with clips is kept; one with none is
  replaced by the new track, which keeps its mixer, routing and monitoring
  settings but not its automation. It may not keep the input or output channel,
  and other tracks and Compressor sidechains that were routed to it lose that
  routing; the result says what to set again. Needs the
  [remote script](/guide/remote-script)
- Update multiple tracks at once

<!--@include: ../_generated/ppal-update-track-schema.md-->

<!--@include: ../_generated/ppal-update-track-output.md-->

## Scene Tools

### Create Scene (`ppal-create-scene`) {#ppal-create-scene}

- Add new scenes at any position
- Set scene name, color, tempo, and time signature
- Scenes can follow song tempo or have their own
- Ability to capture currently playing clips into a new scene

<!--@include: ../_generated/ppal-create-scene-schema.md-->

<!--@include: ../_generated/ppal-create-scene-output.md-->

### Read Scene (`ppal-read-scene`) {#ppal-read-scene}

- View scene details and all its clips
- Check which clips are playing/triggered
- See scene tempo and time signature

<!--@include: ../_generated/ppal-read-scene-schema.md-->

<!--@include: ../_generated/ppal-read-scene-output.md-->

### Update Scene (`ppal-update-scene`) {#ppal-update-scene}

- Change scene name, color, tempo, and time signature
- Update multiple scenes at once

<!--@include: ../_generated/ppal-update-scene-schema.md-->

<!--@include: ../_generated/ppal-update-scene-output.md-->

## Clip Tools

::: info Parameters shown use the default notation

The `notes` parameter on Create Clip and Update Clip is rewritten to match the
active [notation](/features/midi-notation). The tables below show it in
`bar|beat`, the default. See [MIDI Notation](/features/midi-notation#bar-beat)
for how it reads under [MIDI JSON](/features/midi-notation#midi-json) and
[Stark](/features/midi-notation#stark).

:::

### Create Clip (`ppal-create-clip`) {#ppal-create-clip}

- Generate MIDI clips with notes, velocities, and timing using
  [custom notation](/features#custom-music-notation)
- Place clips in clip slots or the Arrangement timeline
- Place arrangement clips on [take lanes](#take-lanes) with a `t0/l1[5|1]` path
- Support for probability, velocity ranges, and complex rhythms
- Apply [transforms](/features#transforms) to shape notes with math expressions
- Create audio clips from a sample file with `sampleFile`, and choose whether
  Live warps it with `warping` (see [Audio Clips](#audio-clips))
- Create the scenes up to a clip slot past the last one, reporting them as
  `created`
- Give a MIDI clip its own scale with `scale` (Live 12.4.15 or later). A new
  clip starts with the Live Set's scale otherwise
- Play the new session clip when it's made: `auto: "play-clip"` fires it,
  `"play-scene"` launches its scene, and `"play-clip-synced"` starts it at the
  next loop start of the clips already playing, restarting nothing

<!--@include: ../_generated/ppal-create-clip-schema.md-->

<!--@include: ../_generated/ppal-create-clip-output.md-->

### Read Clip (`ppal-read-clip`) {#ppal-read-clip}

- Get detailed info about any clip in Session or Arrangement
- Read MIDI notes in [custom notation](/features#custom-music-notation) (C3,
  D#4, etc.)
- Get audio clip gain, pitch, warp settings, and sample info
- See a MIDI clip's own `scale` when it differs from the Live Set's (Live
  12.4.15 or later)
- Live 13: envelope clips on return tracks (`rt0/s0`) read as
  `type: "envelope"`. Step sequencer clips read as `type: "step-sequencer"`, but
  Live doesn't let their steps be read or edited yet
- Read a session clip's automation envelopes with `include: ["envelopes"]`
  (needs the [remote script](/guide/remote-script)). A clip read shows
  `envs: true` when it has some. An arrangement clip's automation is the track's
  lane, which can't be read
- Get an audio clip's source file with `include: ["sample-audio"]`, when
  [turned on](#sample-audio)

<!--@include: ../_generated/ppal-read-clip-schema.md-->

<!--@include: ../_generated/ppal-read-clip-output.md-->

#### Sample audio {#sample-audio}

**Off by default.** Lets the AI ask for an audio clip's source file, so a model
that accepts audio can listen to it. Your AI app has to pass MCP audio on to the
model, and many don't. Tested in December 2026 and January 2027: with GPT-6.3
Astra, Codex CLI and Codex in the ChatGPT desktop app understand it. Codex with
other models, Claude Desktop, Claude Code, and Antigravity (CLI and desktop)
don't pass audio to the model.

- The AI gets the whole file, not what the clip sounds like: no warp, pitch,
  gain, effects or cropping
- The file is sent to your AI app, which passes it to its model provider. That
  includes your own recordings and samples from factory and third-party packs,
  so only turn this on if you're happy to share them
- Up to 10 MB of files per call. Clips that share a file send it once. A clip
  that doesn't fit, is still recording, or whose file can't be read, says so in
  its result

Which files the model understands (tested with GPT-6.3 Astra in Codex, December
2026):

- **Understood:** WAV (including 24-bit and 32-bit float), uncompressed AIFF
  (sent as WAV, same samples), MP3, Ogg Vorbis, and M4A with AAC or Apple
  Lossless
- **Not understood:** compressed AIFF and raw AAC. They are sent as they are,
  and the clip's result says the model may not be able to read them
- **Decoded by Live:** Ableton's own encrypted AIFF, which many factory samples
  use, and a new recording that Windows won't let other programs open yet. Both
  are sent as WAV
- **Decoded by Max:** FLAC. It is sent as WAV, same samples. One that can't be
  decoded, such as surround, is sent as it is, and the clip's result says the
  model may not be able to read it

Turn it on for one MCP client with `npx producer-pal --sample-audio`, or for all
of them with **Sample Audio** on the
[device's Setup tab](/guide/device#setup-tab) or **Send sample audio to MCP
clients** on the [Chat UI's Tools tab](/guide/chat-ui#tools). The Chat UI's own
AI can't listen, and the [REST API](/guide/rest-api) doesn't offer it: scripts
can open the file at the clip's `sampleFile` path. It isn't offered in
[small model mode](/features#small-model-mode) either.

### Update Clip (`ppal-update-clip`) {#ppal-update-clip}

- Change clip name, color, and loop settings
- Set a MIDI clip's own scale with `scale`, or `""` to turn it off (Live 12.4.15
  or later). [Transforms](/features#transforms) like `snap` use it
- Add/remove MIDI notes using [custom notation](/features#custom-music-notation)
- Apply [transforms](/features#transforms) to modify existing notes and audio
  properties (use `clip.index`/`clipseq()` for per-clip variation when updating
  multiple)
- Change audio clip gain, pitch shift, and warp settings (see
  [Audio Clips](#audio-clips))
- Move clips and change their length in the Arrangement, addressing a clip by
  any position it covers (`t0[5|1]`, or `t0[loc:Chorus]`)
- Move a clip with `toPath`: along its own track, to another track, onto or off
  a [take lane](/features#take-lanes), or back into a session slot. A move Live
  has no API for re-creates the clip, which costs its automation envelopes; the
  result says when that applied. A slot past the last scene creates the scenes
  up to it, reported as `created`
- Write clip automation envelopes (needs the
  [remote script](/guide/remote-script) and Live 12.4 or later). On an
  arrangement clip it writes the track's automation over the clip; see
  [Clip Automation](/guide/automation). Writing one re-enables the parameter's
  automation if you had moved the parameter by hand; the result notes when it
  did
- Convert an audio clip into a new MIDI track with an instrument and a clip of
  the detected notes (drums, melody or harmony, as Live's
  [Convert to New MIDI Track](https://www.ableton.com/en/manual/converting-audio-to-midi/));
  needs the [remote script](/guide/remote-script)
- Split arrangement clips at specified positions
- Update multiple clips at once

<!--@include: ../_generated/ppal-update-clip-schema.md-->

<!--@include: ../_generated/ppal-update-clip-output.md-->

#### Audio Clips {#audio-clips}

A new audio clip's region comes from its sample, so `start`, `length`,
`firstStart`, and `looping` are MIDI-only on Create Clip and are ignored
alongside a `sampleFile`; the clip's `detail` says so. `timeSignature` and the
audio properties (`gainDb`, `pitchShift`, `warpMode`, `warping`) do apply. On
Update Clip, `start` and `length` reshape an existing audio clip's region
normally.

**Warping.** When you create an audio clip, Live decides for itself whether to
warp the sample, following your **Loop/Warp Short Samples** preference, which no
API can read, so the same call can land differently on two machines. Pass
`warping: false` to play the file exactly as recorded or rendered. Omit it and
Live still decides, but the result reports which way it went.

`warping: false` means the same thing on Create Clip and Update Clip: reset the
region to the whole file and turn looping off, which is what Live does
underneath. Two consequences on Update Clip:

- It erases a `start`/`length` sent in the same call. Reshape the region in a
  follow-up call.
- `looping: true` forces warping back on, so it vetoes a `warping: false` sent
  alongside it, and says so in that clip's `detail`.

**Unwarped clips are measured against the sample.** Live switches a clip's
markers from beats to seconds when warping is off, and reports an unwarped
session clip's `length` as though it were still warped. Producer Pal measures
the region from the markers instead, so a 1.2-second one-shot reads as the beats
it really occupies at your tempo rather than as 1.2 beats. That's also what
keeps [Duplicate](#ppal-duplicate) from laying copies over audio that's still
sounding.

## Device Tools

### Create Device (`ppal-create-device`) {#ppal-create-device}

- Add native Live devices (instruments, MIDI effects, audio effects)
- Add VST/AU plug-ins and Max for Live devices by name (needs the
  [remote script](/guide/remote-script)). The AI finds them with
  [Library](#ppal-library)
- Add a VST3, AU or VST2 plug-in with [full control](/guide/plugins), so every
  parameter can be read and set (needs the remote script and Live 12.4+)
- Place devices on any track type: MIDI, audio, return, or the main track
- Position devices at a specific index in the device chain
- Create devices inside rack chains or drum pads using path notation
- List the native Live devices
- Create a device or rack from a preset (needs the remote script). The preset is
  found by name anywhere in Live's library (pack drum kits, Sounds racks, custom
  folders) on Live 12.4+. A name several files share is refused, listing their
  paths
- Load a sample into a Simpler instrument (Live 12.4+) via
  `params: [{name: "sample", value: "<path>"}]`, and set its level with
  `{name: "gainDb", value: <dB>}`

<!--@include: ../_generated/ppal-create-device-schema.md-->

<!--@include: ../_generated/ppal-create-device-output.md-->

### Read Device (`ppal-read-device`) {#ppal-read-device}

- Get detailed info about any device, including inside rack chains and drum pad
  chains
- List device parameter names and values (the state of knobs, dials, etc). Page
  through a device with many parameters using `paramOffset`
- See a rack chain's own volume, pan, and sends when they're not at default
- See which parameters have arrangement automation. Left out, with a reason,
  while the track plays from Session
- See which of a rack's macros are mapped (needs the remote script)
- See `maxChains` on a rack with fixed chains (Live 13's Mid-Side and Multiband
  racks)
- Read and write a Simpler's `pitchBendRange` and `notePitchBendRange` as
  parameters (needs the remote script)
- Read how a Simpler slices its sample (`sliceBy`, `sliceSensitivity`,
  `sliceDivision`, `sliceRegions`) and where the slices fall (`slices`, in
  seconds)

<!--@include: ../_generated/ppal-read-device-schema.md-->

<!--@include: ../_generated/ppal-read-device-output.md-->

### Update Device (`ppal-update-device`) {#ppal-update-device}

- Change device name
- Change device parameter values (control knobs, dials, etc)
- Update multiple devices at once
- Move devices anywhere else in the Live Set, including into racks / wrapping in
  a new rack
- Create, load, delete, revert, and randomize rack macro variations
- Set how many macros a rack shows with `macroCount` (up to 32 on Live 13)
- Turn round robin on or off for an instrument rack or MIDI effect rack, and set
  its mode and reset interval, like any other parameter (Live 13 only)
- A/B Compare with supported devices
- Control chain and drum pad mute and solo state
- Set a rack chain's own volume, pan, and send levels, several sends at once
  with the same `sends` argument update-track takes
- Change the choke group and output MIDI note of drum chains
- Move a drum pad to another pad, keeping its chain trim, choke group, and
  devices together
- Load a sample into a Simpler instrument (see
  [Create Device](#ppal-create-device) above)
- Slice a Simpler's sample by transients, beat divisions, equal regions, or at
  positions you give, then turn the slices into a Drum Rack with one pad per
  slice (the conversion needs the [remote script](/guide/remote-script))
- Swap a preset onto a device (needs the [remote script](/guide/remote-script)),
  found by name the same way as in Create Device
- Copy one device's param values onto other devices of the same type with
  `copyParamsFrom`
- Says when a write overrides arrangement automation: Live then ignores that
  lane until you press **Re-Enable Automation**

<!--@include: ../_generated/ppal-update-device-schema.md-->

<!--@include: ../_generated/ppal-update-device-output.md-->

## Take Lanes {#take-lanes}

How the tools work with take lanes, which stack alternate versions of an
arrangement clip at the same position. Only the active take plays.

- A lane is part of the path: `t2/l0` is the third track's first take lane
  (0-based, and lanes are created up to the index). Plain `t2` is the main lane.
  Use it as `path` on [Create Clip](#ppal-create-clip) or `toPath` on
  [Duplicate](#ppal-duplicate).
- Naming one lane twice stacks both copies on it, so
  `toPath: "t2/l0[9|1],t2/l0[13|1]"` puts two takes on one lane. A lane per copy
  is a lane index per copy, `toPath: "t2/l0,t2/l1,t2/l2"`. On a track that
  already has lanes, start after the last one a prior
  [Read Track](#ppal-read-track) reported. Add
  [transforms](/features#transforms) to vary each one.
- A whole lane goes onto another lane in a single [Duplicate](#ppal-duplicate):
  `type: "track"` with `toPath: "t2/l0"` copies every clip at the position it
  already has. It copies clips only (no devices, routing, mixer settings, or
  session clips), and the two tracks must match MIDI/audio type. The source is a
  track (`path: "t2"`, its main lane) or a take lane (`path: "t2/l0"`, or the
  lane's id).
- A take lane goes the other way too: give a take-lane source a bare track
  `toPath` (`t2`, its own track or another) and its clips are promoted onto that
  track's main lane, replacing whatever sits at those positions.
- [Update Track](#ppal-update-track) owns the lanes themselves: `path: "t2/l+"`
  adds one, `path: "t2/l0"` with a `name` names an existing one, and a lane
  takes no other track setting.
- [Read Track](#ppal-read-track) lists take lanes (with the `arrangement-clips`
  include), and reads one on its own from a lane path.
- A take-lane clip can leave its lane, for another lane, another track, or a
  session slot: `toPath` on [Update Clip](#ppal-update-clip) moves it, and
  [Duplicate](#ppal-duplicate) copies it. Live's API can't remove a take-lane
  clip, so a move leaves a muted `(moved) ...` clip behind for you to delete in
  Live.
- Putting a clip on a lane, or taking one off, re-creates it: a MIDI clip from
  its notes, an audio clip from its sample. Envelope automation isn't preserved,
  and a warped audio clip comes back with the sample's default warp markers. The
  response says which applied.
- Limits: Producer Pal creates up to 10 take lanes per track; lanes added in
  Live past that still work. A take-lane clip can't be split or deleted through
  tools, and Producer Pal can't pick the active take or comp lanes. All of that
  stays in Live's UI. Expand the take-lane arrow on a track header to see them.
  A lengthened take-lane clip stops at the next clip on its lane.

## Advanced Tools

### Live API (`ppal-live-api`) {#ppal-live-api}

Direct access to the
[Ableton Live Object Model](https://docs.cycling74.com/apiref/lom/) for
scripting and debugging.

**Off by default.** Producer Pal's specialized tools are tuned for reliable
results across most models; the raw Live API is low-level and can give weaker
results out of the box, so it's hidden rather than competing with them. It's an
escape hatch for scripting and advanced workflows, especially with capable
coding agents. Enable it on the **Setup** tab of the Producer Pal Max for Live
device, or programmatically via `POST /config` (the `npx producer-pal` MCP
server also accepts a `--live-api` flag). See the REST API's
[Live API section](/guide/rest-api#live-api) for the full operation reference
and examples.

<!--@include: ../_generated/ppal-live-api-schema.md-->

<!--@include: ../_generated/ppal-live-api-output.md-->

### Spawn Subagent (`spawn_subagent`) {#spawn-subagent}

**Built-in chat only.** Every other tool on this page is an MCP tool the server
provides. This one belongs to the Producer Pal [Chat UI](/guide/chat-ui), which
runs the nested session itself, so it isn't available over MCP, the REST API, or
the Agent Skill.

**Off by default.** Turn it on with the experimental **Subagent** checkbox under
**Advanced** on the chat's Tools tab. See [Subagents](/guide/chat-ui#subagents)
for what the cards show, resuming a subagent, and choosing what workers run
under.

- Hands a self-contained subtask to a nested assistant with the full Producer
  Pal toolset, working in the same Live Set
- Several calls in one response run their subtasks in parallel
- A subagent can't spawn its own, and one turn gets at most 10 spawn attempts
- The AI sees only each subagent's final message, labeled with its number
- `resumeFrom` gives more work to a subagent that already ran, keeping
  everything it did and knows, instead of briefing a fresh one

<details>
<summary>Parameters</summary>

| Parameter    | Type                                                             | Description                                                                                                                             |
| ------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `task`       | string <nobr><span class="vp-doc-muted">(required)</span></nobr> | What the subagent should do, with all the context it needs, since it can't see the conversation. With `resumeFrom`, just the follow-up. |
| `resumeFrom` | number                                                           | Number of an earlier subagent to continue instead of starting a fresh one.                                                              |

</details>

<details>
<summary>Example output</summary>

Called with
`{"task":"On the Bass track, write a 4-bar bassline into scene 1 that follows the kick pattern in the Drums clip. A minor, eighth notes, root-heavy."}`:

```text
[subagent 1]
Wrote a 4-bar bassline to Bass, scene 1, named "Bass A". Eighth notes in A
minor, roots on the kick hits and passing tones between them. I left it
unlooped to match the Drums clip in that scene.
```

The result is plain text, not JSON: the `[subagent N]` label, then that
subagent's own closing message. Pass the number back as `resumeFrom` to give the
same subagent more work. The AI never sees the subagent's tool calls or working
notes, only this; the full log stays in the chat UI's card.

</details>
