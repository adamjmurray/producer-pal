# Hosting VST/AU Plug-ins in a Max for Live Wrapper

Live's API only reaches the plug-in parameters a user configured by hand (at
most 128). To reach all of them, Producer Pal hosts the plug-in itself, inside a
Max for Live device built around Max's `vst~` object.

**Status: ships in every build, working end to end on macOS with VST3** (Live
12, Colour Copy and Serum 2). AU and VST2 load too (probed on Live 12). AUv3
can't be hosted. On Windows (Live 12.4) VST3 and VST2 load, set, map and survive
a duplicate and a Set reload. VST2 shell plug-ins are untested.

Run `npm run install:plugin-host` to copy the wrapper devices (and the
[MPE adapter](mpe-adapter.md)) into the User Library (Live's browser must find
them by name).

## How it works

Two generic wrapper devices ship with Producer Pal, in
`max-for-live-device/plugin-host/`:

| Device                         | Type         | Signal path                                  |
| ------------------------------ | ------------ | -------------------------------------------- |
| `PPal Plug-in Effect.amxd`     | audio effect | `plugin~` → `vst~` → `plugout~`              |
| `PPal Plug-in Instrument.amxd` | instrument   | `midiin` → `midiparse` → `vst~` → `plugout~` |

Nothing is generated per plug-in (see
[ADR-0061](../decisions/0061-one-generic-plugin-wrapper.md) for why). Producer
Pal inserts a wrapper with the remote script's browser load, then tells it which
plug-in to load. The control logic is `wrapper.js` beside the devices, embedded
in a `v8.codebox` in each patch, so the devices need no external files. See
[Building the devices](#building-the-devices).

### Messaging

No sockets or ports: named Max `send`/`receive` inside Live's one Max instance.

- Request: Producer Pal's V8 calls
  `messnamed("ppal-plugin-host-req", "request", id, json)`. Every wrapper hears
  it.
- Addressing: the JSON carries a Live `deviceId`. A wrapper answers only when
  that matches its own (`this_device`'s id, read once and kept, never a 0 read
  before Live's API is up). A device keeps its id when moved within a session,
  so no persisted UUID is needed; ids change on Set reload, which Producer Pal
  re-reads anyway, and the wrapper's script reloads with it.
- Live API objects: every wrapper hears every request, so none may build a
  `LiveAPI` per request. Each lookup re-points one held object and clears its
  path after; only the transport and name watches stay pointed.
- Reply: the wrapper sends `plugin_host_response id chunk1 … chunkN` on
  `ppal-plugin-host-res`; the Producer Pal patch routes that channel into its
  v8. Max cuts a symbol at ~32,767 UTF-8 bytes, so replies are split into
  10,000-char chunks, never inside a surrogate pair (Serum's full param list is
  150 KB).
- An absent wrapper just never answers: the request times out (3 s, or 20 s for
  `load`).

Ops: `info`, `load {format, file, sub?, name, synth}` (see Loading),
`params {names | search, offset, limit}`,
`set {params: [{index | name, value}]}`,
`write {params: [{index | name, text?, number?, bare?}], blocked?}` (see Setting
by display text), and debug-only `raw {message}` (send `vst~` anything). Values
are `vst~`'s normalized 0–1, with the plug-in's own display text read back (e.g.
`" 30% [-17.9 dB]"`, `"1/16 dot"`).

A wrapper answers inside the `messnamed` call that sent the request, so Producer
Pal can ask any Max audio effect or instrument "are you a wrapper?"
synchronously and get no answer, at no cost, from one that isn't.

Producer Pal's device tools use it: `ppal-create-device` with `hosted: true`
resolves the name, loads the right wrapper through the remote script's browser
load, tells it to load the plug-in (deleting the wrapper again if that fails),
and `ppal-read-device` and `ppal-update-device` read and set its params. The
debug-only `ppal-plugin-host` tool reaches the raw ops. Only a build with
`ENABLE_LIVE_API` (`npm run build:debug`) carries it, and it is offered when
`ppal-live-api` is on; a release build leaves its code out.

### Device panel

`panel/plugin-host-panel.ts` builds it; neither `vst~` nor the slot dials are in
it.

- **Layout**: 456 px wide. The top row is the Open button at the left, the Map
  toggle, the name row, and the tabs at the right; below it, 2 rows of 8 knob
  cells, each 56 px wide.
- **Open** (`openeditor`, a `live.text` button reading "Open Plug-in", with
  `parameter_enable` 0, so no automation and no undo step; it must stay in
  button mode, `mode` 0, since the default is a toggle). A press sends `bang`
  through `prepend openeditor` to the code box, which sends `open` to `vst~`
  (`wclose` closes the window).
- **Map** (`mapmode`, a `live.text` toggle, a Hidden Live parameter like the
  tabs, so map mode isn't saved and comes back off after a Set reload or a
  device duplicate; without parameter mode the toggle never lit in Live and
  couldn't be turned off): links a slot to a plug-in control by hand, like
  Live's Configure. A generated device has none; its slots are fixed. Checked by
  hand with a VST3 (Pro-Q 4) and an AU (AUDelay): map, remap, unmap, and the
  toggle off after a reload and a duplicate.
  - In map mode every knob gets `ignoreclick 1`, so a click anywhere in a cell
    reaches the `ubutton` behind it, which sends `knobclick <n>` to the code
    box. The click arms the knob's slot: a border (`knobarm<n>`, a hidden
    `panel`) shows around the cell and the name reads "Move a control".
  - A control moved in the plug-in's window is mapped to the armed slot, through
    the same `mapSlot` as the `map` op. `vst~` reports changes, not touches, so
    the control has to move. The mapping runs a tick later, since it reads the
    param back from `vst~`, which is mid-output.
  - The slot stays armed after a pick, so moving another control maps that one
    instead: a wrong pick is fixed without going back to the panel. Only the
    change that starts a gesture counts, the first after 300 ms of quiet in the
    window. So a control that moves several params maps the first, and the rest
    of a drag maps nothing. A preset change while a slot is armed still remaps
    it; the border is the only warning.
  - Never picked: changes while Live plays (a plug-in's own modulation), changes
    to a param a slot already drives, the wrapper's own reads and writes, and
    MIDI landing on the stand-in params.
  - A second click on the armed knob, arming another knob, switching knob pages,
    or turning the toggle off disarms. An armed knob on another page would have
    no border.
  - An armed, mapped knob shows a red X in its corner (`knobunmapx<n>`, a hidden
    comment under a `ubutton`, `knobunmap<n>`). Clicking it unmaps the slot,
    which stays armed. The dial's automation stays in Live and drives nothing
    until the slot is mapped again, so a slot that had some shows "Automation
    inactive" on its name line (and says why in its Info View text) until then.
    Only the panel says so: the `unmap` op's reply doesn't. Not saved: a
    reopened Set shows a plain unmapped slot. Arrangement automation is read
    from the dial's `automation_state` (0 while the track plays from Session);
    Max can't see a Session clip's envelope, so the wrapper asks the remote
    script (`/plugin-host/slot-automation`, over the same channel follow uses).
    Without the remote script, only arrangement automation is caught.
  - An armed knob shows a border, and "Move a control" while it is unmapped.
    There is no timeout and no Esc.
- **Name row**: the `pluginname` comment, between the buttons and the tabs. The
  wrapper names its Live device after the plug-in on load, so the row only shows
  a name that differs from the device's (the user renamed it), and hides itself
  (the box's `hidden`) otherwise. "No plug-in loaded" always shows. It is set
  after a load, a failed load, and once the Set's restore has run, from the same
  sources as `info`'s `plugin`, again when `vst~` reports a plug-in loaded (it
  can load after the row was set), and again when `this_device`'s `name`
  changes: the wrapper observes it with a `LiveAPI` callback, created like the
  transport observer once `live.thisdevice` says the device has loaded.
- **Tabs**: `knobpage`, one tab per page of 16 slots, each named for its first
  slot ("1", "17", … "113").
- **Info View**: every control carries a title and text for Live's Info View:
  `annotation_name` and `annotation` on the box, and for the parameter-enabled
  tabs and knobs also `parameter_annotation_name` and `parameter_info` in the
  saved `valueof` block (Max writes both). The text is static, except a knob's:
  mapped, the wrapper sets its `annotation` to the first sentence plus a "Mapped
  to: <param>" paragraph, since the name under the knob may be cut; unmapped, it
  puts the full text back.
- **Knobs**: 16 `live.dial`s (`knob1`–`knob16`) show one page of slots, picked
  by the tabs. Each has a `knoblabel` ("Slot 003") and a `knobname` (the mapped
  param, or "—"). A knob for an unmapped slot is greyed out (`active 0`), can't
  be turned (`ignoreclick 1`) and reads 0.
  - `active 0` alone leaves the knob turnable, and an inactive dial sends
    nothing, so it can't be turned back either. `ignoreclick 1` also hides the
    knob from the hover, so each cell has an invisible `ubutton` (`knobhelp<n>`)
    behind it with the same Info View text. It gets the hover over an unmapped
    knob and over the labels. A transparent `panel` shows no Info View text.
  - A name gets two lines. `live.comment` doesn't clip, so a third line would
    draw over the row below. It wraps at spaces only, and breaks a word wider
    than a line wherever the line fills. The wrapper works out the wrapping from
    a table of the font's character widths and cuts a longer name, ending it in
    "…".
  - **Gotcha:** a name set before the panel is first drawn (a Set opened with
    the wrapper's track not selected) makes `live.comment` widen itself to the
    name on one line, some time after the `set`, and it never wraps again:
    setting the same text does nothing. Restoring `presentation_rect` right
    after the `set`, or once 100 ms later, doesn't hold. So the wrapper
    remembers each name box's rect and checks the widths every second.
  - Knobs and tabs are Live parameters set to Hidden (`parameter_invisible` 2):
    Live neither stores nor automates them, they add no undo steps, and Live's
    parameter list stays Device On plus the slots. Without parameter mode,
    `live.tab` shows no tabs and `live.dial` ignores its range.
  - **When the panel is filled**: every time Live builds the device (Set load,
    track or device duplicate, the `.amxd` replaced under an open Set) the boxes
    start at the patch's defaults: "—" under greyed knobs, "No plug-in loaded".
    The wrapper fills the name row and the knobs once the Set's restore has run:
    as soon as the plug-in is seen holding its stored state, or 1.5 s after the
    device has loaded when there is nothing to wait for. After that the knobs
    are redrawn when the page or the mapping changes: on a tab press, a `map` or
    `unmap`, and the 2 s poll. A replaced `.amxd` is only reloaded when Live
    next becomes the front app; the old wrapper keeps running until then.
  - A knob shows `vst~`'s echo for its slot's param, so it follows automation,
    Producer Pal and the plug-in window alike. Echoes are ignored for 150 ms
    after a turn, so they don't pull the knob back mid-drag.
  - Turning a knob sends its value through `prepend knob <n>` to the code box,
    which sends it to the slot's dial (not `set`), so it reaches `vst~` through
    the slot's own path, like a native knob: it overrides the slot's automation
    and is an undo step. It also counts as an edit, saved to `vststate` 300 ms
    later, since the wrapper never pushes dials into the plug-in on load.
  - **Gotcha:** making a `live.dial` active sends the value it holds. On a page
    change that was the old page's value, which drove the new page's slots. The
    script remembers the value each knob holds (last set or last turned to) and
    ignores an output equal to it. Before activating a knob it sets the value
    itself, from a read of the param, or the slot's dial when the plug-in
    doesn't answer. It doesn't wait for the echo: two slots can drive one param,
    and an echo names only the param.

## Findings

### Loading and parameters

- **Names.** Models use Live's browser name ("Serum 2 FX"), but `vst~` loads a
  VST3 file (`Serum2`), and one file can hold several plug-ins (Serum 2 and
  Serum 2 FX; Repro-1 and Repro-5). Live's plug-in database maps one to the
  other (`plugins` joined to `plugin_modules`), so Producer Pal looks the name
  up there first. Unverified on Live 11 and 12.0–12.1, which keep these tables
  in the files database; a failure there is an error.
- **Formats.** A name installed in several formats loads as VST3, else AU, else
  VST2, chosen automatically (the order `browser-device-lookup.ts` uses for
  native devices). Several plug-ins of one name in the chosen format are
  refused, naming the vendors. The load request carries `format`
  (`VST3`/`AU`/`VST2`) and the `file` that format loads by, and the wrapper
  sends `plug_vst3 <bundle>`, `plug_au <AU name>` or `plug_vst <bundle>` (bundle
  names without the extension). `currentplug` then reads `C74_VST3:/Serum2`,
  `C74_AU:/Serum 2 FX` or `C74_VST:/Kaivo`, each with a number after it that
  varies and can be missing right after a load. Reads take the plug-in's
  `format` from this (`info`'s `loaded`), or from the file extension after a
  load by path. `plug_au "Apple: AUDelay"` (with the vendor) loads nothing, and
  a bundle holding two AUs needs nothing extra, because the name picks one.
  `subname` is VST3 only. Saving state works the same for all three.
- **VST2.** Live's plug-in database has VST2 rows (`device:vst:instr:…?n=Kaivo`,
  path `…/VST/Kaivo.vst`), so VST2 resolves like VST3. A VST2 _shell_ plug-in
  (several in one module, like Waves' WaveShell) is refused because none was on
  hand to test with, not because it is known to fail.
- **AU.** The database has no AU rows: Live asks macOS for AUs. Candidates are
  the AUs Live's browser lists, which honors Live's "Use Audio Units v2"
  setting; if the remote script can't answer, there are none. The browser
  doesn't say instrument or effect, so Producer Pal reads it from the bundles'
  `Contents/Info.plist` (`read-au-components.ts`, a small XML reader). Each
  `AudioComponents` entry has a `name` ("Xfer Records: Serum 2 FX": vendor, then
  the AU name) and a `type`: `aumu` is an instrument, `aufx` and `aumf` are
  effects, anything else (`aumi`, …) is refused. Folders:
  `/Library/Audio/Plug-Ins/Components`, the same under `~`, and
  `/System/Library/Components` (Apple's AUs, e.g. `CoreAudio.component`). A
  binary plist, or an AU with no matching entry, is "can't tell". Plists are
  read only when no VST3 matched. Bundles of other vendors share names, so the
  bundle is picked by vendor: the browser's vendor folder exactly, else the only
  vendor there is, else the one vendor matching it loosely (one name starts with
  the other at a word boundary: "Acme Audio" ~ "Acme"). Anything else is refused
  naming the bundles' vendors, never another vendor's bundle. Presets aren't
  supported (see [Presets](#presets)).
- **AUv3 can't be hosted.** `vst~` loads nothing for one, under any name
  (`plug_au "Audulus 4 FX"`, with the vendor, `C74_AU:/…`, the `juce_id`
  `AudioUnit:/aumf,adfx,ADLS`), even after `scan 2` and seconds of waiting,
  though Max's scan writes an `.auinfo` for it and Live loads it natively (Live
  12, Max 9.1.5). Cycling '74 says nothing either way. An AUv3 is an app
  extension, `<app>.app/Contents/PlugIns/<name>.appex`, listing its AUs under
  `NSExtension` → `NSExtensionAttributes` → `AudioComponents`. When no
  `.component` names the AU, the apps in `/Applications` and `~/Applications`
  are checked, and a match is refused as AUv3 instead of "can't tell". The one
  workaround found is a young third-party Max external
  (`Ars-Tools/Max-Ext-mc.auv3-` on GitHub, no releases); untried.
- **Loading.** The wrapper sends `unplug`, then `plug_vst3 <file>`,
  `plug_au <name>` or `plug_vst <file>`, then `subname <name>` when the VST3
  file holds several plug-ins. `subname` only matches in files that list their
  plug-ins in `Contents/Resources/moduleinfo.json` (Pro-Q 4 and Pianoteq 9
  don't), so it's skipped for single-plug-in files. The choice survives
  duplicate. Plug-ins in `~/Library/Audio/Plug-Ins/VST3` load too.
- **What `vst~` knows a plug-in by** depends on when Max last scanned. Max keeps
  one file per VST3 it has scanned (`Settings/VST3s/*.vst3info` in Max's
  preferences folder; `VSTs` for VST2), and `plug_vst3 <x>` only finds an `x`
  that has one. An older scan names them by file (`Diva(x64)`, `Serum2`) and
  `currentplug` reads `C74_VST3:/Serum2`, with an id only after a `subname`. A
  newer scan (Max 9.1; sending `vst~` `scan 1` runs one and replaces every older
  entry) names them by plug-in, as Live's browser does (`Diva`, `Serum 2`,
  `FilterscapeVA`), and `currentplug` always carries an id
  (`C74_VST3:/Serum 2 1335155447`). It doesn't list every plug-in of a shared
  file (`Serum 2` but not `Serum 2 FX`); `subname` picks the others. A plug-in
  Max hasn't scanned is in neither: on one Windows machine that was two VST3s
  and every VST2 in Live's custom VST folder, until a rescan found them all.
- **So the wrapper tries, in order:** the file's name (with the `subname` for a
  shared file); the plug-in's name; each other plug-in of the same file
  (`siblings`) with the plug-in as its `subname`, which must change what is
  loaded; then `plug <path>` with the file's full path. A load by path reads
  back as the bare file name (`Aalto_x64.dll`, `Pianoteq 9.vst3`) with no
  `C74_…:/` prefix, and `subname` does nothing after it. So a shared file is
  loaded as `plug <path> <id>`, which reads back as `Serum2.vst3 -472297922`; a
  wrong id loads nothing, and a name in place of the id is ignored. The id is
  the `plug_id` in Max's `.vst3info`: JUCE's hash (`hash * 31 + byte`, as a
  signed 32-bit int) of the plug-in's 16-byte class id, which Live's
  `dev_identifier` ends with. Each byte counts as signed, so 0x80 and up are
  negative. Windows hashes the bytes in COM order (the first three fields
  byte-swapped) and macOS as written; the wrapper is given both ids and tries
  both. `plug_vst` and `plug_vst3` take no path. Checked on Windows with both
  kinds of scan, though only with a class id of bytes below 0x80 (Serum 2); on
  macOS with one that has bytes above it (Repro-5). A load by path works even
  with Live's VST3 system folders switched off and the plug-in missing from
  Live's list (seen on macOS, Live 12.4.16, with a saved wrapper preset for
  Diva).
- **Coming back after a reload.** On Windows `vst~` doesn't bring the plug-in
  back from the stored state after a Set reload (it does after a duplicate), and
  nowhere can it bring back one loaded by path. So `vstname` also keeps the
  `format`, `path` and `sub` (and as `file` whatever name the load used), and
  when a state restore leaves nothing loaded the wrapper loads the plug-in again
  (name, then path and id, then bare path) and restores the state a tick later:
  restored in the same tick as the load, the state is lost. It never loads
  before the restore has had its chance. At a Set open on macOS it runs too (see
  the timeline below). A Set saved before `format` was stored is left alone.
- **A stored state names its plug-in, and the name can go stale.** The state
  holds what `vst~` knew the plug-in by when it was saved (`origin` and
  `pluginname`: `Serum 2 FX.vst3info` after a load by name, `Serum2.vst3` after
  one by path). Restoring a state makes `vst~` load that name first, and when it
  can't, it unloads the plug-in it has. Max rewrites its `.vst3info` records
  when Live starts, and with Live's custom VST3 folder on it points them into
  that folder, so a name that loaded when the Set was saved can fail on the next
  start. So a state restored into a loaded plug-in is given the names `vst~` has
  for that plug-in now, when both carry the same `pluginsaveduniqueid` (the
  `plug_id`). Two different plug-ins that both report id 0 (Nexus 5, VPS
  Avenger, Q4ntum) still count as the same one. That is left alone: treating 0
  as unknown would stop refreshing the stored name for the same plug-in on a Set
  reopen, the common case, and no id-0 plug-in was at hand to test a safer rule.
  When `vstname` has no `id` (only a load by path and id stores one), a reload
  by path uses the state's id, unless it is 0. If that loads nothing, it uses
  the bare path, which loads a shared file's first plug-in. The wrapper reloads
  once per stored state: if the restore unloads the plug-in again, loading it
  again only repeats that, several times a second.
- **Verify every load.** Loading by name goes wrong silently:
  `plug_vst3 "Serum 2 FX"` loads the AU, `plug_au Serum2` loads the VST3, a
  failed load keeps the old plug-in or loads nothing, and a wrong `subname`
  keeps the file's first one. So `currentplug` must start with the prefix of the
  format asked for (`C74_VST3:/`, `C74_AU:/` or `C74_VST:/`) then the file, then
  at most a numeric id; after a `subname` the id must be there (no id means the
  first plug-in stayed); and `isSynth` (`get -7`) must match the kind. If not,
  the wrapper unplugs and errors. `load` refuses an instrument in the Effect
  wrapper, and the reverse, before sending anything.
- `vst~` answers `params` and `get <n>` synchronously, so one request can list
  and read every parameter. Listing all of Serum 2 is well under a second.
- VST3 plug-ins expose a stand-in parameter for every MIDI CC, pitch bend and
  aftertouch: one unbroken block of 2080 (16 channels × 130) or, for
  FabFilter, 132. Names vary by vendor (`CC 1, CH 4`, `MIDI CC 0|0`,
  `CC107 Chan 16`, a bare `MIDI CC`), and real params can say "Pitch Bend" too,
  so `params` hides the longest run of MIDI-looking names, and only when it's at
  least 128 long. Checked on 11 plug-ins. Real counts after hiding: Colour Copy
  31, Pianoteq 9 217, Diva 282, Hive 341, Supermodal 384, Serum 2 543, Organteq
  2 560, Pro-Q 4 605, VCV Rack 2 1025, Zebra3 2194. Serum 2's AU has the same
  2080-param block and comes to 542. 50 more checked later: blocks of 130
  (MeldaProduction, Madrona Labs, Sugar Bytes) and 131 (Softube,
  `[MIDI CC 0 (ch 1)]`) are hidden too. Two blocks are missed and shown:
  sforzando (`Ch00 - ChanAft`, `Ch00 - PitchBend`, `Ch00 - CC000`…) and
  Chromaphone 3 (2080 params all named `Internal MIDI`, mid-list).
- `open` / `wclose` open and close the plug-in's own editor window.
- `valuemode 2` makes `get` return the value and the display text together.

### Setting by display text

`vst~` has no way to turn a 0–1 value into text without setting the param. So
`write` searches: it sets 129 evenly spaced values and reads the text each
shows. A sample whose text matches (ignoring case and spaces; or the text in
brackets, as in `[-17.9 dB]`) wins; `-inf` takes the sample showing it, or, when
none does, the sample with the lowest number, if the numbers only rise or only
fall (a pan `50L`…`50R` has no lowest end, so it goes unmatched; the result says
`floor`; a `dB` after it must be a unit the param shows). Otherwise, given a
number, it bisects between the two samples that bracket it, comparing the
leading number of the text (`kHz` scaled to Hz; `µs`, `s` and `min` to ms), and
keeps the closest. The number's minus can be a hyphen, U+2212 or an en dash, and
spaces can follow the sign (`- 6.0 dB`); Node reads displays and written values
the same way. An end that shows no number (`-inf dB`) brackets everything past
the number beside it. A number past every value a param shows is set to the
nearest end: a find says `outside`, and a write gives the `range` the param
shows (left out within half the last digit of that end's own text, which counts
as the end). A word at an end (`Max`) is past the numbers too: the write finds
the last number beside it and lists the word in `range.words`. An infinite end
isn't: `-80 dB` lies between `-inf dB` and `-60.0 dB`. No `range` is given when
the numbers aren't on one scale (`1/16`, `1 : 4`, `50L` and `50R`). One with a
unit, past a param whose every number is bare, is refused, naming the range:
`30%` on a 0.00–1.00 param means another scale. `number` is already in Hz or ms;
with `bare` (the text had no unit) it is in the unit the param showed before the
search, so the wrapper scales it by that (1000 for kHz or s, 0.001 for µs, 60000
for min) and answers with the `scale` it used. A number whose unit is a
different kind from every unit the param shows (`ms` on Hz, `%` on dB) is
refused, naming the units it shows. A sample that is a bare number or a note
fraction (`1/16`, `1/8T`, `1/4D`) is skipped, so `ms` on a param showing `1/16`
to `20 Hz` is refused as Hz. An unknown unit on either side isn't compared. A
ratio to 1 (`4:1`, `1.5 : 1`) comes with no `number`: the wrapper reads it from
the text and bisects only over displays that are ratios to 1, so a param showing
none (Hz, plain numbers, `1:1` to `1:10`) refuses it, and so does a wrapper from
before this. One past the last ratio is `outside`, with no `range`. `1:4` lands
only on a sample showing it. `sec`, `secs` and `second(s)` count as `s`, `mins`
and `minute(s)` as `min`, and `us` as `µs` with either mu (U+00B5 or U+03BC). If
nothing matches, it puts the param back and says what the param does show. One
request covers a whole `params` list. It resolves names exactly, then ignoring
case and padding; a name that matches more than one param is refused; two
entries reaching one param write the last. A plug-in can rename or reorder its
params at any time, so every request that takes a name (`write`, `set`, `find`,
`lookup`, `map`) lists the names again first, once, as a read does. The listing
is one `params` message; its own time wasn't measured, but listing and reading
all of Serum 2 is well under a second.

Every search sweeps the param. Checked by ear on Diva (VST3) under a held note,
setting the filter frequency, an oscillator's tune and the chorus mix: not
jarring or glitchy, at most a slight pitch glide. Other plug-ins are unchecked.

Keeping each param's samples, so only its first search sweeps, was built and
dropped: on Diva it sounded the same and a write took as long (about 0.2 s
either way). A plug-in can change what a param shows (a rate going from Hz to
1/16 when sync turns on), so kept samples have to be read again before they're
trusted, and a stale one sets a wrong value silently. Worth another look only if
a sweep is audible on some plug-in. Other ways to quiet it, none built:

- Never tried: for a number, skip the samples and bisect (7 to 10 moves). Text
  like `1/16` would still need the samples.
- Rejected: searching on a hidden second instance of the plug-in, the only
  silent way, since it doubles load time and memory; muting during the sweep,
  since a dropout is as bad as the blip; and a Skill line warning the model,
  which spends context and relies on the model.

### Params the plug-in names alike

Plug-ins repeat names across modules: two envelopes, each with an "Attack". The
wrapper gives every repeat a number, in the plug-in's own order: "Attack",
"Attack (2)", "Attack (3)", skipping a number whose name another param already
has, so every name is distinct. Reads list those names and writes, slots and the
panel's knobs match them, so each param can be reached by name. The first keeps
the plain name, so "Attack" means the first. An Audio Unit also puts its params
in groups ("ENV1"), which would make a better name, but `vst~` doesn't report
them. Reading them takes native code (a Node addon or a helper program), which
we decided not to ship, so numbered names are the design.

`lookup` answers which params a name reaches, matched as a write matches one.
Clip envelopes use it for a target that names a hosted param (`t3/d0/Cutoff`).

A param that acts when set (Arturia's "Next Preset" and "Select Preset") acts on
every value the search tries, and putting the value back doesn't undo it.
Nothing `vst~` reports marks such a param, and Pigments' still read 1 after a
press, so it can't be found by trying one value. So `write` and `find` take
`blocked`, the `blockedPluginParams` list from `settings.json` (default
`["preset"]`), and refuse a param whose name contains an entry before setting
anything. A wrapper from before 2.7.0 ignores the list.

`find` runs the same search for one param and a list of values, then puts the
param back where it was: it answers each value's 0–1 position and saves nothing.
Clip envelopes use it to turn a display value into the raw value a slot takes.
The param is sampled once however many values are asked. A number past every
value the param shows comes back flagged `outside`, with what the param shows at
0 and 1 (`low`, `high`). The search is short (well under half a second for a
param) and leaves a playing slot's automation alone, but the plug-in does sweep
the param while it runs. A plug-in can echo the sweep after the reply, so for
250 ms after a find, echoes aren't counted as window edits or slot writes: as an
edit, one would save the plug-in's defaults over a stored state it hasn't taken.
The overwrite was shown in the test rig only, and how late a find's echoes
arrive in Live wasn't measured, so 250 ms is a guess. A real window edit in that
time is caught only by the 2 s poll.

### Naming the plug-in

After a Set reload or duplicate, `vst~` restores the plug-in but the wrapper has
only its file, as `C74_VST3:/Serum2 -125317540` (the number, when there is one,
is a hash of the class UID, not stored in Live's plug-in database as such). The
name must come from somewhere the Set keeps. Tried and dropped: a Max `dict`
with `@embed 1` (the contents don't reach a duplicated device), and the Live
device's name (a user or `name` may rename it). Used: `vstname`, a stored-only
blob `pattr` like `vststate`, which holds `{name, file}` (and what a reload
needs) from the last load. The wrapper trusts the name only while the same file
is loaded, else it falls back to the bundle name. It still renames its Live
device to the plug-in's name on load, for display.

### Saving state

Live saves the plug-in's state in a hidden blob parameter, not through `vst~`.

- `vst~` has `parameter_enable 0` and `autosave 0`. With `parameter_enable 1`,
  every value sent to `vst~` is a Live undo step and `vst~` saves its own state
  in the Set, so Live's saved state lags: Serum 2 came back one change behind,
  and edits made outside the wrapper stayed out.
- The wrapper reads the state with `getvalueof()` on `vst~` itself: a dict (a
  `C74Snapshot`: plug-in id plus the plug-in's own state chunk, 5 KB for
  ColourCopy and Serum 2's factory programs), fresh on every read.
- **Never leave a `pattr` bound to `vst~`.** `vst~` announces every param
  change, and a bound `pattr` answers by re-reading the whole state (Serum 2's
  `getStateInformation` plus base64). With automation moving that ran hundreds
  of times a second and broke up the audio.
- Restoring needs a bound `pattr`: `setvalueof` on `vst~` returns 0 and loads
  nothing. So the wrapper keeps a spare unbound `pattr` (`vstrestore`), binds it
  with a `bindto vst` message, sends the state, deletes it and makes the next
  one. A `pattr` can't restore in the same call that creates it (with `@bindto`
  or a `bindto` message); one made earlier binds and restores at once. Unbinding
  with `bindto ""` crashed Live.
- `vststate` is a `pattr` with `parameter_enable 1`, type blob, "stored only"
  (`parameter_invisible 1`). It is not in `device.parameters` and can't be
  automated. Live saves it in the device's blob (a 2 MB value was saved) and
  restores it at load, on a duplicate, and on undo or redo.
- **Live cuts a restored string at 32,767 characters** (Live 12, Max 9.1.5).
  Most plug-in states are bigger (Vital's blob is 233 KB), so they came back
  cut: `vst~` loaded the plug-in (its id comes before the blob) and reset it to
  defaults. So `vststate` keeps the snapshot's blob as a list of 10,000-char
  `blobparts`, and the wrapper rebuilds it and restores it as a `dictionary`.
  `vststate` has no cord to `vst~`: `vst~` can't read the parts, and Live's
  restore through a cord reset the plug-in after the wrapper's. For 3 s after a
  restore the wrapper adopts state changes without writing them: Vital changes
  its state about a second later, and Cassette echoes late while still reporting
  its old state, which a write would save over the restored one.
- **What happens when Live builds the device** (measured on macOS, Live 12.4.16,
  with Serum 2, Diva, Pianoteq 9 and Pro-Q 4), from when the script starts:
  `loadbang()` at about 30 ms, with `vststate` still empty. Live fills
  `vststate` at 0.5 to 0.9 s (0.1 to 0.25 s on a duplicate) and the listener
  fires; `vst~` is still empty (its state reads as a short string, not an
  error), so that restore lands nothing. The plug-in appeared 0.75 to 0.9 s
  later (about 0.1 s on a duplicate) when this was first measured. Measured
  again on a cold Set open with Serum 2, the reload above loads it about 0.12 s
  after `vststate` fills, the restore is confirmed 20 ms later, and there is no
  second load. `vst~` has no "loaded" message, but a `MaxobjListener` on its
  `currentplug` attribute fires when a plug-in loads, and the wrapper restores a
  tick after that (once per stored state, in case a restore makes `vst~` swap
  plug-ins). `live.thisdevice` is no use here: it bangs when `vststate` is
  filled, before the plug-in exists. Nothing reports that a state was applied,
  so the read-back below stays. `vst~`'s own snapshots are no way around it: a
  forum report says they are lost on Set reload in Max for Live (not tested
  here).
- **A restore the plug-in ignores is caught.** Right after a restore, then every
  50 ms doubling (at least 3 times), the wrapper checks that the plug-in's blob
  equals the stored one (key order doesn't count; a VST2 without a chunk
  compares its whole snapshot). A write request that finds the stored state
  before its change confirms it too. If it doesn't within 3 s, the wrapper
  restores again, up to 3 tries waiting 3, 6 and 12 s. A plug-in whose state
  still reads as it did before the restore ignored it (Pianoteq 9 does, one load
  in two, when restored a tick after it loads): that is retried sooner, after
  250, 500 and 1000 ms, before the slow tries. A state that changed to something
  else may be the plug-in's own rewrite, so it waits the 3 s. No retry runs
  while a request is in flight, after an edit in the plug-in's window, after
  slot writes, or after a change only the poll sees (a preset from the plug-in's
  own browser, a sample load) 3 s or more after the last restore, any of which a
  restore would undo. That covers the second slow try (6 s): the first decides
  at 3 s unless Live delays it, and nothing retries after the third. A poll-seen
  change inside those 3 s is taken as the plug-in's own rewrite (Vital, Avenger)
  and still retried over, as is one made late in a try that no poll sees before
  the retry. The first poll after a restore only takes the state as seen (after
  an undo it is compared with the stored state, which the plug-in that ignored
  the restore differs from), and a change after slot writes isn't counted. Shown
  in the test rig only: no plug-in on the test machine ignores restores for
  seconds. If every try is ignored, no automatic save (poll, adopt) writes over
  `vststate` until the plug-in is seen holding it after all, Live restores again
  (reopen, duplicate, undo, redo), a plug-in is loaded, or an edit is saved.
  Before this, a poll wrote the plug-in's defaults over the saved state for
  good. The Max console names both snapshots' `pluginsaveduniqueid` and blob
  sizes. A plug-in that appears only after the tries ran out with none loaded
  (not seen in Live) is restored then, once no request is in flight and no
  window edit is pending, and checked anew; if it ignores that too, the stored
  state is kept as above. Once per stored state: a plug-in that ignored its
  restore while loaded (Nexus 5, VPS Avenger) isn't restored again when it
  reloads, and a restore that makes `vst~` swap plug-ins can't loop. A new
  restore check (the wrapper's own reload, say) cancels a late restore not yet
  run.
  - A debug `raw` that loads or swaps a plug-in (`plug`, `plug_vst3`, ...) ends
    a pending restore, so it isn't restored over.
  - While Live plays and slots wrote since the restore, ignored means no param
    moved except ones a slot wrote; then the quick retries run. Serum 2 ignores
    an undo's restore about half the time. A plug-in that takes restores late,
    with one that moves no other param, gets up to 3 needless restores. A
    param-less change in the plug-in's window during the quick tries can be
    restored over, as when stopped.
- **An edit is always saved**, even while a restore is unconfirmed or failed: a
  `load`, a `set`, a `write` with at least one param taken (read from the
  result: a plug-in can apply a write after the request's wait, and slots can
  move its state meanwhile), a `raw` that changed the state within the wait with
  no slot writing (it can be a read), or an edit in the plug-in's window or a
  knob turn whose last change came after the 3 s settle window. A window change
  to a param a slot drives counts unless it was playback starting: slots wrote
  after it and Live reported playing within 50 ms (Live sends the slots' first
  values just before it says so). A stopped change that matches a slot's dial
  reads as a slot write too, but never makes playback on its own, so a preset
  change is saved whatever order the plug-in reports its params in. A playback
  start's debounce is taken as saved only if it holds nothing but slots' params;
  a param no slot drives moving in it is an edit and is saved. An edit ends the
  check, even when the state doesn't show the edit yet, and posts "saving an
  edit over an unconfirmed restore". The check can't be trusted to block edits:
  Massive X reports its state one change late (likely the same cause as the late
  plug-ins in "Saving state"; not re-measured), so after a restore it reports
  the state from before it, exactly like a plug-in that ignored the restore, and
  blocking lost every edit until the Set was reopened. The cost: an edit to a
  plug-in that really ignored its restore saves its defaults plus the edit,
  which the user hears. Not an edit, so the stored state stays: a `write` with
  every param refused, a window "edit" whose last change came in the settle
  window (it can be the plug-in's echo of the restore), and the first slot
  values as playback starts, even if playback stops again within the debounce. A
  stopped turn of a mapped dial whose echo misses the dial (`speedlim` lag) is
  an edit too, and is saved over an unconfirmed or failed restore, as a window
  edit is. Serum 2, Diva, Pianoteq 9, Pro-Q 4, Hive, Zebra3, Atoms, Pro-L 2,
  Pro-C 3, Saturn 2 and Timeless 3 were probed for linked params moving when
  automation starts (one automated param, two starts each): none moved. A
  plug-in that does adds one undo step per start.
- **Nothing touches the Live API until it is up.** `live.thisdevice` says when:
  its bang reaches the code as `liveready`, which starts the observers and the
  adoption timer. A `LiveAPI` call made too early doesn't throw: `id` and `path`
  read `undefined`, `get` returns `0`, Max prints "Live API is not initialized",
  and an observer made then never fires. A timer can't wait it out. In a normal
  load a 1 s timer fired about 0.1 s after the API came up; when a slow load
  holds the thread just after the script starts, every timer set at load fires
  in one burst, before it. The observers were then dead and the panel said "No
  plug-in loaded" over a loaded plug-in (macOS, forced with a 3 s spin in the
  first timer tick).
  - A request can beat the bang: a new wrapper's `load` arrives about 0.2 s
    before it. A request whose `deviceId` matches the wrapper's own id shows the
    API is up, so it starts the wrapper too.
  - If the bang never comes (the script reloaded alone after an edit in Max), a
    check 5 s after load, then every second, starts the wrapper once the API
    answers. Without adoption nothing is saved.
- Nothing writes before the Set's first restore has had its chance
  (`adoptStored`): Live can restore `vststate` before the listener is up.
  `adoptStored` runs a tick after the plug-in is seen holding the stored state,
  with a 1.5 s timer as the fallback for a wrapper with nothing stored or no
  plug-in. The timer starts when the device has loaded, not when the script
  does. Only a load or a request on a wrapper with nothing stored writes then,
  and the stored state isn't restored over it. A write request (`set`, `write`,
  `raw`) then, or an edit request to a loaded plug-in that a restore hasn't
  reached yet (it waits a tick for a restorer), answers `stateError`, as does
  one whose save to `vststate` fails. create-device and update-device pass it
  on: `set, but <stateError>` on each param that was set,
  `loaded, but <stateError>` on a created device.
  - Not "the blob moved off its defaults": the plug-in's echo of the restore or
    a settle-window edit moves it too, so an ignored restore would pass.
  - Not "`pluginsaveduniqueid` matches": it names the plug-in, so the defaults
    carry it too, and every edit after a restore kept it (which blocked every
    save). Nexus 5, VPS Avenger and VPS Q4ntum Sets that lost their state had it
    stored as 0, likely because VST3 and AU have no 32-bit id (unconfirmed).
  - Sampled from the restore call on, not read once later: Vital rewrites its
    blob about a second after a restore, and slots playing during an undo or a
    duplicate change it within 20 ms.
  - The guard starts before the restore, even one waiting a tick for a spare
    `pattr`: a save in that tick wrote over the state Live had just stored.
  - A change to `vststate` is skipped as the wrapper's own only when it equals
    the state the wrapper last wrote, not when it equals `lastSaved`: after an
    undo the plug-in can hold B while `lastSaved` is still A, so a redo of A
    went unrestored and the next edit wrote B over A.
  - The cost: a plug-in that takes a restore but never reports the stored blob
    exactly (say, after a plug-in update changed how it saves) is treated as one
    that ignored it, so its changes are saved only by an edit. So is a change
    that only the poll sees (a program change in the window) while the restore
    is unconfirmed: seen 3 s or more into the second slow try, it stops the
    retries but isn't saved.
- With that, Vital, Pigments, Sumu and Efx FRAGMENTS keep a write through a
  track duplicate and a reopen every time (Microtonic too, through a duplicate;
  its reopen is untested). Before, all lost it on reopen. Cassette keeps it most
  times; Serum 2 lost one write on both the copy and the reopen, so that write
  was likely never saved (seen once before this fix too). Lost every time, by
  the plug-in: Generate's and RANDOM's state never holds the value (it hashes
  the same whatever the setting), and DrumComputer and ShaperBox 3 ignore a
  restored state. Falcon wasn't traced. Serum 2 FX's "FX Main Param 1" reads 0
  after a duplicate or a reopen while its other params are kept (macOS and
  Windows); likely the plug-in doesn't store it with the FX slot empty, not
  proven.
- **Not tested**: whether a restore retry reloads samples or is audible on
  Kontakt and other sample players, undo and redo on Windows, and a big Set. A
  plug-in whose state never matches gets the extra restores on every Set load,
  duplicate, undo and redo. If that proves costly, the options are to retry less
  when the plug-in is loaded and only reports a different state, or to remember
  per plug-in that it never matches.
- 19 more keep a write through a duplicate made right after the call: Diva,
  Hive, Zebra3, Bazille, Repro-1, Tekno, BA-1, Grainferno, Pro-C 3, Pro-L 2,
  Filterverse, Spaced Out, Transit 2, Gatekeeper, Smooth Operator Pro (and, on
  an older wrapper, Supermodal, Twangstrom, Pro-R 2, Saturn 2, Timeless 3,
  Pro-MB, ColourCopy, Satin, Presswerk, Parallel Aggressor, HyperWarp, Comet).
  SWAM Violin 3, Comeback Kid, Super VHS and Crystalline lost it before the
  late-plug-in rule below: their state shows a write late, not never.
- **Late plug-ins** (SWAM Violin 3, Comeback Kid, Super VHS, Crystalline; Live
  12.4.16, macOS): the state `getvalueof()` returns shows a write well after the
  param does. Measured:
  - The first read after the write is old, and every later read stays old until
    the plug-in announces another param change. Reading early is what sticks it,
    so the 2 s poll never fixes it.
  - SWAM, by the delay before the first read: 20 ms was old 4 of 4 times, 60 ms
    3 of 4, 120 ms 2 of 4, 200 ms 1 of 4, 300 ms or more 0 of 16. SWAM's state
    also holds a timestamp, so the old read reads as changed at once.
  - Super VHS, Crystalline, Comeback Kid: 5 ms reads never showed the change;
    one read 1.5 s after it did.
  - SWAM also sometimes showed the change inside the 250 ms early window (once
    in four learning tries); the others never did. The fast path's wait ends on
    the first differing read, which for SWAM can be only the timestamp, so a
    write learned "normal" then was lost.
  - Sending the same value again, a couple of seconds later, refreshed SWAM and
    Super VHS (right after the write it didn't refresh SWAM).
  - With the first redesign the first write was kept by Super VHS, Crystalline,
    Comeback Kid, SWAM and Serum 2. Serum 2 learned normal 3 of 3 (the early
    read arrived 4-5 ms after the nudge); Super VHS, Crystalline and Comeback
    Kid learned late (no early read in time).
  - SWAM, 8 fresh instances, one learning write each, with a 25 ms rule: 5 late,
    2 unknown (a quick early read that matched neither state: its timestamp
    only), 1 normal with a quick early read. So SWAM sometimes shows a fresh
    state within 25 ms, and no threshold separates it from Serum 2. (In a test
    rig, not measured: a plug-in late by 15 ms with scheduler jitter was learned
    normal for good.)
  - With the two-verdict rule, in Live, write then duplicate at once and compare
    the copy: 46 writes, none lost (SWAM Violin 3 on 5 instances x 6 writes,
    Super VHS, Crystalline and Comeback Kid x 4 each, Serum 2 on 2 instances x
    5).
  - With the round-5 build, 79 write-then-duplicate checks (single and two-param
    writes; SWAM Violin 3, Super VHS, Crystalline, Comeback Kid, Serum 2): none
    lost. But Serum 2 never became normal: four learning writes (about 3.1 s
    each), then 1.6 s for good. Trace: the first verdict was normal with state
    length 4605 and an empty noise zone (S and F identical), the next normal
    with length 4607, and "another length starts over" reset the count. Serum
    2's state changes length with the values in it.
  - Whether `vst~` or the plug-in holds the old state is unknown.

  The rule (`slowWait`, `fastWait` in `wrapper.js`): each loaded plug-in is not
  known yet, late, or normal. Correctness never depends on learning:
  - Not known and late are the same: after `set`, `write` or `raw` there is no
    read for 1.5 s (`LATE_READ_MS`) after the write, then one read, then the
    save. About 1.5 s plus the write's own time per call. A call replies only
    after the save, so a duplicate made right after it keeps the value, and it
    is one save, so one undo step.
  - A `write` that moved a param but finds the state still the old one at 1.5 s
    sends its values again and waits once more (once, not a loop). It sends the
    old value, then the new one, not the new one twice: the same value again
    doesn't refresh every plug-in's stuck state (in a rig model of one, 62 of
    2250 fuzz runs lost the write), a real change does. Only for a param with
    more than 2 distinct displays; a toggle, a trigger or a param of unknown
    steps gets the plain resend, so a trigger can't fire again. "Still the old
    one" ignores the plug-in's noise zone (below) once one is known, so a
    timestamp doesn't hide it. `set` doesn't retry (it times out after 3 s). The
    nudge's last read (F) gets the same retry.
  - A call that sent nothing (every entry refused, a `set` with no params, a
    `raw` that sends nothing) waits as before, not 1.5 s.
  - A `write` can learn. When the state shows the write, a param really moved,
    it isn't driven by a slot, has more than 2 distinct displays (not a toggle
    or trigger), and Live isn't playing with a slot mapped: it nudges the last
    param the request sent, if that one qualifies (else no learning in this
    call: nudging an earlier one would send it again after a later one it may
    reset, leaving that one out of place). A call that retried learns nothing.
    The nudge sends its old value, reads early (E), sends the new value again,
    waits 1.5 s and reads (F), which is what is saved. Where the fresh state (S)
    and F differ is noise (a timestamp or counter), widened to whole numbers and
    4 places either side. E equal to S outside the noise: late. E equal to the
    state from before the write outside it: normal, but only if E arrived within
    25 ms of the nudge (`NORMAL_WITHIN_MS`); a fresh E that came later is late.
    Anything else, or a state that changes length or in more than 64 places: a
    doubt. A late verdict settles late. A normal verdict leaves the plug-in
    unknown with a count; two in a row, from two writes, make it normal; a doubt
    (or a state of another length) starts the count again. Four tries per loaded
    plug-in (`LEARN_TRIES`), then it stays slow. A learning write takes about
    3.3 s and briefly sets one param back to its old value; a normal plug-in
    needs two of them.
  - A plug-in whose verdicts show no noise (S and F identical, as Serum 2) is
    "clean": length doesn't matter for it, and neither does a change of length
    between verdicts or on the fast path. Its fast wait ends when the state
    differs from `before` at all (any length) and reads the same on two polls in
    a row, and the retry compares states exactly. The first verdict that shows
    noise switches it to the positional rules below and starts its count over.
  - For a plug-in with noise, the noise zone and state length of the verdicts
    are kept. A normal plug-in's write waits as before (5 ms polls, at most 250
    ms) but is over only when the state differs from `before` outside the zone
    on two polls in a row, to the same state: a timestamp alone doesn't end it,
    and neither does one poll that caught noise the zone missed. If that hasn't
    happened by the cap and the write moved a param (not slot driven), or the
    state is no longer the learned length, the plug-in goes back to unknown
    (keeping the tries it used, count cleared) and the same call carries on with
    the slow path (no read until 1.5 s after the write, then the read and
    retry), so the write is still saved right and replied once. Unknown, not
    late for good: a plug-in that ignores or quantizes away one write isn't slow
    forever, and a really late one is safe as unknown and learned late by the
    next nudge. A write that moved nothing (no-op, all clamped) saves at the cap
    and isn't demoted; for this, "moved" is by what the param shows before and
    after when the write knows both (a stepped param rewritten to its own step
    shows the same), else by its raw value. With no state from before, it saves
    at the cap. A demoted call keeps its own request's number, so it never
    counts another request's param as its own. A swap or restore during the wait
    ends it without demoting or sending anything.
  - Costs: unknown or late about 1.5 s plus the write; a learning write about
    3.3 s (up to about 5 s if its last read is still the old state); a demoted
    or retried write up to about 3 s. A plug-in that needs more than 25 ms stays
    slow. A plug-in that shows a write after more than about 1.5 s after a real
    change can still lose it: the retry only waits that long again. Each hosted
    target in a multi-target call pays its own wait, so a call over many
    unlearned devices can run out of time and report the rest as not set.
  - Nothing is sent to another plug-in, over a restore (`replaceCount`), or to a
    param another request wrote since (`lastWriter`). A restore or undo landing
    mid-wait is answered as it is for any request: it saves what the plug-in
    holds. A second request arriving mid-wait runs at once, as always.
  - The mark belongs to the loaded plug-in and the device's script: another
    plug-in loaded starts over, and a duplicate or reopened Set learns again.
  - The wrapper stays `busy` all that time: window edits meanwhile are ignored
    (the poll saves what shows), the poll and restore retries wait, and slot
    writes aren't noted. Nothing else may read the state either, or the read
    sticks (`holding`): the window-edit flush, the restore check's samples, the
    generated devices' follow check, and a stop-of-playback save wait.
  - A window edit on a plug-in learned late is saved 1.5 s after the last
    change, not 300 ms. Plug-ins not known and normal ones keep 300 ms, and the
    2 s poll reads whenever it runs, so an edit in the window of a plug-in not
    learned late can still be lost.

- **Atoms drops every restore under `vst~`, so the wrapper sets its params
  back.** Probed on Live 12.4.16, macOS, VST3 (the only format it ships in):
  - The stored state is right: its `IComponent` XML holds the written values.
  - Atoms takes the restore, and a read in the same tick shows the stored state.
    Within 20 ms it is back on its factory preset's values, whatever it held
    before. So the restore check confirms it and never logs "restore ignored".
  - Restoring again, or twice in a row, ends the same way. Removing the state's
    `PRESET_NAME`, a program change (`int N`), and `disable` or `bypass` on
    `vst~` change nothing.
  - Loaded natively, Atoms keeps a written value across a track duplicate. So
    this is Atoms under `vst~`, not Atoms alone. Why is not known: the host
    calls can't be traced from here.
  - The fix (`watchRevert` in `wrapper.js`): when a restore lands in the call,
    every param is read in that tick, and 100 ms later the ones that moved are
    set back. It runs for any plug-in, behind two gates:
    - Some param moved in the call. A plug-in whose params follow a restore a
      moment later would otherwise have its old values written over the new.
    - The state changed in those 100 ms. Unchanged, nothing was dropped.
  - A param whose slot wrote to it since the read is not set back: automation or
    a dial moved it. Every other param still is, during playback too.
  - A plug-in that settles part of a restore late would have its late params set
    back to half-applied values. Looked for, not found: Diva and Atoms apply
    restores in the call.
  - Measured: a track copy, a copy of that copy, a deleted track brought back by
    undo, and a saved Set reopened all matched the original on all 69 params.
    Atoms moves 5 to 11 params back each time, not only the written ones.
  - A track copy adds no undo step of its own, even after a param write: one
    undo takes back the copy.
  - Other plug-ins: Diva moves its params in the call and keeps its state, so
    nothing is written. Serum 2 ignores an undo's restore in the call about as
    often as it takes it (stopped: the first restore ignored and the 250 ms
    retry taken; a later undo taken in the call), so it is sometimes watched.
    When it holds its state, nothing is written. Reading every param is cheap
    (Diva's 282 in 2 to 14 ms; Atoms' 69 took up to 219 ms once while its track
    was loading).
  - It sets params back and nothing else a restore carries.
- Writing `vststate` is one undo step, whatever the size. The wrapper writes it
  only when the state changed, by comparing state strings:
  - at the end of each request that can change the plug-in, before it replies,
    so the tool call's own undo step covers it. Reads (`info`, `params`,
    `slots`) never write: that would add an undo step and mark the Set changed
    (one `ppal-update-device` call is 1 step, unless it moves a slot's dial: see
    Automation)
  - (`set`, `write` and `raw` first wait for the state to change, for at most
    250 ms: most plug-ins apply a written value 1–5 ms after the request, but
    Aalto's VST2 takes about 115 ms on Live 13. Saving sooner found nothing new
    and left the write to the poll, so a duplicate made just after the call lost
    it. If the state can't be read before the write, a loaded plug-in waits the
    full 250 ms.)
  - (`load` first waits until two reads of the state, 250 ms apart, agree, for
    at most 3 s: a fresh u-he plug-in's state changes once just after loading,
    which would leave a second write outside the call's undo step. That adds
    about 0.3 s to loading Diva, Hive and ColourCopy, and nothing for Serum 2 or
    Pro-Q 4.)
  - 300 ms after the last edit in the plug-in's own window, so a drag is one
    step and a quick save still catches it
  - when playback stops, if edits are still pending
  - every 2 s (while playing too) when the state differs, which catches changes
    that send no parameter change, such as a program change
  - not when slots moved the plug-in: the poll adopts that state without writing
    (see Automation)
- **Gotcha:** Live saves only what was last written to `vststate`, never the
  live plug-in state, and a duplicate or a same-file hotswap restores from it
  too. A state change not written yet is lost.
- Undoing a write restores the old value into the plug-in (redo does too). The
  wrapper must not write that restored state back, which would drop the redo: it
  skips a state that equals what `vststate` already holds.
- A write that fails doesn't fail the request: the reply carries `stateError`
  and the poll retries.
- A new wrapper has an empty `vststate`, so nothing is restored over a plug-in
  loaded right after it. It writes nothing until a plug-in is loaded. The first
  poll after a load adopts what's stored instead of writing it back.
- Changes made through the wrapper are no longer undone one parameter at a time:
  Live's undo covers the blob, so one undo puts back the whole previous state.

### Taking over a native plug-in's state

**Not supported: no tool wraps a native plug-in or unwraps a hosted one.** The
saved Set's state (below) silently drops edits made since the last save, and
nothing can tell when it would. A `force` option would lose the state anyway,
which is no better than removing the native plug-in and adding a hosted one.
Unwrapping fails the other way: the Live API can't set a native plug-in's state.

The Live API can't read a natively loaded plug-in's state, but the saved Set
can: `live_set file_path` gives the `.als` (gzipped XML), which stores each
plug-in's state as hex. Probed on Live 12.4 by loading that state into a wrapper
with `vst~`'s `read <path>`:

| Format | In the `.als`                                      | What `read` takes                      | Result |
| ------ | -------------------------------------------------- | -------------------------------------- | ------ |
| VST3   | `Vst3Preset`: `ProcessorState`, `ControllerState`  | JUCE's preset file (below)             | works  |
| VST2   | `VstPreset` `Buffer`: the chunk (`Type` is `FPCh`) | a standard big-endian `.fxp` around it | works  |
| AU     | `AuPreset` `Buffer`: an `.aupreset` plist          | nothing found                          | fails  |

- JUCE's file: `VC2!`, a uint32 LE length, then
  `<VST3PluginState><IComponent>…</IComponent><IEditController>…</IEditController></VST3PluginState>`.
  Each state is JUCE base64: `<byte count>.`, then 6-bit groups taken low bit
  first, alphabet `.A-Za-z0-9+`. A Steinberg `.vstpreset` of the same state is
  ignored without an error.
- AU: `read` with the file's path or its preset name changed nothing, and
  `write` made no file. AU user presets go in
  `~/Library/Audio/Presets/<maker>/<plug-in>/`, which was root-owned on the
  probe machine, so the by-name test proves nothing. Putting the `.aupreset`
  into the `C74Snapshot` works (see [Presets](#presets)).
- Only the last save carries over: edits since then are lost, and a Set never
  saved has nothing. No way found to tell whether the Set has unsaved changes.
- The device has to be found in the XML by track and device position, which is
  wrong if devices moved since the save.
- Configured params (at most 128) can be read through the Live API and set on
  the wrapper: a partial fallback.

### Presets

Use `presetSearch` on read-device and the returned `preset` on update-device.
The [user guide](../../docs/guide/plugins.md#audition-presets) lists formats.
Both operations address an existing wrapper. They leave the track, wrapper id
and automation lanes in place.

- **Catalogs.** Node indexes the installed files for five minutes. The file
  version, bank and patch identity determine the id. Node rechecks the file
  before writes and when preparing state. Only a validated id can open a preset.
  On recall the wrapper gives V8 a fresh snapshot. A named Max Dict carries the
  JUCE blob to Node and back, outside the tool result. Node edits the AU
  ClassInfo field or Serum 2 VST3 state. The wrapper checks the plug-in name and
  reload counter again, restores the blob, waits for the plug-in to settle and
  saves it. A plug-in can rewrite the bytes it accepts. Audition the result.
- **Factory programs.** Without a catalog, both wrappers read `pgmnames` on
  outlet 5, keep the original one-based positions and verify the name at the
  chosen position before sending the program number. Sylenth1 VST3 exposes 512
  slots. Some plug-ins return only numbered placeholders. An unchanged snapshot
  cannot distinguish an ignored command from the current program. A changed
  snapshot does not confirm the active program number.
- **Other file formats** (Live 12 and Max 9 probes):
  - VST2: `read` takes an `.fxp`; `write` makes one.
  - VST3: `write` makes JUCE's `VC2!` file (`.vst3preset`, see above) and `read`
    takes it back. A Steinberg `.vstpreset` is ignored, but its `Comp` and
    `Cont` chunks are the `IComponent` and `IEditController` states: put them in
    a `VC2!` file and `read` loads it. Live listed and loaded a `.vstpreset`
    built that way.
  - AU: `read` ignores an `.aupreset`. An AU's `C74Snapshot` blob is its
    `ClassInfo` plist (JUCE base64), the same dict an `.aupreset` holds, so
    swapping a preset's plist (XML or binary) into the blob and restoring the
    snapshot loads it. The first restore on a freshly added wrapper was dropped;
    later ones all worked. Cause unknown.

### Audio, MIDI and latency

- Audio passes through in stereo. `plugin~`/`plugout~` arguments are channel
  numbers, not a count: `plugout~ 2` outputs only the right channel. Use them
  with no arguments.
- Only one stereo pair each way: the wrappers use `vst~ 2 2`. A multi-output
  instrument (Organteq 2 has 8 outputs) sends Live only its first two, and an
  effect gets no sidechain input.
- `midiparse`'s last outlet emits every MIDI message as `midievent b1 b2 b3`,
  which `vst~` takes directly. Notes, CC, pitch bend and aftertouch all arrive:
  Live's CC Control in front of a wrapper set Serum 2's Mod Wheel, Pitch Bend
  and the aftertouch stand-in to exactly what it sent. (Serum 2 takes CC1 and
  bend on its own params at the end of the list, not the stand-ins.)
- Live compensates for the latency a device declares in its patcher `latency`
  attribute, and `this.patcher.setattr("latency", n)` changes it at runtime. The
  attribute resets on reload and plug-ins can change latency, so the wrapper
  polls `get -10` each second and updates it. Pro-Q 4 switching from zero
  latency to natural and linear phase moved Live's `latency_in_samples` 0 → 320
  → 5120 samples within a second each, and a duplicated copy came back at 5120.
  A null test agrees: one loop through hosted Pro-Q 4, the same loop
  phase-inverted on another track, and Main's meter read exactly 0 in all three
  modes, switched while playing (0.72 with the inverted track muted).

### Automation

Plug-in params aren't Live parameters, so the wrapper carries a fixed set of
`live.dial`s, 0–1, that Live can automate. Each dial is a slot that can drive
one plug-in param. There are 128: a dial, a `speedlim`, a `prepend` and three
cords per slot in the patcher, and `SLOT_COUNT` in the code box. Change both
together.

- **Names are fixed and zero-padded**: "Slot 001" to "Slot 128" (two digits
  under 100 slots). Live reads a device's parameter list once, about 90 ms after
  load, before the plug-in is restored, so the dials can't be named for it. Live
  sorts the names as text, so unpadded ones would list as 1, 10, 11, … 2.
- **Live matches automation to parameters by name** across reloads, so a slot
  keeps its automation whatever it drives.
- **The mapping** is `vstslots`, a stored-only blob like `vststate`: JSON
  `{"<slot>": {index, name, file}}`, where `file` is the plug-in file the entry
  was made for. Entries for another file are ignored, and dropped the next time
  the mapping is saved. A Set reload that loads the plug-in by path reads as the
  bundle's file name (`Serum2`, `Diva(x64)`), not the name the slots were mapped
  under (`Serum 2`, `Diva`), so entries with `vstname`'s `file` count too when
  the wrapper picked it by id, or by the bare path of a file stored without a
  `sub`, unless the stored state has another plug-in's id (0 says nothing). When
  it may be another plug-in, those entries aren't used but stay stored, except
  that mapping slot N replaces the stored slot N for good (there is one entry
  per slot number). That holds only while the two names differ: entries under
  the file name the loaded plug-in reads as are used whichever plug-in it is, so
  mapping or unmapping one replaces or erases it. A `load` drops all this. A
  save gives entries the `file` the next reload tries first. `ppal-plugin-host`
  has `map`, `unmap` and `slots` (which also gives the slot count). The panel's
  knobs show it (see Device panel).
- **Running**: each dial goes through its `speedlim 20`, its `prepend` and one
  shared `route ignore` straight to `vst~`, never through the code box, so
  automation doesn't wait on the script. The script sets each `prepend` to its
  param's index, or `ignore` when the slot drives nothing. Live still delivers
  most automation values on its main thread.
- **Thinning**: Live sends a moving slot about 670 values a second (one per
  audio block). `speedlim` passes at most one per 20 ms and holds the latest for
  the end of the interval, so a move's last value always arrives. On Serum 2, 3
  wrappers with 8 moving params each went from 110% to 95% of a core (10 ms:
  100%), and sweeps still sounded smooth. What 20 ms costs: a jump after a hold
  still lands on time, continuous moves arrive about 10 ms late, and a spike
  shorter than 20 ms is stretched to 20 ms, not lost. That's from bouncing
  native and wrapped Serum 2 with the same spiky Filter 1 Freq automation and
  comparing spectrograms. No difference was audible.
- **Slot writes or edits**: the script learns of slot writes from `vst~`'s echo.
  While Live plays, an echo for a param a slot drives counts as a slot write, so
  an edit to that param in the plug-in's window during playback is saved only by
  the next real save. While stopped, automation can't move, so the same echo
  counts as an edit, except for 1 s after a stop (`speedlim` can still send a
  held value) and at playback start. Live sends a slot's first values about 20
  ms before it reports that playback started, and `is_playing` still reads 0
  then. So a stopped echo that matches the slot's dial is a slot write (a window
  edit moves the dial only later, when followed), and one that doesn't (a ramp
  already moved on) is adopted without saving if slot writes follow and Live
  reports playing (see "An edit is always saved"). Edge: a flat envelope on a
  stepped param, whose value doesn't match the dial, can add one undo step at
  playback start.
- **Slots follow the plug-in window**, so Live's lanes and Push don't show a
  stale value. Once the plug-in's echoes of slotted params have been quiet as
  long as an edit waits to be saved (300 ms; 1.5 s for a late plug-in), the
  wrapper saves the state and sets each dial that differs, in one undo step,
  through the remote script (Live API if it doesn't answer). The design is the
  generated devices' (`generated-plugin-devices.md`).
  - Such an edit is two undo steps, the state then the dials. The first undo
    puts the dials back and the plug-in follows them.
  - A shorter wait adds steps: at 50 ms, a drag with 0.4 s pauses followed 4
    times. Matched to the save, a drag makes twice the steps it did unfollowed.
  - A dial with automation is skipped: setting it overrides the automation. No
    follow while playing, for 1 s after a stop, or 3 s after a restore, since
    those echoes are automation or the restore. A window edit then leaves its
    dial behind until the param's next stopped edit.
  - Plug-in and dial can disagree for one step of undo/redo: redoing the state
    step puts the plug-in ahead of its dials until their step is redone, and a
    restored state can be older than a dial-only undo made since (probed on
    Diva: after undoing a preset load, the plug-in sat at a value the dial had
    left).
- **After load**: the restored plug-in state wins. The wrapper doesn't send the
  dials' values to the plug-in. It once did, and that reverted later window
  edits and writes, because nothing kept the dials current then. An automated
  param catches up when its automation next moves.
- **Considered, deferred: dials own their params.** An edit that moves only
  slotted params would set the dials and skip the state save, one undo step
  instead of two, and every restore (load, duplicate, undo, redo) would push the
  dials into the plug-in after it, which also ends the one-step disagreements
  above. Now that slots follow, a dial is stale only after an edit during
  playback or to an automated param. Deferred because it flips the rule above
  and lives inside the restore check, the wrapper's most fragile code: the push
  must add no undo step, keep redo, and not read as a plug-in ignoring its
  restore. A preset load stays two steps either way: its other changes need the
  state save.
- **`map`** sets the dial to the param's current value, so dial and plug-in
  agree. It leaves the dial alone when the slot already drives that param (it
  changes nothing and saves nothing) or when the dial has arrangement automation
  (`automation_state` not 0 on its `DeviceParameter`), since setting a dial from
  the wrapper overrides playing automation, as touching an automated knob does.
  The reply says whether it did (`dialSet`). The dial is found through a cached
  name → index list (indexes only, rebuilt once on a name mismatch). On Serum 2,
  a map of slot 128 went from about 430 ms to 37 ms and slot 1 stayed at 37 ms;
  the first map after load pays one scan of about 0.4 s.
- **Undo**: the plug-in's state changes while slots write, but a state written
  to `vststate` is an undo step, and a moving envelope writes its slot hundreds
  of times a second. So a read request, or the poll, that finds the state
  changed only because slots wrote since the last save takes it as saved without
  writing it. The poll checks that once Live has stopped: it compares every
  param no slot drives with its value in the last saved state, and saves if one
  differs (a preset picked in the plug-in window, which sends no param change).
  While Live plays it leaves the change alone, so automation of any length costs
  no reads, and the first poll after the stop compares against the values from
  before playback. The baseline is read by the poll that finds the state
  unchanged, once per state, only with slots mapped and never while a restore is
  unconfirmed or settling (a late plug-in's params can move before its state);
  reading Diva's 282 params takes 2-14 ms. With none, the change is taken as
  saved. The compare's own read becomes the next baseline, and a playback start
  carries the baseline over to the state it adopts, since only slots' params
  changed. A param slots changed since the baseline is skipped even if its slot
  has been unmapped since (Live's undo of a map). No read after a failed
  restore, where the poll never writes. Serum 2, Diva, Pianoteq 9, Hive, Zebra3,
  Atoms, Pro-C 3, Pro-L 2, Pro-Q 4, Saturn 2, Timeless 3, Pro-MB, Pro-G, Pro-R
  2, ValhallaSupermassive, Satin and Presswerk were probed at rest and with
  audio running: none has a param that moves on its own. One that did would add
  a write after each automated playback. Stand-in params for MIDI don't count as
  edits either: Live's All Notes Off lands there when playback starts and stops.
  Gap: a change made around slot writes that moves only slots' params, or no
  param at all (a sample or wavetable load), is saved only by the next real
  save. Setting the dial in `map` is one extra undo step.
- **How the tools use slots**: `ppal-update-clip` takes a hosted param as an
  `envelopes` target spelled as the wrapper's device path plus the param's `h`
  id (`t3/d0/h206`; a rack-nested wrapper is `t3/d0/c1/d0/h206`). The wrapper
  must be on the clip's own track. The tool picks the slot: the one already
  driving that param; else the lowest unmapped slot with no arrangement
  automation; else a mapped slot that has lost its automation everywhere (its
  `automation_state` is 0 and no session clip on the track holds an envelope for
  it), which it remaps. A slot with automation is never remapped. If none
  qualifies the line is skipped. Reclaiming is off while the track plays from
  Session, since `automation_state` reads 0 there whatever the lane holds. It
  maps with `map`, then writes the envelope to the slot's Live parameter (found
  by name) like any parameter id. A wrapper still loading (`map` refuses until
  the plug-in holds its stored state, at most about 1.5 s after a Set opens or a
  track is duplicated) skips the line with a "try again" detail. Clearing a
  hosted target clears its slot's envelope, and does nothing when no slot drives
  the param. Slots are asked about once per call per wrapper.
- **Writes**: `ppal-update-device` writes a hosted param to the plug-in, then
  moves the dial of every slot that drives it (`moveSlotDials`), so Live
  overrides the slot's automation as for a native param. A write to the plug-in
  alone left the dial alone, and the automation took the value back at its next
  move (a flat envelope sends no moves, so it held).
  - The plug-in is written first, so the read-back is right at once; the dial
    then sends the same value through its `speedlim`, which also replaces any
    automation value the limiter still held.
  - **A write that moves a dial is two undo steps**: the save, then the dial.
    Live never merges the blob write with the dial change, whether the dial is
    set through the API or by a message. So "one `ppal-update-device` call is 1
    step" (see Saving state) holds only when no dial moves. Undo takes the dial
    back in the second step. The API is used rather than a message so the move
    can be checked: the dial's value is read back, and a set that didn't take
    counts as not moved. The dial is found by name and its name checked before
    the set.
  - It happens inside the `write` request, before the wait that ends in the
    save. So the state saved holds the written value, not one automation put
    back meanwhile, and the late-state rules are unchanged: a slot's param is
    still left out of the resend and the nudge.
  - The save waits until 100 ms after the dial moved (`DIAL_SETTLE_MS`): the
    dial's own send reaches the plug-in a few ms later and can change its state
    again (Serum 2's does). A save that read before then left that change to a
    later save (the poll, or the echo taken as an edit), a third undo step.
  - The entry says `automation overridden` when a dial whose `automation_state`
    was 1 (a lane or a playing clip's envelope; read before the move, as for
    native) changed. A dial already holding the value, or with no automation,
    says nothing. If a dial can't be found or doesn't take the value, the write
    still stands and the entry says any automation on that slot may take the
    value back.
  - A late plug-in can echo the write after the request's wait, while Live is
    stopped. The echo matches the dial the write just set, which would count as
    a slot write and be adopted unsaved. So an echo of a value this script put
    on the dial (`ownDialValue`, kept 10 s) still counts as an edit, and is
    saved. While Live plays it still counts as a slot write.
  - A param that shows 2 steps or fewer (a toggle or trigger) is sent twice, by
    the write and by the dial. A trigger can't be told from a toggle, so its
    dial still moves.
  - Only `write` does this; `set` and `raw` (the plug-in host tool) don't.
- **Reads**: `ppal-read-clip` names an envelope on a mapped slot by the
  plug-in's param, with `id` `t3/d0/h206` and `slot` "Slot 002"; an unmapped
  slot reads as any parameter. `ppal-read-device` adds `slot`, and with values
  `automation`, to hosted params that a slot drives.
- **Why 128**: each slot adds about 1.5 KB to the `.amxd` (18 KB gzipped for the
  whole wrapper) and under 1 ms to loading it: 128 slots loaded about 40 ms
  slower than 32, and 1000 about 0.6 s slower. Fewer slots save no CPU either:
  16 empty wrappers cost about 4.5% of a core over Utility at 64 slots and
  at 128. Slots can be added later, but never renamed or removed: that would cut
  off automation saved in users' Sets. Three digits leave room up to 999.
- Deleting the device and undoing re-reads it from its file, and crashed Live
  twice. Hotswapping the same `.amxd` over itself reloads it more safely,
  keeping the device id and plug-in state.
- With `vst~` saving the plug-in's state itself (`parameter_enable 1`), every
  value written to the plug-in is an undo step, automation included.
  `begin_undo_step`/`end_undo_step` don't merge them, from the wrapper or the
  remote script. That is why `vst~` has it off.

### Building the devices

An `.amxd` is a 32-byte header (`ampf`, a type code — `aaaa` audio effect,
`iiii` instrument, `mmmm` MIDI effect — `meta`, then `ptch` and a length) around
the patcher JSON plus a trailing NUL. **A patcher whose `project` block lacks
fields Max expects (such as `searchpath`) crashes Live on load**, inside
`project_deserialize_searchpath`. Start from Live's own templates in
`Ableton Live 12 Suite.app/Contents/App-Resources/Misc/Max Devices/`.

The `.amxd` files are built, not committed. Each has a `.maxpat` template beside
it: the hand-made patch as text, with an empty code box and none of the
generated boxes. `npm run plugin-host:build`
(`scripts/live-api/plugin-host/build-plugin-host.ts`) builds each device from
its template and `wrapper.js`; tests, builds and `install:plugin-host` run it
first. It puts `wrapper.js` into the `v8.codebox` and generates the 128
automation dials, their `prepend slot N` boxes and cords, the `vstslots` pattr,
the name comment, the Open button with its prepend and cords, the tabs and
knobs. It leaves every other box, and the `project` block, alone.

Edit `wrapper.js` and the generated boxes through the script. To change the rest
of the patch, or the code inside Max's code box, edit the built `.amxd` in Max
and run `npm run plugin-host:build -- --extract`, which copies the code back
into `wrapper.js` and the patch back into the templates. A test fails while a
template holds code or a generated box.

### Installing the devices

Live's browser must find the wrappers by name, so they go in the User Library:
`Presets/Audio Effects/Max Audio Effect/` and
`Presets/Instruments/Max Instrument/`. The [MPE adapter](mpe-adapter.md) rides
the same mechanism into `Presets/MIDI Effects/Max MIDI Effect/`: together they
are the companion devices, listed in `PLUGIN_HOST_WRAPPERS`
(`src/portal/setup/plugin-host/plugin-host-wrappers.ts`). Everything below
applies to all three; user-facing text calls them "companion devices".

- **Bundles.** The device and portal bundles embed the `.amxd` files as base64
  (`config/rolldown-plugin-embed-plugin-host.mjs` replaces
  `src/portal/setup/plugin-host/embedded-plugin-host-wrappers.ts`), in every
  build: no build flag gates them.
- **Where they install.** Every install path copies them: `ppal-manage`
  `install-producer-pal` (device and portal), `update-producer-pal`, the
  portal's offline `add-producer-pal`, and the chat UI's Settings → Installation
  copy. The copy is temp-file-and-rename, the same step the device uses
  (`src/portal/setup/replace-via-temp.ts`).
- **Chat UI button.** `GET /device-install` also reports each wrapper
  (`pluginHost`: missing, current or differs), and the Installation tab offers
  Install when the device or any wrapper needs it, even with the device current.
  A file an older release installed under another name (`OLD_DEVICE_FILES`) is
  listed apart, in `oldDevices`, and never asks for an install. A failed
  wrapper's message says "click Install", not `install-producer-pal`. A
  development device can't be copied, but the wrappers don't need it:
  `POST /device-install/plugin-host` installs only them (same `userLibrary` body
  and 400s as the install route; answers `{ detail, pluginHost }`), and the tab
  offers that on a development build when a wrapper is missing or differs.
- **Notices.** A wrapper that is missing or differs counts as an unfinished
  install: the device shows "Finish installation…" and the Installation tab gets
  its dot (`isInstallIncomplete`). `ppal-connect` adds a `companionDevices:`
  line naming it (`plugin-host-notice-inject.ts`; see the
  [ppal-connect spec](../specs/tool-behavior/ppal-connect.md#the-companion-device-line)).
- **Bytes decide.** A wrapper that differs from the embedded one is replaced; no
  version is compared. A Set that's already open keeps the old wrapper until
  it's reopened.
- **A wrapper never fails an install.** Each reports for itself (`pluginHost` in
  the result). On Windows, Live holding the file open is the usual cause; the
  entry says to close the Sets that use it and run `install-producer-pal` again.
- **Missing wrapper.** `ppal-create-device` with `hosted: true` fails with
  nothing changed and says how to install it. Live's browser can take a few
  seconds to see a file that was just copied.
- **Dev scripts.** `npm run install:plugin-host` copies from the repo files,
  whatever the build flags. `install:status` reports each wrapper as missing,
  current or differing from the repo; `uninstall`, `uninstall:all` and
  `uninstall:plugin-host` remove them.

### CPU and sharing

- Hosting costs about what native loading does: four Diva instances playing a
  chord ran Live at 117.5% CPU hosted and 116% native (idle 55%), well inside
  the noise.
- Collect All and Save (with User Library files on, Live's default) copies the
  wrapper into the project's `Presets/Instruments/Max Instrument/` and points
  the device at that copy. Only wrappers in use are copied.
- Two hosted plug-ins crashed Live once each, in their own code: Beat Scholar
  (Modalics, worker thread) and Pigments (main thread, just after a copy of it
  was deleted). Live also quit once loading Pianoteq 9 natively right after a
  hosted Pianoteq 9 loaded on the same track; the report had no stack.
- A wrapper whose plug-in is missing (simulated by hiding the bundle, then
  duplicating) loads nothing and keeps its stored state, so it loads the plug-in
  again once it's back. `ppal-read-device` shows it as the plug-in's name (the
  wrapper's `info` has it as `missing`), `hosted: true`, no `parameters` and a
  `detail` saying the plug-in isn't loaded. `ppal-update-device` `params` on it
  fail per entry with that same `detail`. A bare wrapper says
  `no plug-in loaded`.

## Not yet tested

- VST2 shell plug-ins. On a machine with Waves or another shell: try
  `plug_vst <shell bundle>` then `subname <plug-in name>` (`printids` lists
  what's inside); see what `currentplug` reads after a good and a bad `subname`,
  so the wrapper can check the load; check that state survives a Set reload and
  a track duplicate. If it works, remove the refusal.
- Panel knobs with a real mouse. Synthetic drags don't work in Live, so only
  arrow-key turns were tested. Open: a mouse drag (does the echo pull the knob
  back?), an edit in the plug-in window moving the knob, and knobs during
  automation playback.
- Opening a shared Set without Max for Live.
- A Set with hosted VST3s saved on macOS and opened on Windows, or the reverse.
  The stored plug-in id is hashed differently per OS, and the wrapper refreshes
  a state's stored names only when the ids match, so the state would reach
  `vst~` with the other OS's names, which may unload the plug-in (read from the
  code, not seen).
- Numbered names for repeated params ("Attack (2)") in Live with a plug-in that
  repeats names, such as Diva. Unit tests only.
- Saving and reopening a Set after a write to a late plug-in. Only write then
  duplicate was checked; reopen uses the same restore path.
