---
title: Migration Guide
description:
  Upgrading a script that drives Producer Pal. What changed in 2.3 to 2.7, what
  is deprecated, and an adapter script that rewrites the old arguments.
head:
  - - meta
    - name: keywords
      content:
        Producer Pal migration, Ableton API migration, breaking changes, Ableton
        Live scripting, REST API upgrade
  - - meta
    - property: og:title
      content: "Migration Guide: Producer Pal"
  - - meta
    - property: og:description
      content:
        What changed for scripts in Producer Pal 2.3 to 2.7, what is deprecated,
        and how to rewrite the old arguments.
---

<!-- Over the ~20 KB doc limit on purpose: splitting it would break the
URLs people bookmark and link to. -->

# Migration Guide

This page is for **scripts**: anything calling Producer Pal through
[MCP](/guide/npx-cli), the [REST API](/guide/rest-api), or an
[agent skill](/guide/skills). If you only chat with Producer Pal, there is
nothing here for you: the assistant reads the current tool descriptions on every
conversation and writes calls in the current spelling.

There are three kinds of migration here and they are not equally urgent:

| What                        | When                                  | Urgency                                                                       |
| --------------------------- | ------------------------------------- | ----------------------------------------------------------------------------- |
| **Response fields** moved   | 2.3, and reshaped again in 2.4 to 2.7 | **Do this now.** No field kept a back-compat key.                             |
| **Behavior** changed        | 2.4 to 2.7                            | **Do this now.** A few calls act on more targets, or refuse what 2.3 guessed. |
| **Input params** deprecated | removed in a later release            | Forward notice. Everything still works, and warns, until then.                |

Most upgrade guides lead with the deprecations. This one leads with the
responses and behavior, because that is the half that breaks the moment you
upgrade.

## Responses changed in 2.3

Fields were renamed, removed, and reshaped across most tools, and **not one kept
a back-compat key**. A script reading a removed field sees `undefined` rather
than an error, so these fail quietly.

The theme is that a result now says _where_ its object is, once, in a `path` you
can pass straight back into the next call, instead of scattering `trackIndex`,
`sceneIndex`, `deviceIndex` and `arrangementStart` across the response.

| Tool                                            | Change                                                         | What to do                                                                                           |
| ----------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `ppal-read-live-set`                            | `masterTrack` → `mainTrack`                                    | rename the key you read                                                                              |
| read-live-set, read-track, select               | `type` is gone from return tracks and the main track           | read `path` (`rt0`, `mt`); `type` is now only `midi`/`audio`, on regular tracks                      |
| create-track, read-track, read-live-set, select | `trackIndex`, `returnTrackIndex` removed                       | parse `path` (`t3`, `rt0`)                                                                           |
| create-scene, read-scene, read-live-set         | `sceneIndex` removed                                           | parse `path` (`s2`)                                                                                  |
| create-device                                   | `deviceIndex` removed                                          | parse `path` (`t1/d2`)                                                                               |
| every clip result                               | `arrangementStart` removed                                     | the clip's `path` carries it: `t0[5\|1]`                                                             |
| `ppal-delete`                                   | a successful delete reports `deletedPath`, not `path`          | branch on the key: `deletedPath` means removed, `path` means still there                             |
| `ppal-playback`                                 | `currentTime` removed                                          | it was never the playhead; read `startTime` for where the next play begins                           |
| `ppal-playback`                                 | `arrangementLoop: {start, end}` → `loop`/`loopStart`/`loopEnd` | read the three flat fields                                                                           |
| `ppal-playback`                                 | `sceneIndex`, `sceneName` → `scene: {id, path, name}`          | read `scene.path`, an address you can spend; 2.4 drops `name` (see below)                            |
| `ppal-duplicate`                                | a buried copy has no `id`                                      | `{path, overwritten: true}` marked a copy this call destroyed; 2.4 reads `deleted: true` (see below) |
| `ppal-duplicate`                                | `name` removed from scene→arrangement clip entries             | it only echoed your own argument; entries are `{id, path}`                                           |
| update-device, create-device                    | a device inside a drum pad reports `p<pitch>/c<n>`, not `c<n>` | don't rebuild rack-relative chain paths from a write result                                          |

`type` is the subtle one. It used to answer two questions (which signal a track
carries, and what role it plays) and now answers only the first. A script
branching on `type === "return"` or `type === "master"` gets `undefined`.

### Fields that became conditional

`ppal-playback`'s `loop`, `loopStart` and `loopEnd` come back only when your
call didn't name them. Don't read them unconditionally.

The device tools' `params` can be **longer** than the number of params you
wrote: a name that reached nothing comes back as `{name, reason}` with no
`value`. Key off `value`, not the entry's presence.

`ppal-delete` can return an array where it used to return a single object, since
failures are now included instead of dropped. Its results are also in **request
order** now, not internal deletion order, so you can pair results to targets by
index.

### Three values read differently without the field changing

- **An all-digit name is a string.** A track named `5678` used to serialize as
  the JSON number `5678`. Strict type checks will notice.
- **Gain is rounded to 0.01 dB.** A gain of -6.333333 used to read back as
  -6.333000183105469. Exact comparisons need the same rounding.
- **`update-live-set`'s `scale` is the spelling Live stores**, not yours:
  `"F# Dorian"` in, `"Gb Dorian"` out. Every read already said this; the write
  result was the one that disagreed.

### Error and warning text

`Error executing tool 'ppal-update-clip': <reason>` is now `Error: <reason>`,
and no warning carries a tool-name prefix any more. Anything matching on that
text needs updating.

## Calls that act differently in 2.4

These change what a call does, not only what it reports. Most turn a guess into
a refusal, but the first two decide which locators a call deletes.

**A locator delete removes every locator you name.** `locatorName` is now one
more target, not a fallback: `locatorTime: "5|1", locatorName: "Chorus"` deletes
the locator at 5|1 _and_ every locator named Chorus. 2.3 ignored the name when
an id or time was given. An id and a time sent together are both deleted too.

**A locator id is Live's own id now.** `ppal-read-live-set` used to report
`locator-0`, a position in the list that shifted whenever an earlier locator was
added or removed. It now reports Live's id (`"27"`), which stays with the
locator, and `locatorId` and `loc:` take it back (`loc:27`). A locator named
with nothing but digits reads as an id, so its `position` falls back to one. The
old `locator-N` ids are not accepted, in `locatorId` or after `loc:`, and **a
delete by one fails without an error**: it answers
`detail: "nothing to delete: no locator with id \"locator-3\""` with no `ok`,
and deletes nothing. Re-read ids from `ppal-read-live-set`.

**A device moved or copied to a bare track or chain lands last.** A `toPath`
like `t1` or `t0/d0/c1` puts it at the end; 2.3 put it first. Use `t1/d0` to put
it first.

**Every target needs its own destination.**

- `ppal-update-device` pairs `toPath` with its targets. `path: "t0/d0,t0/d1"`
  with `toPath: "t2"` is refused; send `toPath: "t2/d+,t2/d+"`.
- `ppal-duplicate` with several sources needs one `toPath` each, except a bare
  `[5|1]` for clips. A list that doesn't divide across the sources is refused
  before anything is copied; 2.3 warned and dropped the extra sources. A scene
  with a `toPath` that isn't an arrangement position is refused.
- `ppal-update-clip` refuses one track-qualified `toPath` (`t0/s1`, `t0[5|1]`)
  for several clips. A bare `[5|1]` still moves every clip. `toPath` and the
  deprecated `toSlot` sent together are refused too; 2.3 warned.

**More params split on commas.** With more than one target, these take one
comma-separated value per target: `sampleFile`, `timeSignature`, `start`,
`length`, `firstStart`, `quantizePitch`, `inputRoutingType` and the other three
routing params, `sendReturn` and `mappedPitch`. Write a comma inside a value as
`\,` (`"Kick\, Hard.wav"`). `\,` now reads as a plain comma even with one
target; 2.3 kept the backslash.

**Naming a target twice acts on it once, at the last mention.** `ppal-delete`
and `ppal-update-live-set` now work like `ppal-update-clip` and `ppal-playback`:
the earlier mention's entry says `named again as "t8/s0" later in this call`.
2.3 used the first mention. Likewise, when `params` entries reach the same
device param, only the last is written, and the earlier ones come back
`ok: false`.

**`ppal-select` switches the view.** Selecting a clip, clip slot or arrangement
position shows Session or Arrangement to match, unless you pass `view`.

## Every target gets its own entry in 2.4

A call naming several targets answers with one entry per target, in the order
you named them. A target where nothing landed holds its place as
`{id or path, ok: false, detail}`, and what used to be a whole-call warning is
now a `detail` on the entry it's about. Check for `ok`, not for a missing entry.

The read tools answer this way too: `ppal-read-clip`, `-track`, `-scene` and
`-device` take comma-separated `id`/`path` lists, and a call naming two or more
targets returns an array in request order, with a target that couldn't be read
holding its slot as `{id or path, ok: false, detail}`. Naming one target still
returns the object on its own.

**A read now says it on the target's own entry, not in a warning.**
`ppal-read-clip` used to answer an empty clip slot with
`{id: null, type: null, name: null, path}` and a warning. Naming that slot on
its own is now an error (`no clip at t0/s3`), and in a list the slot holds its
place as `{path, ok: false, detail}`, so check for `ok`, not for `id: null`. A
read that landed but couldn't produce part of the answer carries a `detail` on
that target's entry and no `ok`: `ppal-read-track` for a send count that doesn't
match the Set's return tracks and for a track with more than one instrument,
`ppal-read-device` for why a drum pad or drum chain has no drum map of its own.

**Every write tool now answers the same way, and `ppal-delete` has no `deleted`
field.** `ppal-update-track`, `-scene` and `-device` used to drop a target they
couldn't reach and warn. They return an entry for every target named, in order,
with a failed one holding its slot as `{id or path, ok: false, detail}`, so
`update-track` with `path: "t0,t99"` is now a two-entry array. `ok` appears only
on a skip, never on a success. On `ppal-delete`, `deleted: true` is gone
(`deletedPath` already says the object was removed) and `deleted: false` is now
either `ok: false` with a `detail`, or, for a target that was already gone,
`detail: "nothing to delete"` with no `ok`. Check for `ok`, not `deleted`.

**`ppal-update-clip` and `ppal-duplicate` answer the same way.** update-clip
returns an entry for every id or path you named, in order: one whose path held
no clip, whose id doesn't exist, or whose update failed partway holds its slot
as `{id or path, ok: false, detail}`, so `path: "t0/s0,t0/s99"` is a two-entry
array. A clip that was updated but not as asked (a move Live turned down, a
destination another clip in the call claimed, a take-lane leftover, a split a
lane clip can't take) carries a `detail` beside its normal fields and no `ok`;
those used to be warnings. So does a param the clip could do nothing with
(`notes` or `duplicateLoop` on an audio clip, `gainDb`, `pitchShift`, `warpMode`
or `warping` on a MIDI one, `firstStart` on a clip that isn't looping), and
where that was everything you asked of the clip, its entry is `ok: false`. A
refused move with nothing else asked for that clip landed nothing, so it is
`ok: false`. A clip another clip in the call was headed onto no longer reports
`deleted: false` when it survives; it carries a `detail` instead (and is
`ok: false` when that move was all you asked of it), and `deleted` appears only
as `true`. A clip named twice gets one entry per mention: the update runs as the
last mention asks, and the earlier ones point to it. A `name` or `color` list
pairs with the targets you named, so a skipped one keeps its place in the list
instead of shifting the names after it onto the wrong clips, and every piece a
split cuts a target into takes that target's name. `ppal-duplicate` likewise
returns one entry per destination you named, with a destination no copy landed
at holding its slot as `{path, ok: false, detail}` instead of dropping out of
the array. A track or scene copy names no destination, so a failed one holds its
slot under its source instead, as you sent it:
`{id or path, ok: false, detail}`.

That covers device, chain and drum-pad copies too. A destination that used to
drop out of the array with a warning now keeps its slot as
`{path, ok: false, detail}`, spelled the way you wrote it in `toPath`, and a
source that can't be copied at all reports the same `detail` on every
destination it was given. A copy that landed but isn't what you asked for (a
chain short a device, a pad copy that layered onto chains already there) carries
a `detail` and no `ok`.

**`ppal-duplicate`'s remaining warnings moved onto the copy's entry too.** A
`routeToSource` copy says what it did to the source (armed it, set its input to
`"No Input"`, or why it couldn't route at all) on the new track's own `detail`,
and a track copy that had to drop the Producer Pal device says so there. A
copied chain carries the sends the destination rack had no return chain for, and
its source rack's macro mappings not coming along. A refusal to copy a chain
between racks of different kinds now names both in words (`an instrument rack`,
`a drum rack`) instead of Live class names like `InstrumentGroupDevice`. What is
left as a warning is only what no entry can carry:
`count ignored: <what> copies go one per toPath`, and
`withoutClips/withoutDevices ignored: routeToSource always copies without clips and devices`
(one line for the pair, naming only what you sent).

**`ppal-create-clip` answers per destination named.** A `path` list mixing clip
slots and arrangement positions used to come back clip slots first and the
arrangement after; it now comes back in the order you named them, and `name` and
`color` pair with that place. A destination that got no clip (a slot named again
later in the call, a track that won't take the clip, a create Live declined, a
take lane past the cap, one the request ran out of time for) used to drop out of
the array with a warning, and now holds its slot as `{path, ok: false, detail}`.
Where that was the only destination you named, the reason comes back as the
call's error instead of an empty array.

It says the rest on the clip's entry too: a `firstStart` sent without
`looping: true` used to warn (and, with `looping` left out, was dropped without
a word); the created clip now carries
`detail: "firstStart ignored: set looping: true to use it"` and no `ok`, since
the clip was made. A `firstStart` at or past the region's end, also dropped
without a word, now reads `firstStart ignored: past the clip's content end`, as
on update-clip.

**`ppal-create-device` keeps a failed path's slot.** It used to drop the path
and warn, and threw when every path failed. A call naming two or more paths now
returns one entry each, in order, with a path it couldn't create at holding its
slot as `{path, ok: false, detail}`, including when that is all of them. A
single path still throws. Its refusal also names the cause when Live gives none:
an instrument aimed at a chain that already has one reads
`could not insert "Operator" at end in path "t3/d+": the destination already has an instrument, and only one is allowed`.

The device tools' `params` hold **one entry per param you sent**, in order. A
param nothing was written to comes back as `{name, ok: false, detail}` with no
`value`; one whose value Live changed on the way in (a clamp, the nearest step
of a coarse ladder) carries the value it reads as plus a `detail`. Key off
`value`, not the entry's presence.

**`ppal-update-device` reports a param the object can't take on its entry.**
`gainDb`, `pan`, `mute`, `solo`, `sends` and the rest sent to an object with no
use for them used to warn once per param. The target's entry now carries
`detail: "gainDb, pan not applicable to a device"`, and where they were
everything you asked of it the entry is `ok: false`, and a lone target throws. A
`sends` entry naming no return chain of the rack is that send's own
`{return, ok: false, detail}` under the chain or pad it was sent to, matching
how `ppal-update-track` reports a send a track can't take (no mixer, no sends,
no send for that return).

**`ppal-update-track` reports a send that names no return track the same way.**
A `sendReturn` (or a `sends` entry) matching no return track of the Set used to
be one warning for the whole call. Every track you named now carries
`{return, ok: false, detail: 'no return track matching "Verb" (Available: A-Reverb, B-Delay)'}`
in its `sends`, with the return spelled the way you wrote it.

**A color Live snapped to its palette lands on the target's entry.** Live keeps
about 70 colors and snaps anything else to the nearest one. That used to be a
warning; `ppal-create-track`, `ppal-create-scene`, `ppal-create-clip`,
`ppal-update-track`, `ppal-update-scene` and `ppal-update-clip` now put the
color it landed on in that target's own entry, with
`detail: "color #FF0000 is not in Live's palette; landed as #FF3636"` and no
`ok`, since the color was set. A color that lands exactly as asked says nothing
at all, so `color` in a result always means "not what you sent".

**The rest of update-device's and update-track's warnings moved onto entries.**
A refused move (a chain, the Producer Pal device, a drum pad in another rack, a
destination past the end), a `macroCount` rounded up to the next even number, a
chain trim a device move left behind or carried, a stacked pad's per-layer
settings, and an `abCompare` or `macroVariation` the device doesn't have are all
`detail` on the target's own entry now. It is `ok: false` where they were
everything you asked of that target, and a lone target throws. Same for
`ppal-update-track`: `monitoringState` on a track that can't be armed, input
routing on a group or return track, and a routing name the track doesn't have.
`wrapInRack` throws instead of returning `null` when it can't wrap anything, and
names each device it dropped on the new rack's `detail`. It also refuses any
other update arg (`params`, `macroCount`, `color`, `mute`, ...) instead of
dropping it; only `name`, `toPath` and `focus` go with a wrap, plus args that
ask for nothing (`force`, or an empty `params`, `actions` or `sends`). A
`macroVariationIndex` that contradicts its `macroVariation` (sent alone, missing
for `load`/`delete`, or sent beside `create`/`revert`/`randomize`) is refused
before anything is written.

**`ppal-delete` entries no longer carry `type`.** You sent it, so the entry
doesn't repeat it. Pair entries to targets by position, as everything else does.

**`ppal-update-live-set` reports `scale` only when Live stores a different
spelling** than the one you sent, with a `detail` saying why (`"F# Dorian"` in,
`"Gb Dorian"` out). A scale stored the way you asked for it, and `scale: ""`
disabling it, now say nothing. The respelling note left `$meta`, which keeps
only the "applied"/"disabled" line. `scalePitches` is now a comma-joined string
(`"C,D,E,F,G,A,B"`), as `ppal-read-live-set` already returned it; the write
result used to return an array.

**`ppal-create-clip` reports an audio clip's `warping` only when Live didn't
settle on the state you asked for.** Omit `warping` and it still comes back,
since Live chose it. `length` is unchanged: an audio clip's region comes from
the sample, never from your argument.

**`ppal-select` refuses a comma-separated `path`.** It takes one target per
call, because Live holds one selection, and now says so instead of complaining
that the path isn't a track or scene. `ppal-context`'s `name` and
`ppal-live-api`'s `path` take one value each for the same reason.

**Two move reports moved onto entries too.** A device copy Live turned down now
names what Live objected to on its destination entry, after the
`could not be moved to "t0/d1"` the `detail` already carried:
`the destination already has an instrument, and only one is allowed`. And a
`ppal-update-clip` move into an occupied slot carries
`detail: "overwrote the existing clip at t1/s0"` on the moved clip's entry.

**`ppal-playback`'s clip actions answer per target named.** `play-session-clips`
and `stop-session-clips` used to report only `playing`, and quietly warned past
an id they couldn't use. They now carry a `clips` array with one entry per `id`
or `path` you named, in order: `{id, path}` for a slot they acted on, and
`{id or path, ok: false, detail}`, spelled the way you wrote it, for one that
named no session clip, or no clip slot. A slot you named twice (once by id, once
by path) is still acted on once, at its last mention, and the earlier entry says
so in a `detail`. Naming a single target that fails is now an error instead of a
warning, and a call where every target failed reports `playing` as it found it
rather than claiming a launch. The other actions are unchanged and have no
`clips`.

**A call naming one target that can't be done now throws** instead of returning
an empty array with a warning. `ppal-update-track path="t99"` is an error, as is
an update-clip or duplicate call whose one target got nothing done; deleting
something already gone is not, since nothing was left to do.
`ppal-update-live-set`'s locator result also carries prose in `detail` now, in
place of slugs like `locator_not_found`.

**`ppal-update-live-set` refuses a `scale` it can't read.** A misspelled root or
scale name used to be dropped with a warning while the rest of the call landed,
which read as a success. It is now an error, raised before anything in the call
is written, naming the roots and scale names Live accepts. `tempo` in the same
tool has always worked this way.

## Reads changed in 2.4

- **`instrument` names what an Instrument Rack holds.** `ppal-read-track` and
  `ppal-read-live-set` report `Instrument Rack (Operator, Wavetable)`, not
  `Instrument Rack`. Match on the start of the string.
- **Reads round to Live's display precision.** Tempo, pan and sends are rounded
  like gain, and a tiny value no longer arrives as a numeric string.
- **`ppal-library` shows what Live's browser shows.** `findSimilar` results
  carry `distance` (lower = closer, no fixed range) instead of `similarity`.
  Library-wide searches leave out copies inside other installed Live versions
  and files Live's All search hides; pass `inFolder` or `source` to reach them.

## Explanations are `detail` in 2.4

Every explanation on a result entry, from any tool, is `detail`, and no result
carries a `reason` key. That includes 2.3's `{name, reason}` for a param nothing
was written to, now `{name, ok: false, detail}`, and the `reason` on locator and
`ppal-library` results. `ok: false` alone says a target failed.

## Write results say less in 2.4

**A write reports only what didn't land as asked.** A value you sent that Live
kept is no longer echoed back, so a result with nothing but an `id` and `path`
means every write in the call worked. What still comes back is a value Live put
somewhere else, read off the object and carrying a `detail` that names the
fields it applies to ("gainDb, pan read back as shown, not as sent"), plus state
that governs what the call did.

| Tool                         | Gone when the write landed                      | Still there                                                                      |
| ---------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------- |
| `ppal-update-track`          | `gainDb`, `pan`, `leftPan`, `rightPan`, `sends` | `panningMode: "split"`, when you set a pan param in split mode without naming it |
| update-device, create-device | a `params` entry's `value` for a bare number    | `{id, name}` for that entry; the value for a unit, enum label, or note name      |
| `ppal-update-device`         | a chain's `gainDb`, `pan`, `sends`              | `{id, path}`, plus a `detail` when one applies                                   |
| `ppal-update-live-set`       | `tempo`, `timeSignature`, `scale`               | `scale` plus a `detail`, when Live spells it its own way                         |
| `ppal-playback`              | `startTime` you sent as a bar\|beat             | `startTime` you didn't send, or that a `loc:` name resolved to                   |

Two things moved rather than vanished. A `sends` array now holds only the sends
Live didn't give the level you asked for, so no `sends` means every one landed;
one nothing could be written to, a send a rack macro owns included, keeps its
slot as `{return, returnId, ok: false, detail}`. And a write the object can't
take is refused on its own entry now. On a track: `pan` sent in split panning
mode, `leftPan`/`rightPan` sent in stereo, a gain or pan a rack macro owns,
`mute`/`solo` on the main track, and `arm` on a track that can't be armed. On a
chain or drum pad in `ppal-update-device`: a gain or pan a rack macro owns,
which used to be a `WARNING:`. The entry carries a `detail`, and is `ok: false`
when that was everything you asked of it, and then a call naming only that
target errors. Setting one of those switches to off is a `detail` only, since
it's already off.

**Nested writes count.** When every send, `params` entry or action on a target
failed and you asked nothing else of it, nothing landed. The target is
`ok: false` with a `detail` that includes `no send landed`, `no param landed` or
`no action landed` and names each failure, and a call naming only that target
errors. It used to come back as a normal entry holding only failed nested
entries.

**`ppal-update-live-set`'s locator results stop echoing your arguments.** A
create reports `{operation, id}`; a rename, and a delete by id or time, report
the id of the locator they touched; a delete by name keeps its `count` and the
name it matched. The `time` and `name` you sent don't come back.

`operation` also answers in the words the schema publishes: `create`, `delete`
and `rename`, not `created`, `deleted` and `renamed`. A skip still reads
`skipped`, with `ok: false`.

A locator call that needed no work isn't a skip any more. A delete of a locator
that isn't there answers `operation: "delete"` with
`detail: "nothing to delete: ..."`. A create where a locator already is answers
`{operation: "create", id, detail}` for the one there, and `existingId` is gone.
A create that sends a different `locatorName` doesn't rename that locator: its
entry is `ok: false` and points to `rename`. A lone locator refusal
(`ok: false`) is the call's error when locators were all it asked for. Sent
beside `tempo`, `timeSignature` or `scale`, it's an `ok: false` entry instead,
where it used to be an error for a stalled playhead. A delete by name that
stalls after deleting some isn't a refusal: it answers `count` for those it
deleted and a `detail` saying why it stopped.

**`ppal-playback` stops reporting the scene's name.** A `play-scene` answers
`{id, path}` for the scene it fired; the name it never changed is a read, so
`ppal-read-scene` is where it comes from now.

**`ppal-read-device` drum pads drop `note`.** A pad reports its `pitch` (`C1`,
or `*` for the catch-all) and no longer the MIDI number beside it. Pads are
addressed by pitch (`pC1`); if you need the number, convert the pitch (C1 = 36).

**`ppal-library` with one `searches` entry answers like a plain search.** One
entry needs no grouping, so the result is `{items, ...}` rather than
`{results: [{label, items}]}`. An empty `searches: []` is refused up front
instead of quietly running the top-level filters.

**A deprecated index names the path you should have sent.** `trackIndex: 3` now
warns `use "path" instead (e.g. path: "t3")` rather than naming `path` alone.

**Two whole-call warnings moved onto the entry.** `ppal-select`'s
`openPluginWindow` on a device that isn't a VST/AU is a `detail` on
`selectedDevice`; a clip that landed on a take lane says so on its own entry
(`expand the take-lanes arrow on the track header in Live to see it`), and a
copy `ppal-duplicate` had to re-create says where it landed and what that cost
on the copy's entry.

**An arrangement write says what it ran over.** Creating, moving or lengthening
a clip into a range another clip occupies overwrites it, as it always has. What
is new is that the written clip's entry carries a `detail` naming what that
cost: `overwrote the clip at t0[4|1]`, `shortened the clip at t0[4|1]`, or
`split the clip at t0[1|1] into t0[1|1] and t0[4|1]`, several joined with `; `.
The whole-call warning `N clips on t0 moved to the same position` is gone, and
so are the four warnings about an unlooped audio clip that couldn't reach the
`arrangementLength` you asked for. That clip's entry now says
`arrangementLength unchanged: the audio file has no more content to show`, or
`arrangementLength landed at 2bar: ...` when it grew part of the way. Where the
unchanged length was everything you asked of the clip, its entry is `ok: false`,
and a lone target throws. A script matching on any of that warning text needs to
read the entries instead.

**A copy a later copy landed on reads like update-clip's.** `ppal-duplicate`
marked one `overwritten: true`. A copy the later one covered whole is now
`{path, deleted: true, detail}` (plus `created` when it made scenes), as
`ppal-update-clip` reports a clip another was moved onto. One that lost only
part of itself still exists, so its entry names the piece that is left, a new
`id` and `path`, with a `detail` saying it was trimmed. Read `deleted` instead
of `overwritten`.

`ppal-select`'s result is unchanged: what it reports is the selection it made.

**A clip destination past the last scene makes the scenes up to it.**
`ppal-create-clip` always did; `ppal-update-clip`'s `toPath` and
`ppal-duplicate`'s `toPath` used to refuse one ("destination t1/s20 does not
exist", "no clip slot there") and now create the same way. Whichever tool made
them, that entry carries a `created` field naming them (`created: "s8-s9"`); a
destination that then failed names them in its `detail` instead. And a
destination past the auto-create cap is still refused. `ppal-update-scene` is
unchanged: its `path` names a scene to update, not a place to make one, and a
path past the last scene is refused with `ppal-create-scene` named in the
reason.

**A clip slot that already holds a clip is replaced.** `ppal-create-clip` used
to refuse an occupied slot ("a clip already exists at t0/s0") and now deletes
what was there, the way `ppal-duplicate` and `ppal-update-clip`'s `toPath`
already do. The new clip's entry says so, with
`detail: "overwrote the existing clip at t0/s0"`.

**An arrangement position names the clip covering it.** As a target, `t0[5|1]`
used to find only a clip starting at bar 5. It now finds the clip playing there,
even one that started earlier. As a destination it still means where the new
clip starts.

**`wrapInRack` puts every device in one chain.** The devices you name land in
series in a single chain, the way Live's Group (Cmd/Ctrl+G) does it: MIDI
effects, then the instrument, then audio effects, each kind in the order you
named them. 2.3 gave each device its own chain, even when wrapping only effects.
`deviceCount` is the number of devices in that chain. A `toPath` with no index
(`t2`, `t2/d+`) appends the rack; 2.3 put it first.

### Results name what a call had to make first

A path that reaches past the end makes the objects below it, and the entry now
says which: `created: "c2-c3"` for rack chains on `ppal-create-device` and
`ppal-update-device`, `created: "l1-l3"` for take lanes on `ppal-update-track`
(it used to be `created: true`, naming only the lane you asked for), and
`created: "s5-s7"` for the scenes a `ppal-create-scene` padded a gap with.

`ppal-update-device` also reads `macroCount` back off the rack instead of
assuming the write took: a count that didn't land reads
`detail: "macroCount landed at 6, not 4"`. Lowering the count hides macros but
keeps their mappings, and the entry says which mapped macros were hidden
(`detail: "macro 7 hidden; its mapping is kept"`).

### Chains say `chain`, not Live's class name

A chain's `type` was Live's class name, `Chain` or `DrumChain`. It is now
`chain` or `drum-chain`, matching the lowercase words every other `type` field
already used. A script switching on the old spelling needs the new one.

Errors and warnings dropped their Live class names too:
`is not a track (found Scene)` now reads `(found scene)`. The few that printed a
raw Live path (`live_set return_tracks 0`) print the path you wrote instead.
`ppal-update-device` says it that way on the target's own entry as well:
`not applicable to a drum pad chain` and `cannot update a track` where they used
to read `DrumChain` and `Track objects`.

## Calls that act differently in 2.5

**`ppal-update-clip` refuses more of what 2.4 guessed at.** `arrangementSplit`
and the deprecated `split` sent together are refused, as is a `toPath` it can't
read; 2.4 warned. A `slot` or `toSlot` with more than two parts (`"1/2/3"`) is
refused instead of using the first two. A malformed `arrangementSplit` (bad
format, too many points, no valid points) is refused before anything is cut; 2.4
warned.

**`ppal-duplicate` and `ppal-update-device` refuse a `toPath` entry they can't
read.** 2.4 skipped just that destination and copied or moved the rest, with a
`detail` such as `not moved: invalid toPath`. The whole call is now refused
before anything changes. An entry that reads but can't be applied (no rack
there, a move Live turned down) still skips only its own destination.

**`ppal-create-clip` writes a slot or arrangement spot named twice once, at the
last mention.** 2.4 gave the earlier mention `{path, ok: false, detail}`. It is
now `{path, detail: 'named again as "t8/s0" later in this call'}` with no `ok`,
as for the other tools that work this way, and only the last mention is written.

**A call that names its target twice is refused.** Every tool that takes both
refuses the pair with one message, even when they agree:
`path names the clip on its own - don't send trackIndex or sceneIndex with it`.
Send one.

- `path`, `slot` or `devicePath` with `trackIndex` or `sceneIndex`:
  `ppal-read-clip`, `ppal-create-clip`, `ppal-select`. `ppal-read-clip` and
  `ppal-create-clip` used to warn and use the path; `ppal-select` refused only
  when the two disagreed.
- `slots` or `path` with `sceneIndex` on `ppal-playback`'s `play-scene`: refused
  only when they disagreed.
- `slot` with both `trackIndex` and `sceneIndex` on `ppal-create-clip` used to
  warn. A `slot` list with a bare `trackIndex` still works.
- `takeLane` with a path that already names a lane (`t0/l2`) on
  `ppal-create-clip` and `ppal-duplicate` used to warn and use the path.
- `ppal-read-track`, `ppal-read-scene`, `ppal-create-track` and
  `ppal-create-scene` already refused; only the wording changed.
- A published param sent with the deprecated spelling it replaced was already
  refused. It now reads the same way, for example
  `path names the clip on its own - don't send slot with it (slot is deprecated)`:
  `path` and `slot`, `toPath` and `toSlot`, `arrangementSplit` and `split`,
  `startTime` and `startLocator` (and the loop pair), `arrangementStart` and
  `locator`, and a `toPath` with a position in it beside `arrangementStart`.
- `deviceName` beside its `device` alias on `ppal-create-device`. 2.4 quietly
  used `device`.
- `id` beside `ids` (or a tool's own spelling such as `clipId`), and `path`
  beside `paths`. 2.4 used the first and warned about the other when the values
  differed, and said nothing when they matched; every tool that takes them now
  refuses, whatever the values, including the update, delete and duplicate
  tools, before anything changes.

**A param that only another action, mode or type reads is refused.** 2.4 ran the
call and ignored it, usually without a word, or warned. A blank one, an empty
list and a switch set to `false` count as not sent. The error names the param
and where it applies.

- `ppal-library`: `similarTo` without `action: "find-similar"` (it ran a plain
  search), and the top-level filters (`query`, `tags`, `kind`, `type`, `source`,
  `inFolder`, `sort`, `limit`...) beside `searches`. Put the filters in each
  search.
- `ppal-playback`: `startTime`, `loop`, `loopStart`, `loopEnd` and their locator
  spellings on a session action (`play-scene`, `play-session-clips`,
  `stop-session-clips`), and `id`, `path`, `slots` or `sceneIndex` on an
  arrangement action. 2.4 warned and ran.
- `ppal-context`: `name` and `description` outside `scope: "memory"`, `force`
  outside a project or global write, and `action: "delete"` on the project or
  global scope.
- `ppal-duplicate`: `count` or `withoutClips` on anything but a track or scene,
  `withoutDevices` or `routeToSource` on anything but a track, and `transforms`,
  `toSlot` or `takeLane` on anything but a clip.
- `ppal-update-live-set`: `locatorId` on a `locatorOperation` that creates, and
  `locatorId`, `locatorTime` or `locatorName` with no `locatorOperation`.
- `ppal-update-device`: `macroVariationIndex` unless `macroVariation` is `load`
  or `delete`.
- `ppal-live-api`: `property`, `method`, `args` or `value` on an operation type
  that doesn't read it, named as `operations[N]`.

**An update call that sends nothing to write is refused.** `ppal-update-clip`,
`ppal-update-device`, `ppal-update-track`, `ppal-update-scene` and
`ppal-update-live-set` used to answer with the targets as if something had been
written. Now
`nothing to update: id and path only name the scenes; also send a param to change`.
`focus: true` and a take lane path that adds a lane (`t0/l+`) count as a write.
`force`, a switch set to `false` and a blank `toPath`, `toSlot`,
`arrangementStart`, `arrangementLength`, `arrangementSplit` or `split` do not.
`ppal-update-live-set` has no targets, so it says
`nothing to update: send a param to change`.

**Values Live would quietly change are refused up front.**

- A `length` of zero (`0bar`) on `ppal-update-clip`.
- A `timeSignature` whose denominator isn't a power of two (`4/3`, which Live
  would turn into 4/2), on `ppal-create-clip`, `ppal-update-clip`,
  `ppal-create-scene`, `ppal-update-scene` and `ppal-update-live-set`.
- An arrangement position past the last one Live allows, on `ppal-create-clip`,
  `ppal-update-clip` and `ppal-duplicate`. The error names the last position.
  2.4 failed MIDI clips with no reason, after earlier clips and take lanes had
  been made.
- A `ppal-duplicate` `count` over 25. 2.4 had no cap.

**A comma list with an empty entry is refused.** `2|1,,3|1`, and a list with
nothing in it (`,`), used to have the empty entry dropped. This covers
`arrangementSplit`, the deprecated `split` and locator lists, and nothing is cut
or moved first. A locator name can hold a comma written `\,`
(`loc:Verse\, part 2`).

**`ppal-playback` checks `startTime` and the loop bounds before it does
anything.** In 2.4 `stop` with a bad `startTime` stopped the transport, then
threw. The call now throws first and changes nothing.

**A read of several targets can run out of time.** `ppal-read-track`,
`ppal-read-scene`, `ppal-read-clip` and `ppal-read-device` now return
`{id or path, ok: false, detail: "the request ran out of time; re-run for this clip"}`
for each target they didn't reach.

A `transforms` or `preTransforms` mistake that is the same for every clip is now
refused up front, before any clip changes, by `ppal-create-clip`,
`ppal-update-clip` and `ppal-duplicate`: a duplicate selector, a note name used
as a number (`velocity = C3`), a function with the wrong number of arguments
(`rand(0, 100, 50)`), `ratchet`, `repeat`, `merge` or `split` with the wrong
arguments, or a `curve()` exponent of 0 or less. 2.4 warned and skipped that
line.

**A lone take lane that can't be written to throws.** `ppal-update-track` sent a
single lane with only params a lane can't use used to return `ok: false`. It now
throws, like any lone target. In a list it is still a skip on that lane's entry.

**`POST /config` refuses a bad body whole.** A wrong-type boolean (`"false"`, a
string) or an unknown `notation` is now a `400` that names each bad field, and
nothing is applied. In 2.4 some fields were applied before the `400`, a
`"false"` string counted as true, and a bad `notation` was ignored.

**MCP reads `null` as left out, and refuses a blank number, enum or array.**
Over MCP `name: null` used to rename a track "null" and `tempo: ""` became 0.
REST already worked this way.

**REST no longer offers `ppal-live-api` in small model mode**, matching MCP.

## Every target gets its own entry in 2.5

**`ppal-duplicate` skips a source that isn't there, and refuses what it used to
ignore.** A source whose id or path names nothing used to refuse the whole call
before any copy was made. Now it holds its slot as a skip
(`{id or path, ok: false, detail}`, one per copy it was to make) and the other
sources still copy. A skip for a clip, device, chain or drum pad, or for a scene
copied to an arrangement position, is named by its destination path (`t1[5|1]`,
`t2/d0`, `[5|1]`) when the call names one, not by the source. A path that can't
be parsed still refuses the call. `count` beside a list of destinations (several
scene positions, several take lanes) was ignored with a warning and is now
refused, the way create-track and create-scene refuse it, so the
`count ignored: <what> copies go one per toPath` warning is gone. A copy of a
track onto a take lane with `count`, `withoutClips`, `withoutDevices` or
`routeToSource` is refused too: a lane takes clips and nothing else. A track
copy's entries come back in the order the copies sit, so the one that failed
holds its own place instead of coming last.

**`ppal-duplicate` keeps every target when one fails.** A failure at one
position, track, lane or slot no longer aborts the call or loses the copies that
landed. A scene copied to the arrangement where no clip landed is
`{path: "[5|1]", ok: false, detail}` (a lone one throws), and where only some
tracks landed, the position's `detail` names each that didn't. A scene with no
clips answers `{clips: [], detail: "the scene has no clips"}` instead of a bare
`{clips: []}`. A copy that exists but couldn't be finished (say, its name didn't
apply) keeps its entry with a `detail` rather than becoming a skip.

**`ppal-playback`'s clip actions answer in `clip`, not `clips`.** One entry per
`id` or `path` you named, in order; a single target comes back unwrapped,
several as an array. The earlier entry for a slot you named twice is spelled the
way you wrote it. If Live throws on one slot, that slot gets `ok: false` with
the reason and the later slots still run. `play-session-clips` skips an empty
slot as `{path, ok: false, detail: "no clip to play"}` instead of firing it,
which would have stopped whatever its track was playing.

**A locator skip is `{id, ok: false, detail}`**, or `time` or `name` in place of
`id` for a locator you named that way, with no `operation`. 2.4 answered
`operation: "skipped"`.

## Write results say less in 2.5

**A copy a later copy lands on is left unwritten.** 2.4 reported a copy the
later one covered whole as `{path, deleted: true, detail}`. It is now left
unwritten, as `ppal-update-clip` leaves a move another goes over:
`{path, detail: "overwritten later in this call by <where>"}`, with no `ok`. One
that loses only part of itself is still written first, so its entry says
`shortened by <where> later in this call`, and names the piece that is left, a
new `id` and `path`. Nothing is `deleted: true`. Read `detail`, not `deleted`.

**More per-target facts moved onto entries.** These used to be warnings; each is
now `detail` on the target's entry, and `ok: false` where it was everything
asked of that target:

- `ppal-create-device` refuses an index past the end of the chain (`t0/d9` on a
  two-device track), as `ppal-update-device` does, instead of appending.
- A `sends` entry a later one replaced.
- An `arrangementLength` ignored for a re-created `ppal-duplicate` copy.
- Transforms for the other kind of clip (`gain` on MIDI, `velocity` on audio).
  `ppal-create-clip` says the same, and which params the new clip can't use, on
  the created clip, never as `ok: false`.

An audio clip's unparseable `transforms` now refuses the clip, so no other param
lands, like a MIDI clip's.

**`ppal-update-track` take lane entries don't repeat `name`.** A lane named as
asked gets `{id, path}`; `name` comes back only when Live kept a different one,
or picked one for a lane you made without naming it.

**A clip that lands on a take lane no longer says how to see it.** The
`expand the take-lanes arrow on the track header in Live to see it` detail is
gone from `ppal-create-clip` and `ppal-duplicate` entries; a copy
`ppal-duplicate` had to re-create still says where it landed and what that cost.

**`ppal-update-live-set` scale writes no longer return `$meta`.** The
"applied"/"disabled" line said the same thing every time.

### Results name the take lanes they made

Take lanes are named the same way by every tool that writes to one:
`ppal-create-clip`, `ppal-update-clip` (a move) and `ppal-duplicate` (a clip, or
a track copied onto a lane) put `created: "l0-l2"` on the entry when they filled
in lanes below the one you named. `ppal-duplicate` of a track onto a lane used
to say `created: true`; it now names the lanes like the rest. A lane can't be
removed, so the entry keeps `created` when a later step fails.

### Ignored params read `X ignored: reason`

Whole-call warnings and per-entry details name what they ignored the same way:
the params joined with `, `, never `/`, then `ignored:` and the reason.
`ppal-update-device`'s `gainDb, pan not applicable to a device` is now
`gainDb, pan ignored: can't be set on a device`, and
`not applicable to a drum pad chain` is
`ignored: can't be set on a drum pad chain`. The `routeToSource` warning reads
`withoutClips, withoutDevices ignored: routeToSource always copies without clips and devices`.
Params a take lane or a clip can't use read
`a, b ignored: a take lane takes only name` and
`a, b ignored: the clip is MIDI`. A script matching on the old text needs the
new.

## Reads changed in 2.5

- **Return, main and group tracks carry no clip counts.** `ppal-read-track` and
  `ppal-read-live-set` leave out `sessionClipCount` and `arrangementClipCount`
  for them; both were always 0.
- **`ppal-live-api` `results` is one bare value per operation**, in order. In
  2.4 each was `{operation, result}`. If an operation throws partway, the call
  returns the results of the ones that ran, plus `failed: {index, detail}` for
  the one that threw, and runs nothing after it. A throw on the first operation
  is still an error, since nothing changed. A malformed operation refuses the
  whole call, named `operations[N]` (from 0). See
  [Results](/guide/rest-api#results).
- **`ppal-read-clip` has no `view`.** `path` says it: `t0/s3` is a session slot,
  `t0[5|1]` an arrangement position.
- **`ppal-library` leaves out what Live hides in plug-in preset folders.**
  Sample libraries that plug-ins install in `Audio/Presets` (Serum 2's, say) no
  longer turn up in library-wide searches, tag counts and the like, as in Live's
  browser. Pass `source: "preset-folder"` to reach them. Plug-in presets there
  stay listed, as `source: "plugin"`. A search, `find-similar` or
  `find-duplicates` that left matches out says so in `note`.
- **`ppal-read-device` rack `macros`** is `{count, mapped, hiddenMapped?}` with
  the remote script (`mapped` and `hiddenMapped` are 1-based macro numbers, the
  latter past the visible `count`). `hasMappings` is gone then; without the
  remote script it stays.
- **`transformed`** on `ppal-create-clip` and `ppal-update-clip` counts only the
  notes a transform changed, and `deletedNotes` counts the ones it removed. In a
  transform, `clip.duration` is the region's length on create-clip too, as it is
  on update-clip: for `start:"5|1"` and `length:"1bar"` it was the region's end,
  5 bars.

## Enum values are kebab-case in 2.5

The values we define for `ppal-library`'s `action`, `source` and `sort`, and for
`ppal-live-api` operation types, are kebab-case: `list-tags` (was `listTags`),
`find-similar` (was `findSimilar`), `sample-folder` (was `sampleFolder`),
`use-count` (was `use_count`). The old spellings still work as input, without a
warning, but results echo the new ones, so a script comparing a result's
`source` or an operation's `type` needs them. `ppal-live-api`'s `getProperty` is
now `get-property` and `get_property` is `get-field`. Values Live owns (scales,
views, quantize grids, device names) keep Live's spelling.

## Library and device reads changed in 2.6

- **`ppal-library` search items leave out what the item's `path` or your filters
  already say.** `name` and `folder` go when they are the last two segments of
  `path`, `useCount` when 0, and `kind` and `source` when they match the
  search's own filter. A script reading `item.name` should fall back to the last
  segment of `path`, and treat a missing `useCount` as 0. Only `search` trims;
  `find-similar` and `find-duplicates` return full items.
- **`stalenessRisk` is now `stalenessNote`.** It was an object of timestamps and
  sizes. It is a plain sentence saying recent plug-ins and samples may be
  missing until Live restarts, and it is still left out when there's no risk.
  With the remote script running, `list-plugins` reads Live's browser and never
  carries it.
- **A search that hit its `limit` returns `more` and `nextOffset`.** Pass
  `nextOffset` back as `offset` for the next page. Both are left out when
  nothing lies beyond. `list-plugins`, `list-tags` and the `list-categories`
  drill-down carry `more` too, but can't be paged: raise `limit` or add a
  filter.
- **`ppal-read-device` says a repeated option list once.** In `param-values`, a
  list of 3 or more `options` shared by two or more params moves into the
  device's `optionLists`, and each of those params carries `optionList` (a key
  such as `L1`) in place of `options`. An On/Off param lists no `options`: its
  `value` is `On` or `Off`.
- **A rack's unused hidden macros are not listed in `parameters`.** A macro past
  the visible `count` that nothing maps to is left out. A write can still name
  any macro.
- **Colors land on the closest palette swatch by perceived color**, where Live
  snapped by raw RGB. A request off the palette still comes back with the
  swatch's `color` and a `detail`; the swatch may differ from 2.5's.

## Calls that act differently in 2.6

**`ppal-library` `search` needs a query or a filter.** `query`, `tags`, `type`,
`deviceKind`, `source`, `inFolder`, or a `kind` other than `audio` count. A bare
search, or a bare entry in `searches`, refuses the whole call before any search
runs; 2.5 listed the library's first files. `find-similar` and `find-duplicates`
are not searches in this sense. `limit` on `search` is capped at 200
(default 50) and a larger value is clamped without a note; the other actions
keep the 1000 cap.

**A notation string that makes over 10,000 notes is refused**, and so is a
single repeat (`*20000`) or bar range over 10,000. Split it across clips.

**`force: true` works only after a guard has warned about that target.** It
applies to the pad sample swap in `ppal-update-device` and the overwrite guard
in `ppal-context`. A `force` sent before any guard fired is ignored: the call is
skipped or refused as without it, with a note starting `force:true ignored` in
front. Send the call as it was, read what would be lost, then repeat it with
`force`.

**String values are trimmed**, whole or as a list entry: `name: " A "` stores
`A`. A value of only spaces reads as `""`.

**A write to an inactive device param still lands, and says so.** A param with
no effect in the device's current mode (a synced LFO's Hz rate, say) takes the
write; its entry gets the `detail`
`inactive in the device's current mode, so it has no effect until that changes`.

**`sends` is refused beside `sendGainDb` or `sendReturn`** (`ppal-update-track`,
`ppal-update-device`), whatever the values. Use one or the other.

**The Setup tab's Sample Folder setting and `ppal-library`'s `sample-folder`
source are gone** (2.6.0). Add the folder to Places in Live's browser instead:
`ppal-library` finds its files under `source: "user"`, once Live has been
restarted (it reads the library index Live saves on quit). A search sending
`source: "sample-folder"` (or `sampleFolder`) is refused, and `POST /config`
ignores a `sampleFolder` field.

**`arrangementLength` resizes the one clip in place** (`ppal-update-clip`,
`ppal-duplicate`). Lengthening a looping arrangement clip used to tile copies: a
row of clips, each with an entry after the target's. Now the clip itself grows
and keeps looping, and the target gets one entry. `envelopes` beside it is no
longer refused. An unlooped clip lengthened into the next clip now overwrites it
and says so, as a looping one always did; it used to stop short there without a
word. A take-lane clip, which used to refuse `arrangementLength`, now resizes
too; a lengthen stops at the next clip on the lane and the entry says so. A copy
`ppal-duplicate` re-creates on or off a lane takes `arrangementLength` instead
of ignoring it, and a re-created audio copy keeps the source's length.

## Memory answers changed in 2.6.0

**`ppal-context` reads and deletes memories by list, and one name answers like
any lone target.** On `read` and `delete`, `name` takes a comma-separated list
and returns one entry per name. With one name, a read returns `{name, content}`
(was `{content}`), and a missing memory is an error (was a "No memory found"
note). A delete returns `{name}`, or `{name, detail: "nothing to delete"}` when
there's no such memory, and no longer appends the memory index; call `read` with
no `name` for it. A `write` name is capped at 200 characters and can't contain a
comma.

## Results changed in 2.7

- **A drum pad move reports the pad its chains landed on** (`ppal-update-device`
  with `toPath`). The entry's `id` and `path` are that pad's. In 2.6 they named
  the pad the chains left.
- **A pad inside another pad answers as the whole pad**, for a path such as
  `t0/d0/pC1/c0/d0/pD1`. `ppal-read-device` returns the pad, with no `id`, and
  `ppal-update-device` applies pad settings (mute, solo, color, choke group,
  pitch, moves) to every layer on it; both used only its first chain. On a pad
  with several layers, per-layer settings (`name`, `gainDb`, `pan`, sends) are
  now skipped, where 2.6 wrote them to the first chain. `ppal-delete` and
  `ppal-duplicate` with `type: "chain"` took the first chain too, and now refuse
  a pad with several layers. For one layer, name it (`.../pD1/c0`).
- **A plug-in's repeated param names are numbered** when it was added with
  [full control](/guide/plugins): `Attack`, `Attack (2)`. The plain name now
  writes the first one, where 2.6 refused it and listed the ids. Param ids are
  unchanged.
- **An unwarped audio clip's `start`, `end` and `length` count its transpose.**
  A clip at +12 semitones plays twice as fast, so it reads half as long as in
  2.6. A `start` or `length` you write is taken the same way.
- **The override `detail` says `automation overridden`.** It said
  `arrangement automation overridden`. Search for the text, since a field name
  or an earlier detail can come before it.
- **`ppal-connect`'s `pluginWrappers:` line is now `companionDevices:`.**

## Calls that act differently in 2.7

**REST calls get 120 seconds, and the device's Timeout setting is gone.** 2.6
gave every call the Setup tab's Timeout, 45 seconds unless you changed it. A
timeout saved in a Live Set is now ignored: set `builtInTimeoutSeconds` (REST)
or `mcpTimeoutSeconds` (MCP, 58 by default) in `~/.producer-pal/settings.json`.
`?timeoutMs=` goes up to 120000, from 55000. Make sure your HTTP client waits
longer than the call can take. See [Tool Timeouts](/guide/timeouts).

**After a call times out, later calls can be refused with `Not run`.** While
Live is still busy with it, or the device isn't answering, a call is refused
within about 3 seconds instead of waiting out its own timeout. Over REST that is
a **200** with `isError: true`, not a 504, so a script that retries on 504
should check for it. A write that times out also holds the writes and reads
after it until Live finishes it, or for up to 55 seconds; 2.6 sent the next one
right away.

**`ppal-create-device` refuses a `deviceName` that is only part of a name.** In
2.6, `Diva` could load a device called "PPal Diva". The refusal lists up to five
similar names. Case and spaces still don't matter.

**Two names for one thing are refused**, where 2.6 used one and dropped the
other without a word:

- `searches` beside its old name `queries` (`ppal-library`)
- a routing param beside its `*Id` spelling, such as `inputRoutingType` and
  `inputRoutingTypeId` (`ppal-update-track`)
- `trackIndex` or `sceneIndex` beside an `id` that names a different track or
  scene (`ppal-read-track`, `ppal-read-scene`)

**A device moved later in its own track or chain lands where `toPath` says**
(`ppal-update-device`). 2.6 landed it one slot early, so `t0/d0` to `t0/d1` did
nothing. If your script adds one to make up for that, remove it.

**Some param values land elsewhere or are refused** (`ppal-update-device`):

- `-inf dB` sets the param's lowest value. 2.6 stopped at -70 dB on a param that
  goes lower.
- `inf dB` no longer means `-inf dB`. It sets a top end that reads `inf dB`, and
  is refused on any other param.
- A pan past the end, such as `60R`, is set to `50R` with a `detail`. 2.6
  refused it.
- On a plug-in with full control, a value in a unit the param doesn't show is
  refused in more cases: `30%` on a param that shows 0 to 1, or `500 ms` on one
  that shows Hz and note values. 2.6 wrote the number, or the nearest end.

**Writing a full-control plug-in param that has automation now overrides the
automation**, as it does for one of Live's own params, until Re-Enable
Automation or a clip relaunch. While that automation is playing, the entry says
`automation overridden`. In 2.6 the playing automation took the value back at
its next move.

**Writes that never landed no longer report success.** A chain in a MIDI Effect
Rack has no gain or pan, so `gainDb` and `pan` are refused there
(`ppal-update-device`). `arm` is read back: when Live ignores it, as it does on
an audio track with no audio input device selected, the track's entry says
`arm had no effect`.

**`arrangementSplit` is refused on a frozen track** (`ppal-update-clip`). 2.6
could report success for an audio clip and leave a piece the wrong length.

**`ppal-duplicate` guards two copies that went wrong.** An audio copy onto a
take lane is refused when a later source in the same call is on that lane and
reaches past where the copy starts, because the copy could cut it: list that
source first, or copy it in its own call. A drum pad copied onto the same pad
twice in one call is copied once, where 2.6 doubled its chains.

**Some notation is refused.** In Stark, a note takes an octave number or octave
marks, not both: `C4'` is an error, and so is a comma list of notes with octave
numbers in a voicing (`[C3, E3, G3]`). In transforms, a pitch name works only on
`pitch`, so `velocity -= C3` is an error. On an audio clip, `clip.duration` in a
transform is now the region before the call's own `start` and `length`.

**`ppal-live-api` refuses to point an object at `this_device`** with `goto` or
`set-path`. Send it as the call's `path` instead.

**Write calls that overlap no longer share an undo step** (with the
[remote script](/guide/remote-script) running). 2.6 merged overlapping calls
into one step, so a script that sends writes in parallel now needs an undo for
each call that changed something.
[A few calls are two steps](/support/known-issues#undo-redo-behavior).

## Results changed in 2.7.1

- **`ppal-read-track`'s `audio` is now `audioAnalysis`.** The include that asks
  for it is `audio-analysis`; `audio` still works.
- **Its params are renamed to match:** `analysisRange`, `analysisCompare`,
  `analysisReference` and `analysisReferenceRange`. The old names (`audioRange`,
  `audioCompare`, `audioReference`, `audioReferenceRange`) still work, with a
  warning, but sending both names of one param is refused.
- **`ppal-playback`'s `listeners` is now `analyzers`.**
- **The PPal Listener device is now PPal Analyzer.** After upgrading, the
  Producer Pal device shows **Finish installation…** until you install it.
  - Your Live Sets keep working: a PPal Listener already on a track is still
    read. The install leaves the old file in your User Library, so Live's
    browser lists both. Delete `PPal Listener.amxd` once no Live Set uses it.
    **Settings → Installation** says where it is.
  - In a saved prompt or custom Skill, change "PPal Listener" to "PPal
    Analyzer". The old name loads the old device while its file is there, and is
    not found on a new install.
- **The `mix-listening` Skill is now `audio-analysis`.** If you customized it or
  switched it off, that stops applying, with a warning: rename
  `~/.producer-pal/skills/mix-listening.md` to `audio-analysis.md`. If you
  customized the Full skills document, also change its
  `@include "./mix-listening.md"` line to `@include "./audio-analysis.md"`, or
  the section is left out.

## Deprecated params

Every param below still works and emits a deprecation warning saying what to use
instead. They will be removed in a later release.

A param that warns is not always one of these. `ppal-read-clip` and
`ppal-create-clip` take `trackIndex` and `sceneIndex` as **aliases**: names a
model reaches for on its own, folded onto `path`. They warn too, and they are
staying.

They all say the same thing: an object is named by **one `path`**, counting from
0, instead of by a scattering of index params. `t2` is the third track, `rt0`
the first return, `mt` the main track, `s1` the second scene, `t2/s1` a clip
slot, `t2[5|1]` a spot on an arrangement, `t2/l0` a take lane.

| Old                                                  | New                                                 |
| ---------------------------------------------------- | --------------------------------------------------- |
| `trackIndex` + `trackType`                           | `path`: `t2`, `rt0`, `mt`                           |
| `trackIndex: -1` on create-track                     | `path: "t+"` (append)                               |
| `sceneIndex`                                         | `path: "s2"`                                        |
| `count` on create-track / create-scene               | one path entry per object: `path: "t+,t+,t+"`       |
| `slot: "1/0"`, `slots`, `toSlot`                     | `path` / `toPath`: `t1/s0`                          |
| `arrangementStart: "5\|1"`                           | fused onto the path: `t1[5\|1]`                     |
| `takeLane: "1"`                                      | `/l0` on the path                                   |
| `locator: "Chorus"` on duplicate                     | `toPath: "[loc:Chorus]"`                            |
| `startLocator`, `loopStartLocator`, `loopEndLocator` | `startTime` / `loopStart` / `loopEnd`: `loc:Chorus` |
| `devicePath` on select                               | `path`                                              |
| `inputRoutingTypeId` and the other three `*Id`       | drop the `Id` suffix                                |
| `split` on update-clip                               | `arrangementSplit`, but see below                   |
| `sendGainDb` + `sendReturn`                          | `sends: [{return, gainDb}]`                         |

`ppal-create-device` keeps `deviceName`. `device` still works as an alias, but
isn't the main name: Claude Desktop drops an argument named `device`.

`sendGainDb` + `sendReturn` (on `ppal-update-track` and `ppal-update-device`)
still work and warn. `sendReturn` took a comma list, one return per target, but
`sends` gives every target the same returns, so split such a list into one call
per return.

The `*Id` row is a plain rename: the `*Id` survivors already accept a name or an
id. Most of the rest are mechanical. **Four are not**, and a find-and-replace on
them writes a call that quietly does the wrong thing.

### `count` becomes one path entry per object

`ppal-create-track` and `ppal-create-scene` used to make several objects from
one path plus a `count`. Now the path names each one, the way `ppal-create-clip`
and `ppal-create-device` always have. `name` and `color` lists pair with it 1:1,
and `count` sent alongside a path list is refused.

```js
// before: three tracks on the end
{ path: "t+", count: 3, name: "Kick,Snare,Hat" }
// after
{ path: "t+,t+,t+", name: "Kick,Snare,Hat" }
```

Repeating an index inserts in list order, so `path: "t2,t2"` puts the first new
track at `t2` and the second at `t3`. Each result reports where its object ended
up, which is what `count` could never say once entries named different places.

### `takeLane` counts from 1; `l<n>` counts from 0

| Old           | New                                    |
| ------------- | -------------------------------------- |
| `takeLane: 1` | `t0/l0`, the first take lane           |
| `takeLane: 2` | `t0/l1`                                |
| `takeLane: 0` | `t0`, the **main lane** (no take lane) |

So it is off by one everywhere, and at zero it isn't a take lane at all. A take
lane in a path also always needs its track: `t1/l0[5|1]` works, `l0[5|1]` is
refused.

`takeLane: "new"` is gone: name the lane by index instead, and lanes up to it
are created as needed. Read a track's `takeLanes` first and use the next free
index: the per-track cap is small, and no lane can be deleted.

```js
// before: two clips, one new lane
{ trackIndex: 1, arrangementStart: "21|1,25|1", takeLane: "new" }
// after
{ path: "t1/l0[21|1],t1/l0[25|1]" }
```

### `takeLaneName` is deprecated

It still works on `ppal-create-clip` and `ppal-duplicate`, with a warning, and
will be removed. Name a take lane with `ppal-update-track` instead:
`path: "t2/l0"` and `name`, which also works on a lane that already has a name.
See below.

### Take lanes are `ppal-update-track`'s in 2.4

Nothing to migrate: this is where the lane params went. A take lane is a target
of the track tools now, addressed by the same path a clip destination uses:

| To                        | Call                                                     |
| ------------------------- | -------------------------------------------------------- |
| add a lane                | `ppal-update-track` `path: "t2/l+"` (one lane per entry) |
| name one, adding up to it | `ppal-update-track` `path: "t2/l2"` with `name`          |
| read one                  | `ppal-read-track` `path: "t2/l0"`                        |

`name` is the only param a lane takes; any other one is reported on that lane's
entry and changes nothing. A call whose lanes would put a track over the cap is
refused before it creates any, because no lane can be deleted.

The cap itself went from 8 lanes per track to 10. It is Producer Pal's, not
Live's.

### `arrangementStart` becomes a coordinate, not a param

It stops being its own param and becomes a `[…]` coordinate on the destination
path, so it has to be **paired with a track** rather than renamed in place. The
bar|beat value itself doesn't change.

```js
// before
{ trackIndex: 1, arrangementStart: "33|1,37|1" }
// after: one destination track broadcasts across every position
{ path: "t1[33|1],t1[37|1]" }
```

On `ppal-update-clip` and `ppal-duplicate` there was never a destination-track
param: the clip stayed on its own track. A path spells that as a bare
coordinate.

```js
// before
{ path: "t1[41|1],t1[45|1]", arrangementStart: "49|1,53|1" }
// after
{ path: "t1[41|1],t1[45|1]", toPath: "[49|1],[53|1]" }
```

## `split` is not a rename either

`ppal-update-clip` has both `split` (deprecated) and `arrangementSplit` (the
survivor), and **they read positions in different coordinate systems**:

- `split` positions are offsets from **each clip's own start**.
- `arrangementSplit` positions are on the **song timeline**.

The same value cuts somewhere else. On a clip starting at bar 13, `split: "2|1"`
cuts at song bar 14; `arrangementSplit: "2|1"` on that clip matches nothing at
all and warns that it cut nothing.

Converting means adding each clip's arrangement start to each offset, which
means reading the clips first. There is no offline rewrite, which is why the
adapter script below leaves `split` alone and tells you so.

## Three values, not params, are also retiring

These don't show up as a param rename because it's the **value** that retires:

| Old                                       | New                                              | Deprecated since |
| ----------------------------------------- | ------------------------------------------------ | ---------------- |
| `ppal-create-track` `type: "return"`      | `path: "rt+"`                                    | 2.2              |
| `ppal-library` `action: "searchBatch"`    | `action: "search"` with a `searches` list        | 2.3              |
| a device path in front of `params[].name` | address the device by `path`, send the bare name | 2.3              |

### The `params[].name` prefix

On `ppal-create-device` and `ppal-update-device`, a param name could carry a
device path in front of it. The device gets addressed by `path` instead:

```js
// before
{ path: "t5/d0", params: [{ name: "pC1/c0/d0/Volume", value: "-6" }] }
// after
{ path: "t5/d0/pC1/c0/d0", params: [{ name: "Volume", value: "-6" }] }
```

Two things to know before you rewrite these:

- **A real param name containing a slash needs no change.** `Dry/Wet` on a
  Reverb is matched as a name first, and only falls back to path-routing when
  the device has no such param.
- **`params` applies to every path in a call.** So where the prefixed form let
  one call set a different value on each pad, the replacement needs one call per
  distinct value. Setting the _same_ value across pads still works in one call:
  `path: "t5/d0/pD1/d0,t5/d0/pE1/d0"`.

The drum-pad `sample` shortcut (`{name: "pC1/sample"}`) is **not** deprecated:
it creates the pad's Simpler as well as addressing it, so it isn't just a
spelling for a path.

## The adapter script

[`examples/migration/`](https://github.com/adamjmurray/producer-pal/tree/main/examples/migration)
has a zero-dependency adapter in both Node and Python that rewrites the
mechanical cases for you:

```bash
node ppal-migrate.mjs ppal-read-track '{"trackIndex": 2}'
# {"path": "t2"}

python ppal_migrate.py ppal-create-clip '{"trackIndex":1,"arrangementStart":"33|1,37|1"}'
# {"path": "t1[33|1],t1[37|1]"}
```

As a library it returns the rewritten args plus `notes`, anything it could not
translate on its own:

```js
import { migrateArgs } from "./ppal-migrate.mjs";

const { args, notes } = migrateArgs("ppal-update-clip", {
  path: "t1[9|1]",
  split: "2|1",
});
// args  -> unchanged
// notes -> ['split "2|1" left as-is: its positions are offsets from each
//           clip's start, and arrangementSplit reads the song timeline…']
```

**Always check `notes`.** An empty list means the call migrated cleanly.
Anything in it names a param the adapter left exactly as it was, because
answering needed a Live read or a judgement call: `split`, `params[].name`
prefixes, `searchBatch`, `takeLane` on a duplicate whose source is addressed by
`id`, a track and a scene selected on a return track, and any value the tool
itself refuses. A half-migrated call is worse than an untouched one.

It also exports `buildPath` and `parsePath` if you'd rather assemble paths from
parts than build strings by hand.

## Finding what you're still sending

Every deprecated param warns when you send it, and the warning says what to use
instead:

```
WARNING: param "takeLane" is deprecated and will be removed; use "path" instead.
Lanes count from 0 in a path: takeLane 1 is "l0", and takeLane 0 is the main
lane.
```

Over the REST API these arrive in a `warnings` array beside the result; over MCP
they're appended to the tool result. Run your existing scripts against the
version you're upgrading to, log every warning, and you have the list of
deprecated params to replace, with no auditing by hand.
