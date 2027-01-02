# Skip entries: devices

Part of [Skip entries, tool by tool](README.md).

- **update-device's `macroCount` says which mapped macros it hid.** Lowering the
  count hides macros and keeps their mappings, so a hidden one is no loss but
  would otherwise vanish unremarked. With the remote script, a rack with
  mappings is asked which macros are mapped before anything is written, and the
  entry's `detail` names those the count hid
  (`macro 7 hidden; its mapping is kept`). Without it, or when it can't answer,
  the detail says the hidden range keeps any mappings, and why the check failed.
  A remote script too old to have the route counts as not running (or, for the
  detail's wording, out of date). A target that also loads a preset isn't asked,
  since a replaced device makes the answer moot. The question is asked before
  the write, so nothing can fail after the count has changed. A rack Live won't
  take below 1 macro says where the count landed.
- **update-device's `macroCount` follows Live's own steps.** Live 12 steps the
  count by 2 up to 16; Live 13 steps unevenly up to 32. So the write adds or
  removes one macro step at a time and reads the count after each, until it
  reaches or passes the target or stops moving. An odd count is rounded up to
  the next even one (`macroCount rounded from 3 to 4 (macros come in pairs)`),
  except 1, which lands on 1 with nothing to report. The entry says where it
  landed (`macroCount landed at 14, not 16`), and when one step jumped past the
  target it names that step, read off the rack
  (`: Live goes from 32 straight to 14`); a throw after the count moved is the
  same entry with `Live said: <error>` added. A count above the rack's own macro
  total (the highest "Macro N" among its params) is refused with that limit.
- **update-device's skip can name a chain a pad move re-numbered.** A drum chain
  move changes which chain `pD1/c0` names, so a skipped chain's entry adds
  `that chain is now <path> (id N)`; see
  [Tool Behavior](../skips-and-replaced-targets.md). A bare pad path is its
  note, which no move changes, so it gets no clause.
- **update-device's `sliceToDrumRack` action runs last, through the remote
  script.** It converts once the target's other writes are done and read back,
  wherever it sits in `actions`. When it converts, the target's `id` is the new
  Drum Rack's, the path is unchanged, and the action's `detail` is
  `replaced the device with a new one (new id); any automation on the old device is gone`,
  plus
  `; Live couldn't read the new Drum Rack back, so read the device to check`
  when that failed. It only says so when the device in the Simpler's place has a
  new id and is a Drum Rack, and then it does even with no answer from the
  remote script. It is `ok: false` with the reason when the Simpler isn't in
  slicing mode (nothing is sent), the remote script isn't running or is out of
  date, or Live refused or left the Simpler in place (`not converted: …`). With
  no answer and the Simpler still in place, the entry keeps its `id` and says it
  _may have converted_. It says that too when the place is empty or holds some
  other device, and the target is then named by `path` alone, in the call's
  spelling. If Live surely changed nothing and nothing else landed, the target
  is a skip.
- **A forced pad sample swap says what it cost.** The target's `detail` is
  `force:true — replaced a Drum Sampler on pad t0/d0/pC1 with a Simpler to load the sample. Its settings are gone; any automation on the old device is gone.`
- **update-device says when a device changing tracks costs its automation.**
  Live drops a device's clip envelopes and arrangement lanes when it moves to
  another track. A `toPath` to another track (regular, return or main, or a rack
  chain there) gets the `detail` `any automation on the device is gone`. With
  `wrapInRack` the new rack's entry says it once:
  `any automation on the instrument is gone` for any wrap holding an instrument,
  which goes by way of a temp track, and
  `any automation on devices from other tracks is gone` when a device came from
  another track than the rack's. With both, it is
  `any automation on the instrument and devices from other tracks is gone`. It
  is said whether or not the device had any, since Live can't always tell. It
  isn't said after a preset that already replaced the device, or for a move that
  stays on the track: a reorder keeps the automation, and an effect wrapped in
  place or a device moved into a chain there keeps its clip envelopes. Not
  measured: arrangement lanes in those two cases, a move between two chains, and
  moves to or from return and main tracks, which the rule treats like any other
  track. A drum pad move says nothing either, nor does `copyParamsFrom`: the
  original keeps its automation. `ppal-duplicate` says it of the copy; see
  [delete and duplicate](delete-and-duplicate.md).
- **update-device's `copyParamsFrom` copies one device's settings onto each
  target.** It takes an id or a path, resolved before anything is written; a
  source that doesn't exist, or is a chain or drum pad, refuses the call
  (`copyParamsFrom must name a device, not a chain: "t0/d0/c0"`), and so does
  `wrapInRack` beside it. Each target then gets its settings first (the named
  settings `params` also takes, such as `globalMode` or a Simpler's `sample`),
  then its params, both ahead of `params`, so a param the call names wins (a
  Simpler's `voices` goes ahead of the copy: see below). A target's entry says
  `copied: { params: <how many changed>, settings?: [...], skipped?: [...] }`; a
  target that already matches is `copied: { params: 0 }`, a success. Values
  within about six significant digits count as matching, since that is all Max
  passes. `skipped` names each param a rack macro owns
  (`Threshold: mapped to a macro`), each setting or param Live refused
  (`<name>: <reason>`), a sliced Simpler's hand-placed slices when the target's
  differ (`slices: not copied; place them with setSlices(...)`), and, when the
  two devices list different params, one `N params not on both devices` for
  those with no partner by name. On a hosted plug-in the copy goes just before
  the `params` request is sent, and it leaves out a slot that drives a plug-in
  param `params` names, whether or not that write lands
  (`Slot 001: drives Env 1 Decay, which the call names`), since a slot's change
  reaches the plug-in after the call's own write whatever the order; a slot that
  already matches says nothing. Sidechain routing and a Simpler's pitch bend
  ranges are not copied. A copy that overrode arrangement automation adds
  `copyParamsFrom: automation overridden` and the params. A target is refused,
  with nothing written to it, when it is the source
  (`not copied: this is the source device`), is another type
  (`not copied: the source is Compressor, not EQ Eight`), or the source is gone
  by its turn (`not copied: the source device is gone`). A built-in device's
  type is its class. Every VST, AU and Max device of a kind shares one class, so
  those must also have the same type name (not the user-editable `name`) and
  list the same params in the same order
  (`not copied: both are Serum, but they list different params`). Live gives Max
  devices a generic type name, so for them the param list is what tells them
  apart. A plug-in host wrapper (told by its numbered slot params, so one that
  hasn't answered still counts) must also host the same plug-in with every slot
  driving the same plug-in param
  (`not copied: the source hosts Serum 2, not Diva`). One that doesn't answer,
  whose slots can't be read, or that has no plug-in loaded is refused, naming
  the side (`not copied: the target plug-in host didn't answer`). So a Max
  device that lists `Slot NNN` params is treated as a plug-in host, and two such
  devices that aren't hosts are refused. Two hosts of one plug-in can be refused
  too, when one reports it by file name after a Set reload and the other by its
  own name. The Producer Pal device itself (not a rack holding it) is refused as
  a source or a target. On a chain or pad the arg is ignored, as any arg a chain
  has no use for. If the refusal is all the call asked of the target, the target
  is a skip.
- **update-device's `pitchBendRange` and `notePitchBendRange` are `params`
  entries written through the remote script.** Only a Simpler has them (on
  another device the name is not found, as any unknown param). Each entry comes
  back as `{ name, value }` when it read back as asked, and `ok: false` with the
  reason otherwise: not a whole number in range (nothing is sent for it), the
  remote script isn't running ("needs the Producer Pal remote script") or is out
  of date (which says so and how to update it), the remote script refused, or it
  read back different (`landed at 11, not 12`). When Live takes one and refuses
  the other, only the refused entry is `ok: false` (`not set: Live refused it`).
  One Live took but couldn't read back is `value: null` with the `detail`
  `set to 12, but Live couldn't read it back`, and no `ok`. The entries are
  written ahead of the target's other writes, one call per Simpler, the last of
  each name. A route that doesn't answer, or whose connection is lost after the
  request went out, may still have written: the entry says the value _may have
  changed_ and keeps its place (never a lone throw), and the Simplers after it
  in the call say they weren't tried and to re-run. A write whose expiry ran out
  before Live started it changed nothing: the entry says
  `not set: ... nothing changed, re-run it`, and the Simplers after it are still
  tried. A call with no time left says the value wasn't set and names the target
  to re-run. Where the sync param write is all there is (create-device, a rack's
  `pC1/d0/` shortcut) the entry says to use update-device on the Simpler's own
  path.
- **A Simpler's `voices` is written before the other `params`, wherever the call
  lists it.** Writing it makes Live undo a param written just before it. Entries
  still come back in the order sent. The same holds in create-device. Beside
  `copyParamsFrom` it goes ahead of the copy, which then leaves `voices` out; if
  it was refused, the copy sets `voices` as usual.
- **A Simpler `sample` write says whether the file loaded.** Live reports
  success for a path it can't load, so the entry goes by the path read back. The
  same holds through a pad's `sample`, create-device and `copyParamsFrom` (which
  puts the reason in `skipped`).
  - Refused before the write (`ok: false`): a path that isn't absolute, and a
    drive or `\\server\share` path that climbs above its root (`C:\..\kick.aif`)
    or resolves to its root or ends in `.` or `..` (`C:\`, `C:\kits\..`).
  - The read-back didn't move and isn't the file sent: `ok: false`, and the old
    sample `is still there`. An empty Simpler that stays empty is `ok: false`
    too.
  - The Simpler held a sample and now reads empty or a bare root (`C:/`): the
    write changed it, so the entry is `value: null` with the `detail`
    `not loaded — check the path; the Simpler lost "<path>" and is now empty`,
    and no `ok`. A lone one is a result, not a throw.
  - Any other path read back is a plain `value`, even with another file name: a
    `reverse` or `crop` in the same call moves the Simpler to a new file.
- **update-device's `params` set a number past the param's range to the nearest
  end.** Native and hosted alike, wherever the range can be read and the number
  is bare or in a unit the param shows. The entry reports the `value` read back
  and says why it isn't the one sent, naming any word the param takes past its
  numbers:
  `only goes from 0.1 to 1.2 (or "A"), so 9999 was set to the nearest valid value`.
  A hosted param whose numbers aren't on one scale (note fractions, ratios, a
  pan's `50L` to `50R`) takes the nearest number it shows and names no range:
  the `detail` is `value read back as shown, not as sent`. So does a level
  between `-inf` and the lowest number shown. A value on an end gets no
  `detail`. These are skipped instead, with `ok: false`, nothing written, and
  the call's other params still written:
  - A unit that isn't the param's. Native: refused, in range or not. Hosted: a
    param that shows another unit refuses it (a unit the wrapper doesn't know
    isn't compared, so its number is used); one that shows only plain numbers
    takes the number when it is in range (`30%` on `0` to `100` sets `30`) and
    refuses it past the range:
    `not set: "30%" is out of range; the param shows plain numbers from 0.00 to 1.00, with no unit`.
  - No range to read. Native, the same text at every value:
    `has no readable display range, so it takes a plain number from 0 to 1 — "30" was not written`.
    Native, words at both ends: Live ignores the write (`was not changed — …`).
    Hosted, no numbers shown: `not set: nothing displays as …`.
  - Native option lists and note divisions refuse a value that isn't one of
    theirs. A hosted param doesn't say it is an option list, so a bare `16` on
    options `1`, `2`, `4`, `8` sets `8`.

  create-device's `params` follow the same rule. The settings a specialized
  device keeps beside its params (`pitchBendRange`, `voices`) refuse a number
  they don't take, naming the ones they do.

- **update-device's `params` take `-inf` as the param's lowest value.** `-inf`
  and `-inf dB` (also `-∞`, `-infinity`, a Unicode minus) on a param that shows
  a number line go to the end that reads `-inf` (`-inf dB`, `-∞ dB`), else to
  the lowest number it shows, like `-144 dB`. It goes straight to that end, not
  to the first point that shows the same text. A unit other than dB is refused
  as for any value, in every spelling. The entry reports the value that landed;
  when the lowest end doesn't read `-inf`, it also says
  `detail: "no -inf on this param; set to its lowest value"`, as a hosted
  plug-in's entry does. On a hosted plug-in, see below.
- **update-device's `params` take a positive `inf` only where the param shows
  one.** It lands on an end that reads it (`inf dB`, `inf : 1`, `inf s`), by
  that label or by `inf` alone, and is refused elsewhere. A leading `+`, `∞` and
  `infinity` spell the same thing, in the value or the label, and spacing makes
  no difference (`infdB`, `inf:1`); the rest of the label must still match, so
  `inf Hz` is refused on an `inf dB` end. A word that only starts like it
  (`info`, `Infinite`) is not infinity, so a label with the word run into
  letters (`infdB`) is reached only by its exact text.
- **update-device's `params` on a hosted plug-in go to the plug-in.** A wrapper
  (a Max device that answers as a Producer Pal plug-in host) takes the plug-in's
  own params by name or `h<number>` id, in the units the plug-in displays; the
  whole list is one request to the wrapper, ahead of the target's other writes.
  The wrapper finds the value that displays as asked, so a number or the
  plug-in's text works. A bare number is in the unit the param shows when the
  write starts (3 is 3 kHz on a param reading `2.50 kHz`, 0.8 is 0.8 s on
  `0.50 s`); a number with a unit (`3000 Hz`, `800 ms`) is as written. A ratio
  to 1 (`4:1`, `1.5 : 1`) works on a param that shows ratios to 1 (`4.00:1`),
  and is refused on any other. A minus can be a hyphen, a Unicode minus or an en
  dash, and spaces can follow the sign, in the value or the display (`-6 dB` on
  `- 6.0 dB`). Names the plug-in repeats are numbered in its order ("Attack",
  "Attack (2)"), so every name is distinct and the plain name is the first;
  Live's own devices still refuse a name two params share. Entries answer as any
  param's do: `{ id, name }` for a bare number that displays as asked, otherwise
  the display text as `value`, and always the text when text or a number with a
  unit was sent. A number past the param's range takes the nearest end, by the
  rule above; within half the last digit of an end's text isn't past it. Any
  other number that doesn't show as that number gets the `detail`
  `value read back as shown, not as sent`. A bare number is compared exactly, so
  `1.004` landing on `1.00` gets it. A number with a unit is compared in its
  unit family (`3000 Hz` on `3.00 kHz`, `800 ms` on `0.80 s`) and to within half
  the display's last digit, and a ratio (`4:1` on `4.00:1`) the same way; one
  that can't be compared (an unknown unit, another family, a display with no
  number) gets none. `ok: false` says why: a Live param id (not an `h` id) is
  refused unsent; no such param (`not found on <target>`); a name that reaches
  more than one param only once case is ignored lists the ids and asks for an
  `id`; no value displays as asked (`not set:` plus what it does show), or a
  number has a unit the param doesn't show (`800 ms` on a Hz param:
  `not set: wrong unit: the param shows Hz/kHz, not ms`; bare numbers and note
  fractions like `1/16` in the param's display don't count as a unit; a param
  that shows only plain numbers goes by the rule above), and the param is left
  as it was; or the param is blocked: its name contains an entry of
  `blockedPluginParams` in `~/.producer-pal/settings.json` (`["preset"]` when
  absent), ignoring case. A blocked param is never touched, since a preset
  button acts on every value the search tries:
  `not set: "Next Preset" is blocked: setting it tries many values, …`, and the
  text says only the user should change the list. `-inf` / `-inf dB` is the
  sample that shows it, else the lowest number the param shows, if its numbers
  only rise or only fall (`value` is that number, `detail` is
  `no -inf on this param; set to its lowest value`); a unit it doesn't show is
  refused as above. A param the plug-in gives no value for isn't searched or
  moved
  (`not set: the plug-in gave no value for this param, so it wasn't moved`). A
  plug-in error on one param fails only that entry, and the others still land:
  `not set: <error>` with the param put back, or
  `may have changed: <error>; read the device to check` when it came after the
  param was set. Two entries reaching one param, by name and by id, write the
  last. When the wrapper set params but didn't save the plug-in's state (a write
  before the plug-in has taken the state stored in the Set, or a save that
  failed), each param it set reports its `value` with the `detail`
  `set, but <the wrapper's reason>`: the change isn't in the Live Set, and a
  restore can undo it. A wrapper that doesn't answer may have written: the
  entries say `may have changed` and the hosted devices after it say they
  weren't tried. A list too big for one request (a few hundred entries; Max cuts
  a message near 30 KB) is refused unsent, each entry
  `not set: too large for one call; split the params across calls`: nothing
  changed, so it never says `may have changed` and the devices after it are not
  stopped by it. create-device's `params` follow the same rule, however the
  wrapper was made (`hosted`, or just its browser name): the device is created
  and its entries say so. A wrapper made by its browser name is given a few
  seconds to start answering, and its params are written once the temp track is
  gone; one that never answers has every entry
  `not set: the hosted plug-in didn't answer`, never written to its own Live
  params. A wrapper from before this write existed says to create the hosted
  plug-in again. A wrapper with no plug-in loaded takes nothing: every entry is
  `ok: false` with the device's read `detail` as the reason (see read-device
  below). A Max device that isn't a wrapper takes `params` as any device does. A
  write to a param that automation slots drive also moves each slot's dial, so
  Live overrides their automation as it does a native param's (until Re-Enable
  Automation, or a Session clip's relaunch). The entry says
  `automation overridden — Live ignores it until Re-Enable Automation` (with
  `value`) when a dial that had automation moved. If a dial didn't move, the
  write still landed and the entry says
  `Slot 001 drives this param, but its dial didn't move: any automation on it may take the value back`
  (`Slots 001, 012 drive this param, but their dials didn't move: …` for
  several). A param no slot drives, or whose slots have no automation, says
  nothing. The wrapper does it all in the one `write`, so the call reads no
  slots.
- **read-device on a hosted plug-in marks the params a slot drives.** Params
  that one of the wrapper's automation slots drives read with
  `slot: "Slot 002"`, and, with values, `automation` (`active` or `overridden`)
  from the slot's Live parameter, as any param reports it. It is left out, with
  the usual `arrangement automation unknown while the track plays from Session`
  detail, while the track plays from Session. Params no slot drives read as
  before, and so does a wrapper whose slots can't be read. A wrapper with no
  plug-in loaded reads as the plug-in it was saved for
  (`instrument: Enstriate`), with no `parameters` and a `detail`:
  `plug-in not loaded (not installed on this computer?); its saved state is kept for when it is`,
  or `no plug-in loaded` for a bare wrapper. For the moment after a Set opens or
  a track is duplicated, while the wrapper is still bringing the plug-in back,
  it is `plug-in still loading; try again in a moment`. Every device listing
  carries it, and a write to such a wrapper is refused with the same words.
- **A read of a hosted plug-in gives its `format`.** `VST3`, `AU` or `VST`, the
  same words as create-device's entry, for the format actually loaded. It costs
  no extra request, so every device listing that shows `hosted` has it. A
  wrapper with no plug-in loaded (or still loading), or one that doesn't say
  what it loaded, leaves it out without a `detail` or a warning.
- **read-device gives a hosted plug-in's `paramCount` on every read without a
  `paramSearch`.** It is the total a params read pages through (the same count
  create-device gives), even when the params fit on one page. With no params
  asked for it costs one more wrapper request, so only the devices read-device
  addresses get it (the target, or each device of a chain or pad it reads), not
  those nested in a rack it reads or listed by other tools. A read with a
  `paramSearch` gives it as a native device does: only when paged, as how many
  matched. A wrapper with no plug-in loaded (or still loading), or one that
  gives no count, leaves it out.
- **read-device shows a pad's fader even at its defaults.** A read aimed at one
  pad (its path or id, or one of its chains by path or id) lists each drum
  chain's `gainDb` and `pan` even at 0 dB / center, so the pad's own fader is
  never mistaken for missing and the instrument's volume reached for instead. A
  rack or pad-list read and any other chain list only the non-default ones.
  `sends` is listed only when turned up, in every read.
- **read-device's `param-values` says each option list as few times as it can.**
  An Off/On toggle lists no `options`: its `value` is `On` or `Off`, and a write
  takes On/Off, true/false or 1/0. A list of 3 or more options that two or more
  of the returned params share is said once in the device's `optionLists`, and
  each of those params carries `optionList` (its key) in place of `options`.
  `state` stays on the param (`inactive`: a switch or mode makes it do nothing
  now; `disabled`: Live won't take a write).
- **read-device leaves a rack's unused hidden macros out of `parameters`.** A
  macro beyond the visible count that nothing maps to is not listed. A rack with
  mappings lists all 16 until the remote script says which are mapped, then only
  the visible ones and the hidden ones still mapped (`hiddenMapped`). A write
  can still name any macro.
- **read-device lists 200 params a page; `paramOffset` pages.** A device lists
  at most 200 matches (after `paramSearch`), from `paramOffset` (default 0;
  above 0 it turns params on, and with several targets it applies to each). When
  the page isn't the whole match list, the entry has `paramCount` (how many
  matched) and a `detail`:
  `listing params 201-400 of 706; pass paramOffset: 400 for more, or narrow with paramSearch`,
  or `listing params 601-706 of 706` on the last page. An offset at or past the
  end lists nothing and says `paramOffset 800 is past the last param (706)`. A
  read that fits on the first page says neither, except a hosted plug-in's
  `paramCount` with no `paramSearch` (above). Specialized pseudo-params and a
  Simpler's bend ranges come on the first page only. A hosted plug-in pages the
  same way.

- **create-device loads a plug-in of a chosen format by browser path.** A bare
  name installed in several formats loads the one in the best format: VST3, else
  AU, else VST2, whoever made the others. Native and hosted loads answer the
  same. Two plug-ins of the name in that best format are refused as ambiguous,
  listing each path to pass instead. A bare name that nothing matches as spelled
  is matched again ignoring spaces, so `Valhalla Supermassive` loads
  `ValhallaSupermassive` and `DrumRack` loads `Drum Rack`. That second pass
  takes whole names only, covers every kind of device on a native load (plug-ins
  but not their presets), and never outranks a name that matched as spelled, nor
  a hosted VST that Live lists under the typed spelling but hasn't scanned yet.
  It runs wherever a hosted plug-in is named, so loading one into an existing
  wrapper answers the same. Running out of time in it is the usual out-of-time
  error, never a not-found. Names that differ only by spaces are each loaded by
  their own spelling; a spelling that is neither is refused, listing them
  (natively as an ambiguous `deviceName` with each path; hosted as
  `No plug-in named "<name>". Similar plug-ins: <names>`). A native name that is
  only part of another device's name (`Diva` in `PPal Diva`) loads nothing: the
  refusal is the usual not-found, then
  `. Similar names, none loaded; pass one as deviceName:` and up to five such
  devices as paths, shortest first, each plug-in once in its best format. The
  match ignores case, spaces and a `.amxd`, `.adg` or `.adv` suffix. A path
  spelling is never matched this way; a hosted one's refusal still offers the
  name as similar. A path's vendor folder names one maker when it matches
  loosely: case aside, one is the other followed by a non-alphanumeric boundary
  (`Acme` and `Acme Audio`, `u-he` and `u-he.com`; not `Acme` and `Acmetone`). A
  name spelled `Plug-Ins/<format>/<vendor>/<name>` (VST2 has no vendor folder:
  `Plug-Ins/VST/<name>`) loads only that format, never another. The format
  segment is `VST3`, `AU` (or Live's own `AUv2`) or `VST` (or `VST2`), in any
  case; `VST` is VST2, as `list-plugins` says. Anything else names no format. A
  native load finds the plug-in at that path (one more listing, only when the
  segment isn't Live's own folder name); a plug-in that isn't at that path (a
  wrong vendor folder, a format it isn't installed in) is refused with
  `invalid device "<path>": no plug-in is at that path; Live lists it at "<its paths>"`,
  its paths in the asked format when it has that one. A name no plug-in has, or
  a search for it that fails, leaves the usual "no native device, plug-in, or
  Max for Live device has that name". A plug-in's entry has `format` (`VST3`,
  `AU` or `VST`, `list-plugins`' words), the format that loaded, and `vendor`,
  whose it is, so a caller who got the wrong maker can retry with a path; a
  native VST2 in no maker's folder has no `vendor`, nor does a hosted plug-in
  whose vendor is unknown. No other device has either; an entry kept after a
  later step fails has them too.
- **create-device's `hosted: true` loads each `device` as a VST3, AU or VST2
  plug-in in a wrapper.** Every name is looked up in Live's plug-in database,
  and the wrapper that suits its kind (instrument or effect) in Live's browser,
  before anything is made; a name that isn't an installed plug-in, a remote
  script that isn't answering, or a wrapper that Live's browser doesn't have
  fails the call with nothing changed. The last reads
  `can't host "<plug-in>": the "PPal Plug-in Effect" wrapper isn't installed; <setup>`:
  the setup is `ppal-manage` with `install-producer-pal` (or the chat UI's
  Settings → Installation) when the caller has `ppal-manage`, else the chat UI
  alone, and it adds that Live's browser can take a few seconds to see a new
  file. The lookup says "nothing by that name" with a typed flag, never by its
  message text. A VST3 or VST2 that Live's browser lists but its plug-in
  database doesn't (installed since Live started) is refused with
  `Live lists "<plug-in>" but its plug-in database doesn't have it yet. Restart Live, then try again.`;
  the plain `No plug-in named "<name>"` is for a name in neither. A database
  that can't be read fails only VST3 and VST2 names: an AU still resolves. A
  name installed in several formats loads as VST3, else AU, else VST2. The path
  spelling above works here per entry: the format comes from its first segment
  and the plug-in name from its last (a `:` in a segment stands for `/` in a
  name), and Live's browser must list the plug-in there, as a native load needs:
  under another vendor folder it is refused with
  `No <format> plug-in at "<path>"; Live lists it at "<its path>"` (not checked
  when the remote script isn't answering, which fails the hosting anyway). Only
  that format is tried: a miss reads `No <AU|VST3|VST2> plug-in named "<name>"`
  (with the same restart and similar-names help, for that format), and a format
  other than VST3, AU or VST is refused with
  `Unknown plug-in format "<segment>" in "<path>": use VST3, AU or VST (VST2)`.
  A path into another section (`Max for Live/...`) is a plain not-found. The
  entry's `format` is the one that loaded, from the moment the plug-in loads
  (beside `hosted`). Several plug-ins of that name in the chosen format, a VST2
  shell plug-in, an AU that is neither an instrument nor an audio effect, an
  AUv3, and a plug-in whose kind can't be told, are refused the same way. A
  path's vendor folder picks among same-name plug-ins of its format: the vendor
  that is exactly that (case aside) when there is one, else those that match
  loosely (the rule above) the database's or the AU bundle's spelling. A vendor
  that matches none picks nothing, so the usual refusal for a bare name follows.
  An AU counts only if Live's browser lists it; with the remote script
  unanswering there are none. `hosted` with `preset`, or with no `device`, is
  refused. The wrapper is loaded and placed like any browser device (same path,
  misfit and chain rules), then told to load the plug-in; the target only counts
  as created once that worked, then takes its `name` and `params` (routed to the
  plug-in as update-device's are). Its entry has `hosted: true` and
  `paramCount`, the total a read-device of it pages through (the wrapper hides
  some of the plug-in's own params), from the moment the plug-in loads, so an
  entry kept after a later step fails has them too. A wrapper that gives no
  count leaves `paramCount` out without failing the target. A plug-in that
  loaded but whose state the wrapper couldn't save is created, with the `detail`
  `loaded, but <the wrapper's reason>`. A plug-in that won't load, or that
  doesn't answer in time, deletes the wrapper again and skips the target with
  the reason (`could not load "<plug-in>": ...`), leaving the other paths alone.
  A wrapper that can't be deleted stays: the entry keeps its `id` and `path`,
  and the detail says so.
- **A path that would add a chain to a rack with fixed chains is that path's
  skip.** create-device's `c+` or `c<n>` past the last chain, and a `toPath` of
  update-device that names one, fail the one target with the rack's limit and
  chains (see the [path catalog](../object-paths/path-catalog.md)) before any
  chain or device is made; the call's other paths still run, and a lone one
  throws the reason. A device copy's `toPath` is refused the same way, before
  the copy is made: nothing is copied, deleted or created for it.
- **A take lane reports the params it has no use for.** `ppal-update-track`
  writes a lane's name and nothing else, so everything else the call sent is a
  `detail` on the lane's own entry, which otherwise reads like any other hit.
  `ok: false` only when the lane was neither created nor named, so nothing the
  call asked of it landed.
- **create-device answers per path named.** A path that finds no place for a
  device (no such track or rack, a scene, an index past the end, a device Live
  turned down, one the deadline never reached) holds its slot as
  `{path, ok: false, detail}`, and the other paths are still made. A device of
  the wrong kind for a track that takes only audio effects (a group, audio,
  return or main track) is refused before Live is asked, saying why:
  `group track t9 (id 12) takes only audio effects; "Operator" is an instrument`.
  The same for a chain of an audio effect rack (audio effects only) or a MIDI
  effect rack (MIDI effects only): for a chain the path would make, before it is
  made, naming the chain by path with no id
  (`chain t0/d0/c2 takes only audio effects; ...`); for one already there, once
  Live has turned the insert down. A rack's return chain takes audio effects
  only, whatever its rack takes, so a device of a known kind that isn't one is
  refused before Live is asked or a temp track is made
  (`return chain t0/d0/rc0 (id 12) takes only audio effects; ...`), as a move or
  copy's `toPath` is. A plug-in's kind shows once it is loaded, so it is refused
  then, or `"X" may not be an audio effect` (`a MIDI effect` for a MIDI effect
  rack's chain) when its kind can't be read. update-device's `toPath` move names
  the same reasons, in the same words, when Live drops a move onto such a place
  (checked once Live has refused it), with the move's usual skip or error shape.
  A device that is in the Set keeps its normal entry (`id`, `path`) when a later
  step threw (a name Live refused), plus a `detail` saying why and what landed:
  `<error>; already changed: device created`. A browser load's temp track that
  can't be deleted doesn't fail the load: the entry keeps `id` and `path`, plus
  `the device was created, but the temporary track at <path> couldn't be deleted: <why>`.
  If the load itself failed, that goes on the end of its error. A track
  selection that won't go back is not reported. Entries name each device where
  it sits after the call, since a later insert can push an earlier one down a
  slot. The `name` list pairs by the path's place, so a skip doesn't slide it. A
  `preset` file path that several same-named packs (or Places folders with no
  disk path) could hold is never guessed: that path's entry is
  `{path, ok: false, detail}` naming each candidate by its browser `uri`, and
  says to load the file from a uniquely named folder.
- **Hosted plug-in presets.** On a directly addressed wrapper, read-device with
  `presetSearch` or `presetOffset` returns up to 32 presets, the total
  `presetCount`, and `nextPresetOffset` when more remain. Search ignores case. A
  name substring ranks above bank, category, tag and other metadata matches,
  then instrument aliases (e.g. BS or REESE - for bass, SQ for sequence). Return
  nonempty tags and category when available. Empty search lists all. A missing
  catalog or unsupported device adds a detail to that device. Zero matches is a
  successful empty page. Pass the returned `preset` to update-device. The
  reserved `ppal:` ids are checked against the loaded plug-in before writes
  begin. They never go to browser hotswap. A deleted or changed file fails
  preflight. Reloading the same plug-in invalidates a pending snapshot. A bank
  program that leaves the state unchanged is reported as unconfirmed. A write
  that may still land stops that target's update. Success retains the wrapper id
  and replaces its sound.
- **A `preset` name (create-device, update-device) is found wherever it's
  filed.** Live's browser is searched first, under the named device or, for
  update-device, then anywhere. The match is the whole name, any case, with or
  without `.adv`/`.adg`. Where the files are listed depends on what the browser
  finds:
  - **Nothing.** The name is looked up in Live's library database, never by
    walking the Drums or Sounds sections (that can crash Live), and loads by
    file. One file loads; several refuse.
  - **One match.** The database is asked too, for same-named files the browser
    doesn't list (a pack Max device's preset sharing a name with a Core Library
    one). Several refuse, filtered by the device's library class: racks by their
    rack class, any other device by its own. One or none: the browser's match
    loads.
  - **Drum Racks.** Many drum kits are saved as an Instrument Rack whose first
    chain starts with a Drum Rack, and the browser lists none of them under Drum
    Rack. Such a file counts as a Drum Rack preset when named or given by file
    path: for a Drum Rack the database is asked for Instrument Rack files too,
    and those are read and kept unless they're readably a plain Instrument Rack
    (an unreadable file counts, as elsewhere). A browser path under
    `Instruments/Instrument Rack/` is mapped to its file too: the database's
    Drum Rack files of that name are kept if their path ends with what the
    browser path has below `Instrument Rack`. One file loads; several refuse as
    a shared browser path (below); none, or a library that can't be read, leaves
    the refusal "not a preset for Drum Rack". Live loads such a kit as the
    Instrument Rack, not a bare Drum Rack.
  - **Several matches.** The browser lists a rack under every device it is built
    around, and two files can share a browser path, so the database settles it.
    It is asked for every file with the name; with a device named or targeted,
    the files are read and kept if they are for it (a rack counts for the device
    it is built around; an unreadable file or an unknown device counts as for
    it). Several files refuse, listing their absolute paths. One file loads only
    when the browser's matches look like that rack listed under several devices
    (only racks, `.adg`; a `.adv` is listed under its own device only, so
    matches that are all `.adv` refuse): no two at the same browser path, all
    with the same path below their device folder, and the file's path ending
    with it. Otherwise, and with no files left, the browser's paths are listed.
  - **No database.** The browser's match loads, or its paths are listed for
    several; with no match, today's "no preset" error stands.
  - update-device asks for the target's presets first and takes any preset only
    when it has none by that name. A plug-in, or a Max device listed under Max
    for Live, has no class to filter by, so its name isn't looked up in the
    database. The database is read as of Live's last save, so a preset added
    this session may not be found. A file the database lists that is gone from
    disk isn't counted.
- **A browser path two items share is refused, never guessed.** A `preset` or
  `deviceName` spelled `<section>/<path>` (e.g.
  `Instruments/Instrument Rack/Mallets/Vibraphone.adg`) that lists two or more
  loadable items at the end is refused with the count: Live can list a Core
  Library file and a pack's at one path, and the remote script would load the
  first. A `preset` refusal says to pass the file's absolute path from
  ppal-library. A `deviceName` refusal points to the same fix as a `preset`
  refusal, adding "without deviceName" (a retry that keeps `deviceName` hits the
  same refusal first), only when every item is a rack or preset file (`.adg`,
  `.adv`, any case); a plug-in or Max device has no way to name one, so its
  refusal gives none. A suffix picks between a rack and a preset of one name
  (`Foo.adv`); folders don't count. With a device named, the path is checked
  against it first (trimmed segments, any case), before the folder is listed: a
  path outside the device's presets is refused "not a preset for <device>" even
  when two items share it, unless it is a Drum Rack kit (above), where the Drum
  Rack files of that name settle which file it is. A device already in the Set
  (update-device) takes a path anywhere.
- **A preset settles a `deviceName` several devices have.** create-device
  refuses a `deviceName` that matches more than one device ("matches N
  devices"), unless it comes with a `preset`. Then the preset is looked up under
  each matched device (up to 5), and loads when exactly one preset file turns
  up. Several different files, none, or more than 5 devices keep the
  `deviceName` refusal. A lookup that runs out of time says so instead. Example:
  Live 13's native Tape shares its name with Softube's Tape plug-ins.
- **A preset file is checked against the device a call names.** create-device
  with a `deviceName` and an absolute file path (a Windows drive or network
  share too) reads the gzipped XML and refuses a file for another device, as it
  does a browser path: `preset "<path>" is not a preset for <device>`. An `.adv`
  is for the device its root element names; an `.adg` for the rack it holds, or
  (for a device that isn't a rack) the device it is built around, the first
  device of its first chain. A rack that merely holds the device isn't for it,
  except that an Instrument Rack whose first device is a Drum Rack is for Drum
  Rack too. A device with no known class (plug-ins, Max devices), or a file that
  can't be read, isn't checked. update-device takes any file, as it does any
  preset.
- **A preset that holds the Producer Pal device loads without it.** The remote
  script looks through what `/load` or `/hotswap` loaded (chains, return chains,
  drum pads) and deletes each Producer Pal inside, by device name (a renamed
  Producer Pal isn't caught). The rest of the preset stays, and a chain that
  held nothing else is left empty. The target's entry is a normal one, and its
  `detail` says
  `Producer Pal was removed from the preset, since a Set can only have one`.
  update-device goes on to write the rest of the target. The load and the delete
  share the call's undo step.
- **A preset that is the Producer Pal device, or one it can't be deleted from,
  is refused after Live loads it**, and the script deletes the whole device.
  `/load`: 409 "nothing was loaded", so create-device's entry is
  `{path, ok: false, detail}`. `/hotswap`: Live had already replaced the device,
  so the slot is left empty. The swap and the delete share the call's undo step,
  so the 409 says undoing the call brings the old device back, along with the
  rest of the call. update-device's entry names the target by `path` (the old id
  is gone) with
  `preset not loaded: <why>; already changed: the device was replaced`, and
  nothing else is written to that target. Later targets still load at their
  current path. If the delete fails, the 409 says where the device is instead
  (no undo hint: that undo would remove a Producer Pal, so it is refused). Only
  a preset can hold it: Producer Pal loaded by name is judged on its own.
- **A `/hotswap` that timed out may still land.** update-device skips that
  target with
  `preset not loaded: <why>; Live may have loaded it anyway, so check the device before re-running`
  and writes nothing else to it, since the device at its path is unknown. Later
  targets still run.
- **update-device: a target dead by its turn is a skip.** Targets resolve up
  front, so one inside a rack that an earlier target's `preset` replaced (or one
  an earlier forced pad-sample swap deleted) is gone when its turn comes. Every
  target kind is checked before any work: its entry is
  `{ id | path, ok: false, detail: "no longer exists: an earlier target in this call replaced it or its rack" }`,
  and nothing is written to it. A target that only moved keeps its path and is
  written as usual.
- **update-device's per-param drop paths became entries.** A `params` list
  answers with one entry per param sent: a disabled param, an ambiguous name, an
  unreadable value, a unit that can't be checked, a write Live ignored, a nested
  path that resolved to nothing, a resolution that threw, a param a chain or pad
  has no use for — each is `ok: false` with a detail on that param's own entry
  now, and warns nowhere. A param whose value Live changed on the way in (a
  clamp, the nearest step of a coarse ladder) reports the value it reads as plus
  a detail, and no `ok`. A specialized pseudo-param answers the same way: a
  `PseudoParam.write` returns the reason it refused a value rather than a
  boolean, so the refusal reaches the caller as that param's own entry.
- **The params that never go through `params` report on the target.** `gainDb`,
  `pan`, `mute`, `solo`, `sends` and the rest are their own arguments, so there
  is no param entry to hold them: a kind of object with no use for one collects
  it and the target's entry says `gainDb, pan ignored: can't be set on a device`
  — the type, without the label the entry already carries. They stop counting as
  work asked of that target, so a target they were the whole of keeps its slot
  as a skip and a lone one throws.
- **A rack's return chains are the rack's, so a send that names none is the
  chain's.** `sends` (and the deprecated `sendGainDb`/`sendReturn` pair) on a
  chain or pad naming no return chain of its rack is that send's own
  `{return, ok: false, detail}` on the chain's entry, the return spelled the way
  the caller wrote it. update-track's own three — no mixer, no sends, no send
  for that return — are facts about the track rather than about the Live Set,
  and answer the same way. Which return _tracks_ exist is a fact about the Set,
  so it is resolved once for the call, but a send naming none is still that
  send's own `{return, ok: false, detail}` on every track the call named.
- **A type-addressed device path that names nothing reports once.** `t0/inst` on
  a track with no instrument substitutes a fallback index, and what the
  container does hold rides back on the resolution instead of a warning: the
  target's own report carries it
  (`nothing at path "t0/inst": t0 has no instrument`), whether that is an
  entry's `detail` or a single-target error. The fallback index lands one past
  the last device, so `delete` reads it as the empty place an out-of-range
  `d<n>` names: `nothing to delete`, and no `ok`.
- **Chains a device path makes on the way are reported, also when the call then
  fails.** create-device, update-device (`toPath`, `wrapInRack`) and a device
  copy's `toPath` resolve a destination through one resolver, which makes the
  chains a path names past the last one. A success reports them as
  `created: "c1-c2"` on the entry (the rack's, for `wrapInRack`). A failure
  after them — a refused insert or move, a browser load that fails, Live making
  only some of the chains — ends its reason with `; left 3 empty chains: c1-c3`,
  the chain a `c+` appended included, since the path names that chain only once
  it exists. For create-device, what still ends that way is a refusal only Live
  or the write can give (a second instrument), a plug-in, Max device or preset
  of a kind the new chain won't take (its kind shows only once loaded), and a
  chain a drum pad path makes; a path that names no place, a missing container,
  an index past the end and a kind the chain won't take are refused before any
  chain is made. A failed move or copy names them in its reason instead of
  `created`. A lone target throws that reason; in a list it is the target's skip
  `detail`, the way created scenes are named: no device landed, so `ok: false`.
  Chain and drum-pad copies make no chains through a path (they append their own
  copy), so they have nothing to name. Wrapping an instrument keeps its
  undo-then-throw, and the chains `toPath` made before it began stay in the
  error. An instrument wrap's `toPath` slot reads against the container as the
  call found it, though Live keeps an instrument ahead of audio effects, so the
  rack may land before them.
- **create-device, an update-device move or a device copy checks its path before
  making chains.** What the destination refuses is known without making
  anything: no such track, device or chain, a pad path on a rack with no pads
  (no destination), a chain in a Drum Rack, a full fixed-chain rack, too many
  chains to make, an index past the end (a chain the path would make holds
  none), and a kind of device the place takes none of. For a chain the path
  would make, the kind is the rack's: an instrument into an audio effect rack's
  new chain is refused naming the chain by path
  (`chain t1/d0/c1 takes only audio effects; ...`), with no id since the chain
  isn't there. Those refuse the target with the same reason and no chains left,
  so no `; left N empty chains` follows them. `wrapInRack` checks its `toPath`
  the same way, for what the walk refuses (not the index or the kind). Only what
  Live's refusal shows (a second instrument) and a chain on a drum pad that the
  write would make are known after the move, and keep the `; left ...` wording.
  create-device checks the same way, for a native or a browser device (before
  the load and its temp track), with the kind of a plug-in or preset only known
  once loaded. It also answers a path naming no place and a container that isn't
  there in the same words. A pad path isn't read up front (a kit is built a pad
  per path): a slot past the end of a pad's chain the write would make is
  refused before it makes one, and the rest is left to the write. A path that is
  only a slot on a track (`t0/d+`, `t0/d3`) makes no chain and isn't walked: the
  resolve gives its refusals. A chain copy checks its destination rack before it
  adds the chain, so no copy is left to delete.
