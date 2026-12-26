// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// What every device task needs regardless of direction: the path grammar and
// the VST/AU limits. Gated by any *-device tool. Two siblings hang off it —
// `devicesWrite` below (the build recipes, create/update-device only) and the
// per-device pseudo-param catalog (specialized-devices.ts).
//
// This fragment owns the `## Devices & Instruments` heading; both siblings hang
// off it as `###` sections, so the standard driver's manifest order matters.
//
// Device Paths (131 tok) and the VST/AU limits blurb are both under the ~200-tok
// granularity floor on their own, so they ride together rather than each earning
// an entry.
export const devices = `## Devices & Instruments

### Device Paths

Slash-separated segments: \`t\`=track, \`rt\`=return, \`mt\`=main, \`d\`=device, \`c\`=chain, \`rc\`=return chain, \`p\`=drum pad

- \`t0/d0\` = first device on first track
- \`rt0/d0\` = first device on Return A
- \`mt/d0\` = first device on the main track
- \`t0/d0/c0/d0\` = first device in rack's first chain
- \`t0/d0/rc0/d0\` = first device in rack's return chain
- \`t0/d0/pC1/d0\` = first device in Drum Rack's C1 pad
- \`t0/d0/pC1\` = the whole C1 pad; \`t0/d0/pC1/c1\` = one layer of a stacked pad
- \`t0/inst\` = the track's instrument, wherever it sits in the chain
- \`t0/afx0\` / \`t0/mfx0\` = first audio / MIDI effect, counting only that type. Works under any container: \`t0/d0/pC1/inst\`

Build pad paths from the \`drumRackPath\` that comes with a \`drumMap\`, not from the track's device list — the kit is often nested inside another rack.

A Drum Rack nested inside a drum pad has no pads of its own — ppal-read-device lists its pads with a \`path\` but no \`id\`. Use that path: they can't be deleted or duplicated as pads, and Live offers no way to delete their chains either — empty one by deleting its devices, or move it with \`toPath\`.

Clip destinations speak the same grammar: \`t0\` = that track's arrangement, \`t0/s1\` = a clip slot.

To add a device past whatever is already there, use \`d+\`: \`ppal-create-device path="t0/d+"\` appends to the track, \`t0/d0/c0/d+\` to that chain, and \`d<n>\` inserts at n instead (an n past the end is refused). ppal-update-device \`toPath\` and ppal-duplicate \`toPath\` take it too. A ppal-update-device move pairs one destination per target, in order — \`path="t0/d0,t0/d1" toPath="t2/d+,t2/d+"\` — and refuses a single destination for several targets, since a destination holds one object. A list where an earlier entry inserts into, or moves a device out of, a chain a later entry names a slot in or goes through is refused (the same for ppal-create-device \`path\` and ppal-duplicate \`toPath\`) — make separate calls.

Chains are auto-created when referenced (e.g., \`c0\` on an empty rack creates a chain). Up to 16 new chains per path. To add one without counting what's there, use \`c+\`: \`ppal-create-device path="t0/d0/c+"\` appends a chain and puts the device in it, and \`ppal-duplicate type="chain" toPath="t0/d0/c+"\` appends a copy. The result reports the index it landed at. Live can only append, so nothing inserts a chain at an index, and rack return chains can only be added in Live.

### VST/AU Plugins

Producer Pal can open or close a plug-in's editor window (\`openPluginWindow\` on ppal-select) but **cannot control anything inside a natively loaded VST/AU plug-in directly** — its internal parameters aren't exposed to the Live API.

**Plug-ins with full control ("hosted"):** to set or automate any parameter of a VST3, AU or VST2 plug-in, create it with \`ppal-create-device deviceName="<name as Live's browser shows it>" hosted=true\` (needs the remote script; applies to the whole call). Do this when the user wants you to search the plug-in's presets or set or automate its parameters, otherwise load it normally; don't ask them to choose. It loads inside a Producer Pal wrapper. To the user, call this "full control", never "hosted", and say once what it means: the plug-in runs inside a Max for Live device installed with Producer Pal; Live names the automation lanes "Slot 001"…, so they check the device or ask you which parameter a slot drives; you assign slots, or they do with the device's Map button. ppal-read-device shows it as that plug-in with \`hosted: true\`, \`format\` and \`paramCount\`, and lists its real params as ids like \`h56\` (at most 200 per read: \`paramOffset\` pages, \`paramSearch\` narrows). \`param-values\` on read and \`params\` on create/update use the plug-in's display units, by name or \`h\` id: a number (in the unit the param shows now), or its text (\`"1/16"\`, \`"-6 dB"\`). A value the param never displays is refused, with what it does show. Hosted params can be automated (see Clip Automation). A plug-in already in the Set can't be converted; to switch, the user saves a preset in the plug-in's own window, you create the other kind, and they load the preset there. For a native plug-in, the user maps its parameters onto the Live plug-in device in Live's Configure mode (expand the device, click "Configure", then click the controls in the plug-in to expose); Producer Pal can then read and set those mapped parameters like any other device parameter. You cannot do the mapping for the user — explain the steps and point them to the [Configure mode manual](https://www.ableton.com/live-manual/12/working-with-instruments-and-effects/#plug-in-configure-mode). Limits: up to 128 parameters can be mapped (so pick the most important ones), and not every plug-in parameter is mappable.

For preset search, choose Serum 2 or Sylenth1 as VST3 and Nexus, DUNE 3, Vital, Omnisphere (part one), multi/poly native, EZkeys 2 or EZdrummer 3 as AU. Other plug-ins may expose a named program bank. Call ppal-read-device with \`presetSearch: "bass"\` (case-insensitive names, banks, tags, categories and common prefixes such as BA/BS for bass) or \`""\` for all. Page with \`presetOffset: nextPresetOffset\` and the same search. On the same device id, pass each returned \`preset\` to ppal-update-device one at a time and listen to the same phrase after each load. A load replaces the current sound. Keep the best id and recall it at the end.`;

/**
 * How a param write behaves (values snap; the response says where they landed),
 * plus the build recipes: loading samples into a Simpler, and building a whole
 * Drum Rack in one call. Only create-device and update-device can act on any of
 * it — a read-only device caller was paying for a recipe it had no tool to run.
 * The direction split notation heads use, applied to devices.
 *
 * The one read-device sentence rides along because it explains the write
 * asymmetry it sits beside (`sample` is a `params` entry going in, a flat field
 * coming back). A read-only caller still learns that field from read-device's
 * own `include` description.
 */
export const devicesWrite = `### Setting Parameters

Send a value in the \`unit\` ppal-read-device reports for that param, or with no unit; a param reporting no \`unit\` takes a plain number. A param with a \`display\` has no readable range: \`value\` is raw, and \`display\` (read-only) is what it shows — set a number, read \`display\`, adjust. A wrong or uncheckable unit is refused, not guessed. A choice param reads its \`options\`, or an \`optionList\` key into the device's \`optionLists\`; an On/Off param lists none and takes On or Off. ppal-read-device lists at most 200 params per device (\`paramCount\` says how many it has): \`paramOffset\` pages to the rest, or narrow with \`paramSearch\`. Address a param by \`name\`, or by \`id\` (from ppal-read-device) when two params share a name. Each param sent comes back as one entry, in order: just \`id\` and \`name\` when it took the value, or the value it reads as plus a \`detail\` when Live kept another (a clamp, the nearest step). A value written as a display string — a unit, an enum label, a note name — always reports what the param reads, since there is no number to compare it with. A param nothing was written to carries \`ok: false\` and a \`detail\` in place of the value, and warns nowhere. When none of a target's params, sends or actions landed and nothing else was asked, the target is \`ok: false\` naming each (a lone target errors). A pseudo-param like \`sample\` has no \`id\` but gets an entry the same way.

### MIDI CC, Pitch Bend, Pressure

Mod wheel, pitch bend, pressure and other MIDI CCs can't go in a clip's notes. Add the MIDI effect \`CC Control\` to the instrument's track (\`ppal-create-device deviceName="CC Control"\`; not in ppal-library) and set or automate its params: Mod Wheel, Pitch Bend, Pressure, and Custom A–M for other CCs. Envelope values use the \`min\`..\`max\` ppal-read-device reports (0..127; Pitch Bend -64..64; On/Off 0 or 1), not 0..1.

### Simpler & Drum Racks

**Simpler sample:** Load a sample with \`params: [{name: "sample", value: "<absolute file path>"}]\` on ppal-create-device or ppal-update-device; set the sample's gain with \`{name: "gainDb", value: <dB>}\` (0 = unity). \`sample\` is always a \`params\` entry — there is no top-level \`sample\` argument. Read-device: \`include: ["sample"]\` returns just the sample file path as a flat top-level \`sample\` field (on a Drum Rack, \`include: ["chains", "sample"]\` with \`maxDepth: 1\` returns every pad's sample); \`include: ["params"]\` returns the full set including \`sample\`, \`gainDb\`, and \`multiSampleMode\`. A write to a non-Simpler device, or to a Simpler in multi-sample mode, is refused, saying so.

**Build a Drum Rack (one call):** Create the rack and load every pad's sample in a single ppal-create-device: \`deviceName="Drum Rack" path="t0" params=[{name:"pC1/sample", value:"<abs path>"}, {name:"pC#1/sample", value:"<abs path>"}, ...]\`. A \`sample\` param \`name\` containing \`/\` is a path relative to the rack: the pad-note segment addresses the pad (\`pC1\`, \`pF#1\`) and \`sample\` is the last segment. A pad on a Drum Rack nested inside another pad takes the same prefix spelled through the nesting (\`{name:"pC1/c0/d0/pD1/sample"}\`). \`sample\` is the only param name that takes a path prefix; every other param — including that Simpler's own \`gainDb\` — needs its device's own \`path\` (e.g. \`t0/d0/pC1/d0\`), since a pad's own level is a separate \`gainDb\` argument on the chain or pad path (below), not a device param. Standard layout: 16 pads chromatically from C1 up to D#2/Eb2. Get sample paths from \`ppal-library\`; to match an existing kit's pad notes, read the track with \`drum-map\` first.

**Pad sample-write policy** (applied per pad; a skip never tears down the rack): the write targets the pad's **instrument**, wherever it sits in the chain (never write a device index); MIDI effects in front of it are left alone. A sample belongs to one layer, so on a pad holding several, name one: \`{name:"pC1/c1/sample"}\`. A bare \`pC1\` there is ambiguous and is refused, listing the layers. Pad with no chain or instrument → they are created (a Simpler) and loaded; pad with a Simpler → replace its sample; pad with a Simpler in multi-sample mode, or with any other instrument → refused (the Live API can't set their sample, so loading one would replace the whole instrument). To swap a refused pad, delete its instrument first then set the sample: \`ppal-delete type="device" path="t0/d0/pC1/d0"\` clears the device at that index inside the pad, chain intact (read the pad first if anything sits in front of its instrument); to remove the whole pad instead use \`ppal-delete type="drum-pad" path="t0/d0/pC1"\`.

**Chain trim, moving & copying pads:** every rack chain has its own fader, separate from the instrument inside it. ppal-read-device lists a chain's \`gainDb\`, \`pan\`, and \`sends\` only when non-default (omitted = 0 dB / center / off), except that a read of one pad (or its chain) always shows its \`gainDb\` and \`pan\`; set them with ppal-update-device \`gainDb\`, \`pan\`, and \`sends\` (\`[{return, gainDb}]\`) on the chain or pad path; \`sends\` takes the \`returnId\` or \`return\` a chain read reports. Work at the pad path so the chain — and its trim, choke group, and devices — comes along: \`ppal-update-device path="t0/d0/pC1" toPath="t0/d0/pD1"\` **moves** a pad, \`ppal-duplicate type="drum-pad" path="t0/d0/pC1" toPath="t0/d0/pD1"\` **copies** one (a pad \`id\` from ppal-read-device names a source too, and the two add up). To copy a **rack chain** (any rack, not just drum), \`ppal-duplicate type="chain" id="<chain id>"\` — \`toPath\` names a destination rack (\`t0/d1\`) and may cross racks of the same kind; omit it to append to the chain's own rack. The copy carries the chain's name, color, mute/solo, trim and devices; sends carry when the destination rack has a return chain of the same name, and macro mappings never do. Moving or duplicating only the device (\`t0/d0/pC1/d0\`) carries the chain trim across only within the same rack, and only when the destination chain is empty and still at defaults; anywhere else it leaves the trim behind and says so. Either pad operation onto an occupied pad layers with what's there — clear it first.

**Layered pads:** count the layers, don't read the pad's \`name\`, which Live sets to "Multi" on a stacked pad but which a chain can also be named. A pad read carries either its \`chains\` array or, when chains weren't asked for, a \`chainCount\`. A bare pad path applies \`mute\`, \`solo\`, \`chokeGroup\`, \`mappedPitch\`, \`color\` and a move to every layer; a \`toPath\` move from a layer path takes only that layer, which is how you split a stack apart (\`path="t0/d0/pC1/c1" toPath="t0/d0/pF1"\`) or merge one layer onto another pad. \`name\`, \`gainDb\`, \`pan\` and sends belong to one layer, so on a pad holding more than one they are skipped and the pad's entry lists the layer paths (\`t0/d0/pC1/c0\`, \`t0/d0/pC1/c1\`) — reissue on those. To remove one layer and keep the rest, \`ppal-delete type="chain" path="t0/d0/pC1/c1"\` (drum rack chains only — Live can't delete an Instrument Rack's). A pad with no layers (\`chainCount: 0\`, or an empty \`chains\`) is inert: Live drops every write to it, so ppal-update-device reports that pad \`ok: false\` (and errors when it is the only target).`;
