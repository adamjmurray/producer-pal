# Skip entries: scenes and tracks

Part of [Skip entries, tool by tool](README.md).

- **update-scene answers per target named.** Its targets resolve up front. A
  path that can't be parsed refuses the call; one that parses but names no scene
  holds its slot as a skip (`ppal-create-scene` named in the detail for a path
  past the last scene). The `name`, `color` and `timeSignature` lists pair by
  the target's place, so a skip doesn't slide them. A scene named twice (id and
  path, or an id repeated) is written as its last mention asks: the earlier
  keeps `{ id | path, detail }` with no `ok`, and becomes `ok: false` when the
  last one lands nothing. A throw after part of a scene landed keeps its normal
  entry plus `<error>; already changed: name, color, tempo, time signature`;
  later scenes still run, and the deadline skips the ones it never reached.
  `focus` selects the last scene written.
- **update-track's `convert` runs last, through the remote script.** The track's
  other writes land first. When it converts, the entry carries `converted.track`
  (the new track's `id`, `path` and `name`). Live deletes a source track that
  has no clips (take-lane clips count): the entry then says so in `detail`, has
  `converted.sourceRemoved: true`, and drops its own `path`, which names another
  track by then. The remote script carries the source's mixer, sends, routing,
  mute, solo and monitoring to the new track, but not arm, automation, an audio
  track's input routing or the output routing of a track with only MIDI effects
  (the new track takes MIDI in and puts audio out). The `detail` names a setting
  the new track didn't take (`, except pan`), unless it took the call's own
  value for it: one it refused is still named. `sends` is always named, since
  the call may set only some of them. A routing type is named with its value
  (`, except outputRoutingType "FX Bus"`), and its channel is lost with it,
  unsaid. A routing channel is carried only where the new track already has the
  source's routing type. Otherwise Live picks the channel, and the `detail`
  names the source's when it isn't that one
  (`, except inputRoutingChannel "Ch. 3"`), for a follow-up call to set: writing
  it here would take an undo step of its own. A call that sets the type but no
  channel isn't told about the old type's channel. The `detail` says
  `its mixer automation is gone` when there was any, and
  `mixer automation, if it had any, is gone` when Live can't say (the track
  wasn't following the arrangement). Live also drops the routing of other tracks
  whose input or output led to the removed track, and of Compressors whose
  sidechain did. They aren't put back: that would take an undo step of its own.
  The `detail` ends with what a follow-up call can set again, by track or
  device, param and value:
  `; routing lost on other tracks, to set again: t5 (id 7) inputRoutingType "Kit" and inputRoutingChannel "Pre FX"`.
  The type is the new track's name, or for a Compressor its id
  (`sidechainSourceTrackId "12" and sidechainChannel "Pre FX"`). The channel is
  left out when there was none, and named alone when only it changed. A type the
  new track isn't offered for (audio into it, since it takes MIDI) has no value
  to set:
  `; routing lost on other tracks, which the new track can't take: t7 (id 11) outputRoutingType`.
  Each list names 8 and counts the rest (`, and 32 more`), which a read of the
  tracks finds. It is written once every target is done, so it names each track
  where it sits then, and a track the same call replaced by the new one in its
  place; a Compressor gone with its track is `a Compressor on t6 (id 14)`. A
  routing Live kept isn't named, nor a type a later target of the call set
  itself. When the other tracks can't be read, it says they
  `may have lost that routing`. This is part of the target's entry, not a
  warning: it is what converting that track cost. A remote script too old to
  carry the settings gets a `detail` saying they aren't on the new track, and
  one too old to look for the other tracks' routings gets nothing about them.
  The values the call wrote are written again on the new track, over the carried
  ones, and the entry reports what that track kept. A value the new track won't
  take is a `detail` that names it and what landed before it
  (`; already changed: …`); the conversion still reports as landed. A kept
  source keeps its values. A conversion that didn't happen is a `detail`
  (`not converted: …`): a return or main track, a track holding the Producer Pal
  device (directly or inside a rack or pad: it would move or be deleted), a
  group track, a track with no devices, a clip-less track that is its group's
  only child (Live crashes on it), or no remote script. With nothing else asked
  of the track it is a skip. With no answer the entry says it _may have
  converted_.
- **update-track names every track where it sits when the call ends.** Each
  conversion shifts the tracks after it, so once every target is done each
  written entry's `path` (a take lane's too) and each `converted.track.path` is
  read again from its id, except a removed source, which drops its `path`. So
  does any entry whose object is gone by then (a lost answer after Live removed
  the source, a take lane of a removed track). A skipped track target keeps the
  caller's `path` and adds `; that track is now <path> (id N)` or
  `; nothing was there when the call began` when it has moved on; a take lane
  skip adds nothing.
- **update-track says when an analyzer won't show a write.** A track whose own
  devices include a PPal Analyzer (any Keep Last setting, renamed or not) gets a
  `detail` when the call writes `gainDb`, `pan`, `leftPan`, `rightPan` or `mute`
  on it, naming only the ones written, in that order. For `gainDb` alone it
  reads:

  > the PPal Analyzer at t6/d1 comes before the track's gainDb, so this change
  > won't show in its readings

  The fader, pan and mute come after every device, so the analyzer never
  measures them. With `convert`, it is said after the conversion, so it names
  the analyzer where it sits then; a track Live removed has none, since its
  devices are inside the new Drum Rack. It states the fact and gives no
  instruction: the audio read says where a change goes. It is information only:
  the write is unchanged and never skipped. It joins any other `detail` on the
  entry, applies to regular, return and main tracks, and goes only on a track
  that has an analyzer. A param that did nothing (`pan` in split mode, `leftPan`
  and `rightPan` in stereo mode, `mute` on the main track) isn't named. A call
  that writes none of them asks no device anything.

- **update-track answers per target named.** Its targets, tracks and take lanes,
  resolve up front: a lane is held by the id of its track, so a conversion
  earlier in the call that shifts track indices doesn't move it. A path that
  can't be parsed refuses the call (a lane on a return or main track included);
  one that parses but names no track holds its slot as a skip. A lane whose
  track an earlier conversion removed is a skip too
  (`the track at path "t0/l0" was removed earlier in this call`). The `name`,
  `color`, routing and (deprecated) `sendReturn` lists pair by the target's
  place, so a skip doesn't slide them. A track named twice (id and path, or an
  id repeated) and a take lane named twice (by id and by path) are written as
  their last mention asks: the earlier keeps `{ id | path, detail }` with no
  `ok`, and becomes `ok: false` when the last one lands nothing. Two `l+`
  entries are two new lanes, not one. A throw after part of a target landed
  keeps its normal entry plus
  `<error>; already changed: name, color, gainDb, send A-Reverb, take lane l0 made`;
  later targets still run, and the deadline skips the ones it never reached. A
  `sends` entry a later one replaced is `{ return, returnId, detail }` with no
  `ok`, the same for a rack chain's sends in update-device; `ok: false` stays
  for a send that really failed.
- **`arm` is read back after the write**, in update-track and create-track,
  because Live can say a track can be armed and then ignore the write (an audio
  track with no audio input device selected). One that didn't take is
  `arm had no effect: the track stayed unarmed` (or `stayed armed`). An audio
  track asked to arm adds the likely reason:
  `, probably because no audio input device is selected in Live's audio settings`.
  In update-track it is refused like any write the track can't take: the call's
  other writes still land, and with nothing else asked the entry is `ok: false`.
- **`arm` on a frozen track isn't written**, since Live says it can't be armed:
  `arm had no effect: the track is frozen; ask the user to unfreeze it`, or
  `arm already off: the track is frozen`.
- **`monitoringState` on a frozen track is written**, though it can't be armed,
  and read-track's `routings` shows it. Return, main and group tracks have no
  monitoring, so it is refused there and a read leaves it out.
- **create-track answers per path named.** A track Live didn't make (an insert
  it refused, an answer with no track, one the deadline never reached) holds its
  slot as `{path, ok: false, detail}` in the caller's spelling (`t+`, `t2`,
  `rt+`), and the other tracks are still made. A track that exists keeps its
  normal entry (`id`, `path`) when a later step threw, plus
  `<error>; already changed: track created`. A track that landed inside a group
  track (a path at one of its members' index) says so in a `detail`:
  `inside group track t9 (id 12)`. A failed insert moves the tracks after it, so
  those are planned again from what the Set holds, and every entry names its
  track where it sits after the call. `arm` on a return track Live can't arm
  (before Live 13), or one Live ignored, is a `detail` on its entry, in
  update-track's words, not a failure: the track was made.
- **create-scene answers per path named, the same way.** A scene Live didn't
  make holds its slot as `{path, ok: false, detail}`; one that exists keeps its
  normal entry plus `<error>; already changed: scene created`. Empty scenes made
  to reach a path past the end are the scene's `created: "s2-s4"`; when the
  insert then fails they are named in its detail, where they sit after the call
  (`<error>; created s2-s4 to reach it`), and a scene made later doesn't claim
  them. A create Live ignored is a skip too, though a scene already stands at
  that index; the count of scenes tells. A capture is one target, so a lone
  failure throws; a capture that succeeded and then failed on its name or color
  keeps its entry with `already changed: scene captured`. A capture lists the
  clips the new scene holds, read from its slots rather than assumed: Live 13
  return-track clips (`rt0/s3`) follow the regular tracks' clips. A time
  signature Live changed (a numerator it clamps) is reported as the value read
  back plus `timeSignature read back as shown, not as sent`; one that can't be
  kept (a denominator that isn't a power of two) is refused up front.
  update-scene answers the same way, through the same code.
