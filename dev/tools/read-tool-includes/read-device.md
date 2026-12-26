# ppal-read-device

The `ppal-read-device` include options, response fields, and the `maxDepth` arg.
General conventions are in [README.md](README.md).

Default include: `[]`

Uses inline include parsing (not the shared `parseIncludeArray` framework)
because its includes are unique (`params`, `param-values`, `drum-map`,
`sample`).

## Default response (no includes)

| Field         | Type     | Description                                   |
| ------------- | -------- | --------------------------------------------- |
| `id`          | `string` | Device ID                                     |
| `path`        | `string` | Short path (e.g., `t0/d0`)                    |
| `type`        | `string` | Device type, with class name if not redundant |
| `name`        | `string` | Display name (omitted if same as class name)  |
| `deactivated` | `true`   | Only present when device is inactive          |
| `maxChains`   | `number` | Racks with fixed chains only (see below)      |

### Fixed-chain racks

On Live 13 or later, Mid-Side Rack (2) and Multiband Rack (3) show `maxChains`
so a caller knows the limit before adding a chain. It needs no `include`; the
one read that leaves it out is `include: ["drum-map"]` alone. Other racks never
show it. It costs one `max_num_chains` read per non-drum rack on Live 13 and
none elsewhere (Live 12 has no such property). `ppal-read-track` shows it on the
devices it lists too.

### CC Control

On Live 12.4.15 and later a CC Control reads like any device: `type`, `name`
(when renamed) and `deactivated` (when off) come from the Live API.

Before 12.4.15, Max's Live API lists no members for CC Control, so its name and
on/off state can't be read. A read recognizes it by its `type` field and reports
`type: "midi-effect: CC Control"`. It lists its params by counting and
addressing each one, so they read, update and take clip envelopes as usual.
`name` and `deactivated` are left out (an unreadable on/off is not off). With
the remote script, `/device/basics` (one call for every CC Control in the read,
at most 3 seconds, skipped when an earlier call stalled) adds `name` when the
user renamed it and `deactivated` when it is off. `ppal-read-track` has no
remote-script step, so it never shows either.

## Include: `"chains"`

Adds chain list for rack devices. Depth-controlled by `maxDepth` arg.

At `maxDepth: 0` (default), each chain shows `deviceCount` instead of expanded
devices. At `maxDepth: 1+`, devices are expanded recursively.

On a Drum Rack a chain belongs to a pad, so `chains` also returns the pads with
their layers, as `drum-pads` does.

| Field    | Type      | Description                               |
| -------- | --------- | ----------------------------------------- |
| `chains` | `Chain[]` | Chain objects with devices or deviceCount |

A chain lists `gainDb`, `pan` and `sends` only when non-default (0 dB, center,
off), except when the read targets a single pad: its drum chains always carry
`gainDb` and `pan`, so the pad's fader is visible and the instrument's own
volume isn't reached for. That covers a pad path or id read with `chains`, and a
read of one of its chains by path or id. Whole-rack reads still omit defaults.

A chain whose mixer has an arrangement lane lists the fields in `automation`,
named as the chain names them: `["gainDb", "pan (overridden)", "send A-Echo"]`
(` (overridden)` once the user overrode one). A field at its default value is
still named. When the rack's track plays from Session the lanes can't be read,
so no chain carries `automation` and the entry that holds the chains (the rack,
or the pad or chain read directly) says so once in its `detail`. Return and main
track racks always report. Same for `return-chains` and `drum-pads`.

## Include: `"return-chains"`

Same as `chains` but for rack return chains. Same depth behavior.

| Field          | Type      | Description          |
| -------------- | --------- | -------------------- |
| `returnChains` | `Chain[]` | Return chain objects |

## Include: `"drum-pads"`

Adds drum pad list for drum rack devices. Same depth behavior as `chains`.

| Field      | Type        | Description                              |
| ---------- | ----------- | ---------------------------------------- |
| `drumPads` | `DrumPad[]` | Drum pads with path, pitch, name, chains |

## Include: `"drum-map"`

Adds flat pitch-to-name mapping for drum rack devices. Internally forces chain
processing at `maxDepth >= 1` to detect instruments, then strips the chain data
from the output.

| Field          | Type                    | Description                           |
| -------------- | ----------------------- | ------------------------------------- |
| `drumMap`      | `Record<string,string>` | Pitch name to drum pad name mapping   |
| `drumRackPath` | `string`                | Path of the rack those pads belong to |

`drumRackPath` is what pad paths are built from. A kit nested inside another
rack is common, and then it is neither the device the caller read nor anything
in the track's device list.

## Include: `"params"`

Adds parameter names, macro variation info, and A/B Compare state. A
`paramSearch` turns this on by itself, so it needs no `params` include.

| Field        | Type       | Description                                |
| ------------ | ---------- | ------------------------------------------ |
| `parameters` | `Param[]`  | Parameter names and IDs                    |
| `variations` | `object`   | Rack only: `{ count, selected }`           |
| `macros`     | `object`   | Rack only; see below                       |
| `abCompare`  | `"a"\|"b"` | Current A/B preset (if device supports it) |

A read lists at most 200 `parameters` per device, cutting before it reads any
values. `paramOffset` skips that many matches (after any `paramSearch`) and,
like a search, turns params on by itself when above 0. It has no list form: with
several targets it applies to each. When more matched than the page shows, or
the read is a later page, the device gets `paramCount` (how many matched) and a
`detail` naming the slice:
`listing params 201-400 of 706; pass paramOffset: 400 for more, or narrow with paramSearch`.
The last page drops the "for more" part (`listing params 601-706 of 706`), and
an offset at or past the end lists nothing and says
`paramOffset 800 is past the last param (706)`. A read that fits on the first
page has neither field, except a hosted plug-in's `paramCount` (below).
Specialized pseudo-params (and a Simpler's bend ranges) come on the first page
only, and `paramCount` counts only the device's own params. A hosted plug-in is
paged the same way, by the wrapper's `params` op (`offset`, `limit`).

### Hosted plug-ins

A Producer Pal plug-in wrapper (a Max for Live device around `vst~`; see
`dev/live-api/plugin-hosting.md`) reads as the plug-in it hosts: `type` carries
the plug-in's name, `hosted: true` marks it, `format` says which format is
loaded (`VST3`, `AU` or `VST`, as in the ppal-create-device result), and `name`
appears only when the user renamed the device. `format` comes from the same
wrapper reply as the name, so every device listing has it. It is left out when
no plug-in is loaded or the wrapper doesn't say what it loaded. A wrapper with
nothing loaded keeps the Max device's type. A Max audio effect or instrument is
asked once whether it is a wrapper; the wrapper answers inside the same Max
call, so any other device costs nothing. Its `parameters` are the plug-in's own,
with ids `h<number>` (`h56` is the plug-in's param 56) and, with `param-values`,
`value` as the plug-in's display text. The plug-in's MIDI stand-in params are
left out, and `paramSearch` filters by name. After a Set reload a wrapper knows
its plug-in only by file name, so `type` shows that.

A loaded hosted plug-in has `paramCount` on a read with no `paramSearch`, even
when its params fit on one page. Without params it costs one more `params`
request (`limit: 0`), so only devices read-device addresses (the target, or each
device of a chain or pad it reads) get it; rack walks and track reads leave it
out. With a search it is given only when paged, as for a native device. A
wrapper that gives no count leaves it out.

A rack has all its macro params (16 in Live 12, 32 in Live 13) however many it
shows. `parameters` leaves out those beyond `count` that nothing maps to. With
no mappings (`has_macro_mappings` false) that needs nothing more; a rack with
mappings keeps them all until the remote script says which are mapped, and then
keeps only the mapped ones. A macro hidden by `macroCount` that is still mapped
stays listed (it is in `hiddenMapped`). Writes are unaffected: any macro can
still be addressed by name.

`macros` is `{ count, mapped }` when the remote script is running: `mapped`
lists the mapped macros' numbers (macro 1 is the first), and `hiddenMapped`
lists any beyond `count`, since lowering the count hides macros but keeps their
mappings. Without the remote script, or when it can't answer for a rack, it is
`{ count, hasMappings }`. One remote-script call (more past 200 racks) covers
every rack in the read, and the read waits at most 3 seconds for it. If the
remote script goes away between calls, the racks already answered keep their
answers and the rest read as without it (same for Simplers below).

A Simpler read with `params` also lists `pitchBendRange` (0-24 semitones) and
`notePitchBendRange` (0-48, MPE per-note bend) as `{ name, value }` entries in
`parameters`, after its other pseudo-params. They come from the remote script's
`/device/simpler/read`: one call for every Simpler in the read (more past 200),
at most 3 seconds, skipped when the macros call already stalled. They are left
out without the remote script, or when it can't answer for a Simpler. A
`paramSearch` filters them like any other param.

## Include: `"param-values"`

Superset of `params` — includes full parameter details (value, min, max, state,
display value, value items for quantized params).

A quantized param's choices are listed as little as the model can still use:

- **Off/On toggles list no `options`.** Their `value` is `"On"` or `"Off"`,
  which says both choices, and update-device takes On/Off, true/false or 1/0 for
  them (`isOnOffToggle`, the same rule the write uses). Any other two-option
  list keeps its `options`.
- **A list that two or more params share is said once.** The device gets
  `optionLists` (`{ L1: [...], L2: [...] }`, in order of first use, before
  `parameters`), and each of those params carries `optionList: "L1"` in place of
  `options`. A list used by one param, or with fewer than 3 options, stays
  inline as `options`. Sharing is decided over the params the read returns, so a
  `paramSearch` can leave a list inline. Pseudo-params are included.
- **`state` stays on each param.** `inactive` means the param does nothing right
  now because a switch or mode makes it irrelevant (Operator's Osc-C params
  while Osc-C is off; a synced LFO's free-running Hz rate); the model must not
  edit it expecting an effect, or report its value as meaningful. `disabled`
  means Live won't take a write. Both sit next to the value the model is about
  to act on; moving them to a device-level list would save about 3% of an
  Operator read and cost that locality.

`min`/`max` are the range the parameter can actually display. When one end of
that range is a word rather than a number — Glue Compressor's `Release` reads
`"A"` for Auto, Compressor's `Ratio` reads `"inf : 1"` — the word is trimmed off
the range and reported as `alsoAccepts`, which update-device takes as a value.

A param with an arrangement lane carries `automation: "active"`, or
`"overridden"` once the user overrode it. When the device's track plays from
Session the lane state can't be read, so no param carries the flag and the
device's `detail` says so. Return and main track devices always report. Nested
chain devices' params aren't read.

## Include: `"sample"`

A focused discovery view: adds just the Simpler sample file path as a flat
top-level field, optimized for scanning many devices at once (e.g. every pad in
a drum rack). It reaches samples in nested devices too: per drum pad, use
`include: ["chains", "sample"]` with `maxDepth: 1+` so the pads' devices are
expanded. No effect on non-Simpler devices. `gainDb`, multi-sample state
(`multiSampleMode`), and the other Simpler sample params are not in this view —
use `include: ["params"]` for the full set.

| Field    | Type     | Description                                    |
| -------- | -------- | ---------------------------------------------- |
| `sample` | `string` | File path (omitted if no single sample loaded) |

## Include: `"actions"`

Adds the device-specific actions available on `ppal-update-device` for the
device's specialized class (e.g. Simpler's `warpAs`, Wavetable's
`setModulation`). Lets the model discover what it can do to a device at runtime
instead of relying on the skills prompt. Devices with no actions (most
specialized classes and all generic devices) omit the field.

| Field     | Type       | Description                             |
| --------- | ---------- | --------------------------------------- |
| `actions` | `Action[]` | Each `{ name, signature, description }` |

## Include: `"options"`

Adds dynamic per-state/per-install catalogs for specialized devices (IR files,
sidechain sources, current-category wavetables, `modulatableParameters`) plus
Wavetable's current mod-matrix routes (`modulations`). Opt-in because the scan
can be expensive. Only devices that contribute add anything; others omit the
field. See `dev/live-api/specialized-devices/` for per-device contents.

| Field         | Type       | Description                                  |
| ------------- | ---------- | -------------------------------------------- |
| `options`     | `object`   | Per-device catalogs (omitted when none)      |
| `modulations` | `object[]` | Wavetable only: `{ target, source, amount }` |

## Targets

`id` and `path` can name a device, a drum pad, or a chain. A chain id (Chain or
DrumChain, as a `chains` read returns) reads like the chain's path. An id of
anything else that isn't a device (a track, a mixer, etc.) is refused.

## `maxDepth` arg

Controls device tree expansion for `chains`, `return-chains`, and `drum-pads`:

- `0` (default): Chains show `deviceCount` only (no device expansion)
- `1`: Direct devices expanded, nested rack chains show `deviceCount`
- `2+`: Deeper recursive expansion
