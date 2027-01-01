# Device routes

Part of the [remote script README](../README.md#routes).

## `POST /hotswap`

Loads an item in place of a device already in the Set, the way Live's hotswap
button does. Takes `type` and `name` or `path` as `/load` does, plus:

| Param         | Default  | Meaning                                                                                   |
| ------------- | -------- | ----------------------------------------------------------------------------------------- |
| `device_path` | required | The device's Live path, e.g. `live_set tracks 0 devices 1 chains 0 devices 0`             |
| `device_name` | —        | The device's current name; a 409 if it's changed, since devices can shift while it queues |

Returns the device's name afterwards and whether Live `replaced` it. A preset
holding Producer Pal loads without it, as
[`/load` does](list-and-load-routes.md).

- **A preset for the same device keeps it**: same object, parameters and
  automation. Anything else (another device, a rack, a plug-in) puts a new
  device in its place, and the old one's automation is gone.
- **Kinds must match.** Live silently loads nothing when they don't (a reverb
  preset onto an instrument), so a known mismatch is a 409 up front. A plug-in
  or file's kind isn't known, so an untouched device afterwards is a 409 too,
  unless it's already named after the preset: Live names a kept device after the
  preset it loads, so reloading the same one changes nothing visible. A
  mismatched preset with that same name then goes unnoticed.
- **A plug-in's own preset** (`.vstpreset`, `.fxp`, `.fxb`, `.aupreset`) filed
  under the device's plug-in counts as loaded: Live keeps the device and never
  renames it, so there's nothing to check. Onto another plug-in or a native
  device, Live replaces the device with the preset's plug-in.
- **The target's track and device are selected first, and stay selected.** On
  macOS with a Push connected, Live can crash loading onto a device that isn't
  selected.
- **Hotswap mode is turned off afterwards.** Left on, Live keeps filtering the
  browser to that device, and the next `/load` would replace it.
- **Producer Pal itself, or a target that is or holds it, is a 409**, checked
  before loading.
- **A preset Producer Pal can't be taken out of is a 409** (see `/load`). Live
  has already changed the device by the time it's found, so the script deletes
  the new one and **the slot is left empty**. The 409 says so, and that undoing
  the call brings the old device back, along with the rest of the call (the swap
  and the delete share an undo step), and has `changed: true`. If the delete
  fails, it says where the device is, still with `changed: true`.

## `POST /replace-producer-pal`

Swaps the Set's Producer Pal device for another build of itself, in place, the
way `/hotswap` does. The portal uses it to update a running device.

| Param         | Default  | Meaning                                                                |
| ------------- | -------- | ---------------------------------------------------------------------- |
| `path`        | required | Absolute path of a `Producer_Pal.amxd` on disk                         |
| `device_path` | —        | The running device's own Live path, e.g. `live_set tracks 2 devices 0` |
| `device_name` | —        | Its current name; required with `device_path`                          |

With `device_path`, swaps the device there, whatever it's named. It must still
be a Max MIDI effect (`class_name` `MxDeviceMidiEffect`) named `device_name`,
else a 409: the device may have moved since it read its path. That is as close
as Live's Python API gets, since it can't say which file a Max device came from,
so another Max MIDI effect renamed to the same name would pass. Without
`device_path`, finds the device by name: the one device named Producer_Pal
sitting directly on a track, return track or the main track. Racks aren't
searched either way. Returns the `track` (`path`, in the tools' vocabulary:
`t2`, `rt0` or `mt`, and `name`) and the new `device` name.

A script from before `device_path` ignores it and finds the device by name, so a
renamed one is refused as having none.

- **The old device's server dies with the swap** and the new one starts its own,
  usually within a second. The track, the device's position and its saved
  settings (the project context) stay.
- **The swap is closed as its own undo step,** as `/undo/end` would, since the
  server that would close it is gone. Undoing it puts the old build back.
- **Refused before anything changes** with a 409: the file isn't a Producer Pal
  device, the Set has none, it has more than one (any other device named
  Producer_Pal counts, and with `device_path` so does any other Max MIDI effect
  named `device_name`, a duplicated renamed copy), the device at `device_path`
  isn't the one named, or it's in a rack. A file the browser can't find is a 404
  (a file just written can take a few seconds to show up), and a missing `path`,
  a `device_path` that isn't a device directly on a track, or one without
  `device_name` a 400.
- **A 500, or a 504 with `started`,** means Live may have swapped the device.

## `POST /device/duplicate`

Copies a device with Live's own `duplicate_device`, which Max for Live can't
call.

| Param         | Default  | Meaning                                                                                   |
| ------------- | -------- | ----------------------------------------------------------------------------------------- |
| `device_path` | required | The device's Live path, e.g. `live_set tracks 0 devices 1 chains 0 devices 0`             |
| `device_name` | —        | The device's current name; a 409 if it's changed, since devices can shift while it queues |

Returns the copy's `name` and `index`. Live puts it right after the original
(`index` is the original's plus one), keeping its name, parameter values and,
for a rack, its chains and macros. Automation isn't kept: the copy has no
arrangement lanes or clip envelopes. Works on tracks, rack chains and drum
chains, including return and main tracks.

Before Live 12.4.15, Max reads no name or class for a CC Control, so when one of
two adjacent CC Controls is copied, Producer Pal's check of the copy can't tell
them apart and may match the neighbour.

- **Instruments are a 409**: Live raises `Can not duplicate instrument.` for an
  instrument, an instrument rack, a drum rack, and an instrument inside a chain.
  The client copies those another way.
- **The Producer Pal device is a 409**, as is a rack holding it. Live would copy
  it.
- Max for Live devices copy (about 170 ms; a native effect about 60 ms).
  Plug-ins haven't been tried.

## `POST /device/macros`

Which macros of a rack are mapped, which Max for Live's LOM can't say (it only
reports whether any are). Takes `device_paths`, a list of up to 200 Live device
paths (`live_set tracks 2 devices 0 chains 1 devices 0`), and answers
`{racks: [...]}`, one entry per path in order: `{mapped: [7]}` (macro numbers,
from 1, hidden macros included) or `{error}` when the path names nothing or a
device that isn't a rack. One bad path doesn't fail the rest. A missing or empty
list is a 400. Producer Pal asks in chunks of 200.

```sh
curl -s -X POST localhost:3349/device/macros -d '{"device_paths": ["live_set tracks 0 devices 0"]}'
```

Lowering a rack's macro count hides macros but keeps their mappings, so a hidden
macro can still be mapped.

## `POST /device/basics`

A device's `name` and `is_active` (on/off), which Max for Live's LOM can't read
on a CC Control before Live 12.4.15 (it lists no members for it). Takes
`device_paths` (up to 200, as for `/device/macros`) and answers
`{devices: [...]}`, one entry per path in order: `{name, is_active}`, or
`{error}` when the path names nothing or Live can't read it. One bad path
doesn't fail the rest. Producer Pal asks only about CC Controls, and only on
Live before 12.4.15.

```sh
curl -s -X POST localhost:3349/device/basics -d '{"device_paths": ["live_set tracks 0 devices 0"]}'
```

## `POST /device/simpler/read`, `/device/simpler/write`

A Simpler's pitch bend ranges, which Max for Live's LOM doesn't have:
`pitch_bend_range` (semitones the pitch wheel bends, 0-24) and
`note_pitch_bend_range` (MPE per-note bend, 0-48). Both are whole numbers.

`/device/simpler/read` takes `device_paths` (up to 200, as for `/device/macros`)
and answers `{simplers: [...]}`, one entry per path in order:
`{pitch_bend_range, note_pitch_bend_range}`, or `{error}` when the path names
nothing or a device that isn't a Simpler. One bad path doesn't fail the rest.

`/device/simpler/write` takes one `device_path` and `pitch_bend_range`,
`note_pitch_bend_range` or both, and answers both values read back. Live clamps
an out-of-range write without saying so and raises on a float, so a value that
isn't a whole number in range, a call that sets neither, or a device that isn't
a Simpler is a 400 and nothing is written. A value Live can't read back is null.
When Live refuses one of two settings the answer names it in `refused`; when it
refuses everything asked, that is a 500.

```sh
curl -s -X POST localhost:3349/device/simpler/write -d '{"device_path": "live_set tracks 0 devices 0", "pitch_bend_range": 12}'
```

## `POST /device/simpler/to-drum-rack`

Replaces a sliced Simpler with a Drum Rack, one pad per slice, using
`Live.Conversions.sliced_simpler_to_drum_rack`. Takes one `device_path` and
answers `{pads}`, the new rack's pad count, or null when Live couldn't read the
rack back. Live converts in place before the route answers. A device that isn't
a Simpler is a 400; a Simpler that isn't in slicing mode, a Live without the
conversion, a refusal from Live, or a Simpler still in place afterwards is
a 409.

The route must never load a sample: Live crashes when a Simpler's sample is
replaced and converted in the same main-thread call. See
[conversions.md](../../dev/live-api/conversions.md#sliced-simpler-to-drum-rack).

```sh
curl -s -X POST localhost:3349/device/simpler/to-drum-rack -d '{"device_path": "live_set tracks 0 devices 0"}'
```

## `POST /track/to-drum-rack`

Puts a track's devices on pad C1 of a new Drum Rack, on a new track right after
it, using `Live.Conversions.move_devices_on_track_to_new_drum_rack_pad`. Takes
`track` (`t0`, `t1`...) and answers `{track_index, source_removed}`: where the
new track is now, and whether Live deleted the source, which it does when the
source has no clips (take-lane clips count). Live selects and arms the new
track.

A deleted source's mixer, sends, mute, solo, routing and monitoring are written
to the new track; arm, automation, an audio track's input routing and the output
routing of a track with only MIDI effects aren't. The answer then also has
`not_carried`, the settings the new track didn't take by Live API name (an empty
list when it took them all), `lost_routing_types`, the names of the routing
types among those, `automation_lost`, whether the source's mixer had automation
(`null` when the track wasn't following the arrangement, so Live can't say), and
`routing_channels`, the source's routing channels by Live API name. Live settles
which channel a new routing type is on only on a later tick, so the caller
checks them then. The route writes a channel only when the new track already has
the source's type. A channel is left out when the new track had that type and
channel all along, when the type has no channels, and when the type itself
wasn't carried.

Live also drops every routing that led to the deleted source: the input or
output of any other track, and the sidechain input of a Compressor on one. The
route doesn't put them back. `dependent_routings` lists them (empty when there
were none): the `path` of the track or device (`live_set tracks 5 devices 0`),
the `routing` (`input_routing` or `output_routing`), and the `channel` it was on
(`null` when it had none).

A group track, a track with no devices, a track holding the Producer Pal device
(directly or inside a rack, found by name), or a refusal from Live is a 409. So
is a track with no clips that is the only track in its group: Live crashes on
that one, so the route never asks. See
[conversions.md](../../dev/live-api/conversions.md#track-devices-to-a-drum-rack-pad).

```sh
curl -s -X POST localhost:3349/track/to-drum-rack -d '{"track": "t3"}'
```

## `POST /device/drum-pad/to-track`

Copies a drum pad's chain onto a new MIDI track after the last track, using
`Live.Conversions.create_midi_track_from_drum_pad`. Takes the Drum Rack's
`device_path` and the pad's `note` (0-127), and answers `{track_index}`. The pad
keeps its chain and no clips are copied. Live selects and arms the new track. A
device that isn't a Drum Rack, a rack with no pads of its own (one nested in
another rack), an empty pad, or a pad holding the Producer Pal device (found by
name) is a 409.

```sh
curl -s -X POST localhost:3349/device/drum-pad/to-track -d '{"device_path": "live_set tracks 0 devices 0", "note": 36}'
```
