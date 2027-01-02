# Skip entries: delete and duplicate

Part of [Skip entries, tool by tool](README.md).

- **delete answers per target named.** A path that can't be parsed refuses the
  call. A path that parses but names the wrong kind of thing, an object this
  call won't remove (the Producer Pal device or its track, a take lane, a chain
  of the wrong type — a return or main track never hosts the device, since it
  takes only audio effects and Producer Pal is a MIDI effect), or a delete Live
  ignored or threw on holds its slot as `{id | path, ok: false, detail}` in the
  caller's own spelling, and the other targets still run. A target with nothing
  there is a no-op: its spelling and `detail: "nothing to delete"`, no `ok`, and
  a lone one is satisfied. A removed object reports `{id, deletedPath}`, its
  address from before the call: every address is read before the first delete,
  since deleting shifts later siblings. A drum pad is cleared, not removed, so
  it reports `path`. An object named twice is deleted once, by its last mention;
  the earlier ones are `{id | path, detail}` with no `ok`, and fail with the
  last one if it fails. A drum chain Live parked on a spare pad before a throw
  keeps its normal entry,
  `<error>; already changed: moved the chain to a spare drum pad`. Targets are
  deleted from the highest position down, but entries stay in call order. A
  track inside a group the call also names goes last, lowest first, so its group
  goes before it. Deleting a group track also deletes every track inside it,
  nested groups included. Its entry lists them in `detail`, as `path (id N)`
  from before the call, in track order:
  `also deleted the 3 tracks inside this group track: t13 (id 124), t14 (id 125), t15 (id 126)`.
  A track the call also named, in any spelling and at any depth, is left out of
  that list and gets no delete of its own: its entry is a plain
  `{id, deletedPath}`, and the group has no detail when nothing else went with
  it. If the group wasn't deleted (refused or skipped), a track named with it is
  deleted like any other track. A track Live deleted before a throw is
  `already changed: deleted the track`, and a group's adds what went with it,
  clips included:
  `already changed: deleted the track, also deleted the track inside this group track: t2 (id b)`.
  Live silently ignores a delete of the only track in a group track (a group
  counts), so that target is skipped at its turn, just before the Live call
  (after any earlier delete in the call), naming the nearest group track that
  can be deleted:
  `Live won't delete the only track in a group track; delete group track t11 (id 103) instead, which deletes both`
  (`the tracks inside it too` when that group holds more). If that group holds
  the Producer Pal device, the detail names that group as one that can't be
  deleted, and suggests none.
- **delete: a scene's or track's entry names every clip that went with it.** The
  clips are read before the first delete (a delete shifts later indexes, and a
  clip's id and path are gone afterwards). A scene's are regular tracks first,
  then Live 13's return tracks: `detail`:
  `also deleted the 3 clips in this scene: t0/s2 "Bass", rt0/s2 "No Envs"`, or
  `the clip in this scene: ...` for one. A regular track's are its session clips
  by scene, then its arrangement clips by start time, then its take-lane clips
  by lane and start time:
  `also deleted the 3 clips on this track: t2/s0 "Bass", t2[9|1] "Fill", t2/l1[1|1]`
  (`the clip on this track: ...` for one). A return track's are its session
  clips (`rt1/s0`), on Live 13 only; it has no arrangement. Each is its path
  from before the call and its name (the path alone when it has none; no id,
  which is gone). A list stops at the first 10 clips and ends `, and N more`:
  `also deleted the 24 clips on this track: <10>, and 14 more`. An empty scene's
  or track's entry is a plain `{id, deletedPath}`. Deleting a group track also
  names the clips on the tracks inside it, nested groups included, after the
  track list:
  `also deleted the 3 tracks inside this group track: t13 (id 124), t14 (id 125), t15 (id 126); and the 12 clips on them: <10>, and 2 more`
  (`the clip on them: ...` for one; `on it` when one track is listed). They are
  in track order, each track's in the order a track delete lists them, and stop
  at the first 10 across the whole group; the count is always the total. Only
  the tracks the group's detail lists are counted: a track named beside its
  group lists its own clips on its own entry, so no clip is said twice. A group
  whose tracks hold no clips adds nothing, and a group's own slots hold none. A
  target that is refused or skipped lists no clips. Names are read only for the
  clips listed. If Live deletes it and then throws, the entry keeps the listing
  in `<error>; already changed: deleted the scene, also deleted ...`
  (`deleted the track` for a track); if it survives, no clip is claimed. Live 12
  reads no return-track slot.
- **delete: a skipped target's path can go stale.** Deleting shifts the siblings
  after it, so a target that wasn't deleted (Live refused, or it is the only
  track in a group) adds `that <noun> is now <path> (id N)` when its path now
  names something else. A path that named nothing can't gain an object by a
  delete, so it never gets the other clause.
- **duplicate answers per copy named, in the order named.** Every copy of every
  source is a target: `count` copies of a track or scene, one per destination of
  a clip, device, chain or pad, one per scene position, one per lane a track
  copies onto. A destination no copy landed at keeps its slot as
  `{path, ok: false, detail}` — a track that won't take the clip, a copy Live
  declined, a take lane past the cap, a re-create that failed, a destination the
  deadline never reached, one the plan dropped because a clip slot can't take an
  arrangement copy. A copy that landed incomplete is a clip entry with a
  `detail`, not a skip: it exists, so losing it from the result would cost the
  caller a clip. The path is spelled the way a copy that landed there would
  report it, so it pastes back into `toPath`.
- **duplicate: a source that names nothing is a skip, not a refusal.** An id
  that isn't there, a path that parses but finds nothing, a track that isn't
  regular, or one of the wrong type keeps the place of every copy it was to make
  as `{id | path, ok: false, detail}` (a clip's or device's copies are addressed
  by their destination), and the other sources still copy. A path that can't be
  parsed refuses the call, and so does a `toPath` entry that can't be, for every
  kind of copy: a destination written wrong is never a per-copy skip.
- **duplicate: a skip addressed by its source path can go stale.** A copy
  inserts a track, scene or device, so a source path later in the call can name
  another object by the end, or name one where nothing was. Such an entry adds
  `that <noun> is now <path> (id N)` or `nothing was there when the call began`.
  A copy addressed by its destination path is a place, not an object, so it gets
  neither.
- **duplicate: a copy a later copy replaces is left unwritten.** Two copies to
  one clip slot, or one a later copy covers whole on an arrangement lane (a lane
  copy's clips each need covering, a scene copy's clips each on their track),
  keep their place as
  `{path, detail: "overwritten later in this call by <where>"}`, no `ok`; one
  the later copy covers only part of is written first and says
  `shortened by <where> later in this call`, and its `id` and `path` follow what
  is left of it. Said only once the later copy really landed, else the earlier
  one is `ok: false`
  (`not written: <later> was meant to replace it, but failed`). A copy cleared
  by something nobody predicted loses its `id` and says it was overwritten.
  Nothing is `deleted: true`. Copies are made in the order named, so the later
  of two overlapping copies wins whichever source it came from, and a source
  named twice, apart (`A,B,A`), is two turns. A copy that lands on the source
  clip itself is made after that source's other copies, which copy it whole;
  when a copy that must go last also has to come first to be cut short, the call
  is refused before anything is written. Each such copy trims the source for the
  next, so when a source has two or more, they are made from a spare: a full
  copy of the source, parked past the end of its track just before the first of
  them and deleted after the last, however the call ends (a refused copy, the
  deadline). A spare Live won't delete stays where it is, and an entry says so
  (`a spare copy of the source clip is still at <where>; delete it`): the last
  copy's, or the first's when the last never got its turn (the deadline). If the
  spare can't be made, none of those copies is. A take-lane source has no spare:
  its clips can be neither duplicated nor deleted through the API, so its copies
  on its own lane still copy what an earlier one left of it.
- **duplicate: a scene copy lists every clip it holds.** Live copies a scene's
  Live 13 return-track clips too, so the copy's `clips` lists them (`rt0/s3`)
  after the regular tracks' clips, as a scene read does. `withoutClips` clears
  them with the rest, one clip at a time: a clip Live won't clear (a throw while
  it is still there) stays in `clips`, and the entry's `detail` says
  `the scene was made, but couldn't clear the clip at rt0/s3: <error>`, while
  the others are still cleared. A scene copied to the arrangement copies only
  the regular tracks' clips (a return track has no arrangement lane) and its
  `detail` says so:
  `the 2 return-track clips (rt0/s3, rt1/s3) were not copied: the arrangement has no return-track clips`.
  A scene with only return-track clips has nothing to copy: its `detail` is
  `the scene has no clips on regular tracks, and ...`.
- **duplicate: a track copy lists every clip it holds, take-lane clips
  included** (`t5/l0[1|1]`), after its session and arrangement clips. A copy
  `withoutClips` keeps its take-lane clips: Live copies a track's take lanes
  with it, and the API can't delete a take-lane clip. So those stay in the
  copy's `clips`, and its `detail` says
  `the track was made, but its 2 take-lane clips are still there: Live only deletes those by hand`.
- **duplicate: a `routeToSource` copy says what it did to the source** in its
  `detail`: `source track t1 (id 5): armed it, set its input to "No Input"`. The
  arm is read back, so one that didn't take is `could not arm it: <why>`, in
  update-track's words. The copy still counts as made.
- **duplicate: Live fails partway.** A copy that landed keeps its normal entry
  (`id`, where it is now) plus a `detail` of what landed and what didn't: a
  track or scene copy whose naming, coloring or clips failed, a copy Live threw
  on after making it, a device whose temp track couldn't be deleted, a pad whose
  chains couldn't be named, a take lane made for a clip that then failed. Only a
  copy nothing of which landed is `ok: false`.
- **delete and duplicate take a Live 13 return-track clip** (an envelope clip),
  by path or by id. delete removes it from its slot. duplicate copies it, with
  Live's own copy, to another return slot, and says
  `overwrote the existing clip at rt1/s0` when it replaced one. Every other
  destination is that destination's skip,
  `an envelope clip can only go to a return-track slot`, and a regular clip sent
  to a return slot says `a return-track slot only takes an envelope clip`
  (thrown when the call has one copy). `transforms` or `code` on the copies are
  said on their entries (`the clip is an envelope clip`). A copy whose naming
  failed keeps its entry with `the copy landed, but ...`.
- **An envelope clip is never rebuilt**, for the same reason: every path that
  would re-create a clip skips it with
  `it's an envelope clip, and Live's API can't create one`.
- **A step sequencer clip is never rebuilt.** Live's API can't create one, so
  every copy that would re-create a clip from its notes is skipped before
  anything is made or deleted, with
  `it's a step sequencer clip, and Live's API can't create one` (update-clip's
  `toPath` says `not moved: ` first): a copy to or from a take lane, an
  arrangement clip into a clip slot, and a lane copy's clips. A track's or
  lane's copy skips just those clips. Copies Live makes itself (slot to slot,
  anything to the arrangement's main lane, split, lengthen) keep the clip a step
  sequencer clip.
- **duplicate: a clip that is still recording isn't copied.** Live reports such
  a session clip as millions of bars long and declines most copies of it, so
  every destination of it is a skip before anything changes (no lane or scene is
  made): `the clip is still recording; try again once it stops`. A reason that
  trying again won't fix (wrong track type, a frozen track, a clip that can't be
  re-created, the lane or scene cap) is given instead when there is one. A
  finished MIDI clip that is being overdubbed reads as `recording: true` too,
  but has its real length, so it copies and moves as usual (here and in
  update-clip).
  - A scene copied to the arrangement copies its other clips and leaves the
    recording one out of `clips` and of the scene's length. Its `detail` says
    `the clip at t13/s0 was not copied: it is still recording`, or
    `the 2 clips (t13/s0, t14/s0) were not copied: they are still recording`.
    With no other regular-track clip to copy, the position is a skip:
    `no clip landed: the clip at t13/s0 is still recording; try again once it stops`.
  - A session scene copy and a track copy (the temp track of a device, chain or
    pad copy too) are left to Live, which makes no copy and throws nothing. The
    skip names the clip, on any track inside a group track too:
    `Live can't copy t13 while the clip at t13/s0 is still recording; try again once it stops`.
    With no such clip it says `Live made no copy of t13`. An error Live threw is
    passed on as it is.
- **duplicate: a copy from partway into a clip (`sourceStart`).** A clip copy to
  the arrangement can start at a bar|beat position inside the clip, in the
  clip's own time and meter whether the source is a session or an arrangement
  clip; an unwarped audio clip is measured at the song tempo.
  `arrangementLength` is how much is copied, and without one the copy runs to
  the clip's end. A length past what is left of the clip grows the copy as
  `arrangementLength` always does, so a looping clip wraps around its loop: on a
  looping clip, a position past the loop end is the same place a pass earlier,
  and one before the start marker but inside the loop is reached after the first
  pass. The copy keeps every note of the clip; its start and length say which
  play. A copy's skips, on its own entry (thrown when it is the call's only
  copy): `sourceStart 9|1 is at or past the clip's end` and
  `sourceStart 1|3 is before the clip's start (2|1)`; either is found before a
  take lane is made. A MIDI copy's `detail` counts the notes its edges cut:
  `1 note crossed the range's start and is left out` and
  `2 notes crossed the range's end and now end there`. A session clip's
  automation is written to the lane for the range, as for another length below.
  A copy to a clip slot ignores `sourceStart` with a warning, as it does
  `arrangementLength`. A `sourceStart` at the clip's own start is a plain copy.
  To a take lane, or from one, the range is cut on the main lane as above and
  the lane clip is re-created from it, so the entry says what a re-create loses,
  as any take-lane copy does. The pieces that make it (the holding copy, and for
  a take-lane source a re-created stand-in on the main lane) are removed before
  anything is grown, however the copy ends. One Live won't delete is said on the
  entry (`couldn't remove the temp arrangement clip`), which then counts as
  changed even when no clip landed. A take-lane copy carries no lane automation,
  so a session clip's envelopes are cleared from a scratch copy first and the
  entry says `automation envelopes aren't copied`. A take-lane stand-in Live
  re-creates shorter than the range's start is skipped
  (`the clip as re-created is shorter than the range's start: Live shortened it`).
  A move out of the holding area that threw after placing the clip still lands
  it, with `Live reported an error placing it (<why>)`. A promoted copy that
  can't be read back after growing is no skip either: its entry is
  `{path, detail: "Live made no copy there"}` plus anything left behind. A
  length past the range grows the lane clip, which stops at the next clip on its
  lane; its `detail` says where it landed.
- **duplicate: a re-created copy asked for less than the clip.** A copy to a
  take lane, or off one, is re-created. Asked for an `arrangementLength` shorter
  than the clip, it is cut to that length in the holding area first (the way a
  `sourceStart` range is) and re-created or moved from the cut piece, so it
  clears only the span it ends up covering. The entry has the same texts as any
  re-created copy (`re-created on the take lane`,
  `promoted to the main lane by re-creating it`, what a re-create loses), with
  two differences. The piece's cut notes aren't counted, as for a plain shorter
  copy, and a promoted copy's stand-in being made shorter is not reported, since
  the copy isn't the stand-in. A lane clip that lands shorter than asked says
  `length is X, not Y` as ever, and nothing is "not resized" on a partial
  failure, as nothing was resized. A length at or past what the re-create makes
  (a clip's own length, a session clip's loop) is re-created at that length and
  grown after, as before. What the copy is planned to clear (the order of a
  fan-out, what a later copy says it overwrote or shortened) follows the same
  split.
- **duplicate: audio re-created onto a take lane clears the file's length.**
  Audio is not cut first: `create_audio_clip` on a lane makes the whole file, at
  the file's own warp, and clears that stretch of the lane, and a lane clip
  can't be built elsewhere. A neighbour inside that stretch past the copy's end
  is cut or overwritten, and the copy's entry says which clip
  (`shortened the clip at ...`, `overwrote the clip at ...`), read from the lane
  after the copy is made. The same holds for `sourceStart`. How far the copy
  clears can't be known before it is made (a warped file is longer than its
  seconds in a slower Set, shorter in a faster one), so the planner assumes the
  rest of the lane: a call's own audio copies on one lane are made in ascending
  order, so a copy never cuts a later copy of the same call, and one that starts
  before its own source's end is made after that source's other copies. Entries
  still come back in the order asked. It can't avoid clips already on the lane.
  For the same reason the call is refused up front when a later source of it
  sits on that lane anywhere past the copy's start (`could cut id "..."`), even
  one the file wouldn't have reached: the copy would cut it before its turn. A
  promoted audio copy is cut first like MIDI, since the main lane builds it
  elsewhere.
- **duplicate: automation written for another length.** A session clip with
  automation copied to the arrangement at an `arrangementLength` other than its
  own has its track automation lane written for the span first. If that stops
  early (a failure, the request deadline) the copy is still made, and its
  `detail` says how far the lane got
  (`automation written for the first 4 of 10 beats only (<why>)`, or
  `automation not written (<why>)`). If the copy then fails, the lane has still
  changed, so the entry is a normal one (no `ok: false`) whose `detail` adds
  `already changed: automation written for ...`; in a scene copy, the position
  keeps its entry. A clip whose scratch copy can't be made is refused before
  anything changes.
- **duplicate: a session clip's automation written to the lane.** Copying a
  session clip with automation (MIDI, or warped audio) to the arrangement, at
  any length, makes Live write that automation to the track's arrangement lane
  over the copy's span, replacing what the lane held there for those parameters.
  The copy's entry (a clip copy's, or each track's in a scene copy) says
  `wrote its automation to the track's arrangement lane over this span`, once. A
  copy that stopped early says its own note above instead. When the lane took
  nothing (Live does this while Options > Lock Envelopes is on, which the API
  can't read), the entry says instead
  `its automation was not written to the track's arrangement lane: Live copied no automation, as it does while Options > Lock Envelopes is on; have the user turn it off, then re-run`.
  The clip is still copied. Checked after the copy: a parameter the clip
  automates has no lane on the destination track (on another track, only its
  mixer parameters), though its envelope leaves the parameter's current value
  somewhere in the content the copy plays. A parameter with no lane for another
  reason is named with why, as `ppal-update-clip` `envelopes` does (see
  [clip-envelopes.md](../clips-playback-and-sends/clip-envelopes.md)):
  `pan: no lane written: it stays at the value it already has`, or
  `pan: no lane written: the track has no instrument, so its mixer can't be automated on the arrangement; add one first`.
  That follows the "wrote its automation" note when other lanes were written,
  and replaces it when none was. Not caught when each already had a lane, when
  the track plays from Session, or when the remote script doesn't answer; the
  check waits no longer than a detail read does. A clip with no automation, an
  unwarped audio clip and an arrangement source write nothing, so say nothing.
  An arrangement source gets no "automation left behind" note either: the lane
  can't be read, so it can't tell whether anything was left, and checking every
  parameter on the track costs too much. The tool descriptions warn before the
  call instead.
- **duplicate: a pad sent to `t+` goes through the remote script.** The pad's
  chain is copied onto a new MIDI track after the last track, and the entry is
  that track's `id` and `path`; `name` names the track. An empty pad, a rack
  with no pads of its own, and a pad holding the Producer Pal device are skips
  before anything is sent. A refusal or a missing remote script is a skip
  (`not copied: …`); with no answer the skip says it _may have copied_.
- **duplicate: a device copy's destination is checked before the copy.** A
  `toPath` that can't take the device is the target's skip before either route
  (the remote script's, a temp track) writes anything. It gives the reason the
  move would give, after `not copied —` rather than
  `the copy of … could not be moved`, since no copy exists: no such track, rack
  or chain, a chain in a Drum Rack, a rack with fixed chains that is full, a pad
  path on a rack with no pads, too many chains to make, an index past the end, a
  place that takes only some kinds of device. Nothing is copied, no chain is
  made, no temp track exists. What only Live's own refusal shows (a second
  instrument in the chain) and a chain on a drum pad that the write would make
  are not known beforehand, so those fall to the cleanup below.
- **duplicate: a device copy that can't be placed.** With the remote script,
  Live copies a device right after the original. Nothing is moved or deleted
  until the device in that slot is checked to have the original's name and
  class. If the move to `toPath` then fails after the copy, the copy is deleted
  again and the entry is `ok: false`; if it can't be deleted (or no longer looks
  like the copy), the detail says where it may be left. A request that timed out
  is checked the same way: a copy that landed keeps its entry plus a `detail`,
  otherwise the entry says Live may have made it anyway.
- **duplicate: a device or chain copy says it has no automation.** The original
  keeps its own. Every device copy gets the `detail`
  `any automation on the device wasn't copied`, by either route, and every chain
  copy `any automation on the chain and its devices wasn't copied`, after
  anything that went wrong with the copy. As with a move, it is said whether or
  not there was any, since Live can't always tell. A drum pad copy says nothing:
  what Live does with its automation isn't measured.
- **duplicate: devices on return and main tracks.** With the remote script they
  copy like any other device. Without it they are refused
  (`cannot duplicate devices on return and main tracks`), since the temp-track
  route can't reach them. Instruments, and destinations in the original's own
  container, take the temp-track route either way.
- **duplicate: a copy lands where Live put it.** A track or scene copy is found
  by what is new in the Set, not assumed to follow its source, and every entry
  names its copy where it is after the call, once the later copies have shifted
  it. A palette color Live snapped to is on the entry (`color` and a `detail`),
  for a track, scene, clip or lane copy.
- **duplicate: a group track's copy lists the tracks it took along.** Live
  copies every track inside the group, at any depth, and the group's entry says
  so by their paths after the call: `detail`:
  `also copied the 2 tracks inside this group track: t12 (id 47), t13 (id 48)`.
- **A chain of a rack with fixed chains can be neither copied nor deleted.** A
  chain copy into a rack that holds its limit (Live 13's Mid-Side and Multiband
  Racks) is the target's skip, `ok: false` with the rack's refusal as `detail`
  (see the [path catalog](../object-paths/path-catalog.md)'s fixed-chain note),
  and the rack is left as it was. delete refuses any chain that isn't a drum
  chain the same way for these racks as for every other rack: `ok: false`,
  `Live has no way to delete a rack chain`.
- **A device, chain or drum-pad copy also answers per destination**, addressed
  by the caller's own spelling of that `toPath` entry. A move Live turned down
  hands back why rather than warning it, so the destination's `detail` says what
  the caller can act on
  (`the destination already has an instrument, and only one is allowed`) instead
  of only that the copy didn't move. It names a rack or a pad rather than a
  clip, and the caller has only what they wrote to match it on. Where nothing
  named a destination — a chain or device appending to its own rack — the entry
  is addressed by the source's `id` or `path` instead. A destination that used
  to drop out with a warning (no rack there, a rack of the wrong kind, a path
  naming something that isn't a pad, a pad copied onto itself, a destination
  Live wouldn't take the copy at) is that entry's `detail` now. So is a source
  no destination could be copied from, such as a return chain: it is reported on
  every destination it was given, and a lone one throws. A copy that landed
  incomplete keeps its entry with a `detail` rather than being rolled back — a
  chain whose devices didn't all cross, a pad copy that layered onto chains
  already there. The same source copied onto the same pad twice, in any
  spelling, is named twice: the later copy is made and the earlier one is
  `{path, detail}` with no `ok`, since a second `copy_pad` would layer the
  chains again. Two different sources onto one pad still layer, and a device or
  chain destination inserts, so a repeat there is two copies.
- **A pad copy that layered names every layer.** When the pad already had
  chains, its own or an earlier copy's, `detail` says how many layers it holds
  once the call is done and which this copy brought:
  `layered onto the pad, which now holds 2 layers: t0/d0/pE1/c0 (this copy), t0/d0/pE1/c1`.
  A caller who didn't mean to stack can delete a layer by that path. A copy onto
  an empty pad has no `detail`. update-device says the same of a pad or layer
  move (`(this move)`); chains that were there but moved away in the same call
  don't count, so a swap has no `detail`. On a pad with more than 8 layers the
  entry lists only the ones it brought
  (`…which now holds 17 layers; this copy: t0/d0/pE1/c0, t0/d0/pE1/c1`), and
  when it brought more than 8, their count and the ends of the run
  (`this copy: 9 layers, t0/d0/pE1/c0 to t0/d0/pE1/c8`).
