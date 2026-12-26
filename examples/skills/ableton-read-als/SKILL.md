---
name: ableton-read-als
description: >-
  Read Ableton Live Set (.als) files straight from disk, without opening Live.
  One Set or a whole folder of projects: tracks, device chains (racks, drum
  pads, macros, parameters, presets), clips, mixer, routing, scenes, locators,
  tempo, time signature, scale. Use when the user asks what's in a project, or
  wants to compare or analyze many projects at once — "what master chain do I
  usually use", "which projects have a Drift on the bass", "list my sample
  paths". Live 11 and 12 files. Any platform, Node 18+, no dependencies. Also
  reads arrangement automation breakpoints from the saved file.
---

# Ableton: Read .als Files

`read-als.mjs` unzips a Live Set and summarizes it as JSON. It never touches
Live, so it works on closed projects, on many projects at once, and on Sets that
don't contain the Producer Pal device. Read-only.

**When to use Producer Pal instead:** anything about the Set that is open right
now (`ppal-read-live-set`, `ppal-read-track`), or any edit. This skill can't
change a file or hear what's playing.

## Usage

```bash
node read-als.mjs "My Song Project/My Song.als"          # tracks + device chains
node read-als.mjs ~/Music/Ableton/Projects                 # every Set in a folder
node read-als.mjs song.als --include devices,parameters    # with parameter values
node read-als.mjs song.als --include all
node read-als.mjs song.als --include automation --bars 9-16
node read-als.mjs ~/Music/Ableton/Projects --compact       # one JSON line per Set
```

`--include` takes a comma-separated list. Tracks, tempo, time signature, scale,
and the arrangement loop are always included.

| Section      | Adds                                                                                                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `devices`    | Device tree per track (default). Racks nest `chains`, each with its own `devices`; drum pads carry `note`. Rack `macros`, preset paths, Simpler/Sampler sample paths.                         |
| `parameters` | Every device parameter as `Name: value`, flattened with dots (`Bands.0.ParameterA.Freq`). Large.                                                                                              |
| `clips`      | Session clips (`scene` index) and arrangement clips (`start` in beats): name, length, loop, time signature, note count; sample, warp mode, pitch, gain for audio. Never the notes themselves. |
| `mixer`      | Volume, pan, active, sends.                                                                                                                                                                   |
| `routing`    | Audio and MIDI in/out as Live displays them ("Ext: All Ins", "FX Bus / Track In").                                                                                                            |
| `scenes`     | Names, colors, per-scene tempo and time signature when enabled.                                                                                                                               |
| `locators`   | Arrangement markers with beat positions.                                                                                                                                                      |
| `automation` | Arrangement automation breakpoints per track. See below.                                                                                                                                      |
| `all`        | Everything above.                                                                                                                                                                             |

A folder is walked recursively. `Backup/` folders are skipped. A file that fails
to parse, or a path that can't be read (missing, broken link, locked folder),
becomes `{ file, error }` so one bad Set doesn't stop the batch.

## Arrangement automation

Producer Pal can tell which parameters have a lane in the open Set, but not read
its points. `--include automation` reads them from the file.

**The data is as of the last save**, not what is open in Live. Ask the user to
save first if they changed automation since, and say this when you report
values. `automationNote` repeats it and gives the file's modified time, which is
usually the save time, but a copy or sync can change it.

Each track gets an `automation` list, one entry per lane. `mainTrack` holds
tempo and time signature.

```json
{
  "parameter": "Volume",
  "unit": "dB",
  "before": { "at": "5|1", "value": -12 },
  "points": [
    { "at": "9|1", "value": -12, "curve": [0.25, 0.75, 0.25, 0.75] },
    { "at": "13|1", "value": 0 }
  ],
  "next": { "at": "21|1", "value": -6 }
}
```

- `at` is bar|beat, counted through the Set's time signature changes. Producer
  Pal's tools assume one meter for the whole song, so don't pass these positions
  to them in a Set that changes meter.
- `--bars 9-16` (or `--bars 9`) limits `points` to those bars. `before` is the
  last point ahead of them and `next` the first one after. A `before` with no
  `at` is the value held until the lane's first point, or `"unknown"` if the
  file doesn't say. After the last point, its value holds.
- Between two points the value ramps, and two points at one position are a jump.
  `"stepped": true` lanes (switches and choices) hold each value until the next
  point instead.
- `curve` is the bezier `x1, y1, x2, y2` of the segment the point starts, x
  along its time and y from its value to the next one. No `curve` means
  straight.
- Volume and sends print in dB (`"-inf"` is off), but Live ramps them by fader
  position. Don't work out the dB between two points by averaging.
- `device` is the path of devices and rack chains down to the parameter. A
  device goes by the name you gave it, else its plug-in or `.amxd` name, else
  Live's type name. No `device` means the track's mixer. A repeated name gets
  `(2)`.
- A lane that can't be matched to one parameter reads
  `unknown parameter (target N)`. Don't guess what it moves.
- Device and plug-in values are as the file stores them, which may not be the
  unit Live shows. Use `range` to judge them, and don't invent a unit.
- A lane prints up to 100 points (`--max-points`), and a Set up to 2000. The
  rest is summed up in `omitted`: `count`, `from`, `min` and `max`. To see more,
  start `--bars` at `from`'s bar, or raise `--max-points` if one bar holds more.
- Not included: envelopes inside clips, and whether Live is following a lane or
  the user has overridden it.

## Reading the output

- Colors are `#RRGGBB`, matching what Producer Pal reports.
- Times and lengths are in beats, except automation positions.
- Parameter values are Live's raw internal values (e.g. a volume of `1` is 0 dB,
  a threshold in dB, a frequency in Hz). Compare like with like across Sets;
  don't assume a unit. Mode-style parameters are integers.
- `type` on a device is Live's internal name: `Compressor2` is Compressor, `Eq8`
  is EQ Eight, `OriginalSimpler` is Simpler, `MultiSampler` is Sampler,
  `UltraAnalog` is Analog, `Hybrid` is Hybrid Reverb, `MxDevice*` is a Max for
  Live device (its `.amxd` is in `preset`). Plug-ins have `type` `vst3`, `vst`,
  or `au` and `name` is the plug-in's name; their `parameters` are only the ones
  configured in Live's device panel, as 0–1 normalized values.
- A `preset` is present only when a `.adv`, `.adg`, or `.amxd` was loaded.
- When two macros or plug-in parameters share a name, the later ones get a
  numbered key: `Filter`, `Filter (2)`.

## Batch analysis pattern

For "what do my projects have in common" questions, run the folder with the
sections you need, then reason over the JSON. For master chains:

```bash
node read-als.mjs ~/Music/Ableton/Projects --compact > sets.jsonl
node -e '
  for (const line of require("fs").readFileSync("sets.jsonl", "utf8").trim().split("\n")) {
    const s = JSON.parse(line);
    if (s.mainTrack) console.log(s.name, "→", s.mainTrack.devices.map((d) => d.name ?? d.type).join(", "));
  }'
```

Keep `parameters` off for the first pass. Add it for the handful of Sets you
want to compare in detail.

## Limits

- Tested on Live 11 and 12 Sets. Older Sets parse but are untested; some fields
  (like `scale`) can be missing.
- Sets are 1–3 MB of XML each; a folder of hundreds takes a few seconds.
