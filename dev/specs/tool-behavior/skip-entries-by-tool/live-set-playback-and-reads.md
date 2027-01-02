# Skip entries: Live Set, playback and reads

Part of [Skip entries, tool by tool](README.md).

- **update-live-set answers per locator named.** `locatorId`, `locatorTime` and
  `locatorName` make one target list, and `locator` carries its entries,
  unwrapped for one. A locator that can't be created, renamed or reached holds
  its slot as `{id | time | name, ok: false, detail}` in the caller's own
  spelling; one that needed no work (`delete` of a missing one) is a no-op with
  a `detail`. A locator named twice (by id and time, or a name that matches it)
  is acted on once, by the last mention; the earlier ones are
  `{id | time | name, detail}` with no `ok`, and fail with the last one if it
  fails. A locator made and then refused its name keeps
  `{operation: "create", id, detail}`, the detail ending
  `already changed: created`. A locator made past the song's end whose temp
  clip, session clip or scene Live then won't remove keeps
  `{operation: "create", id, detail}`, the detail saying what stayed. A lone
  refusal throws only when no tempo, time signature or scale was sent; beside
  one it keeps its `ok: false` entry. Those whole-call params are written first
  and read back as before.
- **playback answers per clip slot named** for `play-session-clips`,
  `play-session-clips-synced` and `stop-session-clips`, in `clip` (unwrapped for
  one). An id naming no session clip, a slot that isn't there, and a launch Live
  threw on hold their slot as `{id | path, ok: false, detail}`, and the later
  slots still fire. A slot named twice fires once, by its last mention; the
  earlier one is `{id | path, detail}`. Slots the deadline never reached are
  skips. A lone skip throws.
- **play-session-clips fires one slot per track** (and so does
  `play-session-clips-synced`, which also skips an empty slot the same way; a
  call whose targets are all skipped plans no sync, so it has no `sync` and
  waits for nothing), the last one named on it: a track plays one clip at a
  time. An earlier slot on the same track isn't fired, and its entry is
  `{id | path, detail}` with `overwritten later in this call by t0/s1`. A later
  slot that is skipped (an empty one, say) replaces nothing. A group track's
  slot and the slots of the tracks inside it are not weighed against each other.
- **play-session-clips skips an empty slot** as
  `{path, ok: false, detail: "no clip to play"}`, with no `id`, and never fires
  it: Live answers a fired empty slot by stopping whatever its track is playing.
  A group track's slot holds no clip but launches its members' clips in that
  scene, so it fires, and its entry is `{path}` plus a `detail` saying what that
  did to the tracks inside it (all depths, read before the fire):
  `launched t11/s0 (id 31); stopped t12 (id 85), which has no clip in s0`. A
  track with a clip there launches; one with none stops only when it was playing
  or queued and its empty slot has a stop button. A track it doesn't touch isn't
  named, and with none touched there is no `detail`. The other slots still fire,
  and `playing` and the multi-clip transport restart count only the slots that
  fired. `stop-session-clips` on an empty slot still stops its track; on a group
  track's slot it stops every track inside, and the `detail` names those that
  were playing or queued:
  `stopped the tracks in this group track: t10 (id 7), t11 (id 8)`.
- **play-session-clips with `record` records an empty slot on an armed track**
  instead of skipping it: `{path, detail: "recording 1bar, then plays it"}` (or
  `recording until stopped`). One on a track that isn't armed is skipped
  unfired:
  `{path, ok: false, detail: "empty slot not recorded: its track isn't armed"}`.
  An empty slot on a track that can't be armed stays `no clip to play`. A slot
  with a clip plays; its own entry in a per-slot `slotRecordLength` list adds
  `slotRecordLength ignored: the slot has a clip, which plays`. See
  [Recording into Session slots](../clips-playback-and-sends/playback-and-sends.md#recording-into-session-slots).
- **playback fires and stops an envelope clip** (Live 13) by path or by id like
  any session clip: its entry is `{id, path: "rt0/s0"}`. A return track's slot
  stops through its track's `stop_all_clips`, like a regular track's, since the
  slot's own `stop` can't cancel a queued launch there either. A return track
  has no group slots; an empty one is `no clip to play` like any empty slot.
  `play-scene` takes `rt0/s3`, or an envelope clip's id, as the scene it sits
  in. Live 12 refuses a return slot with `return-track clips need Live 13`.
- **select has one target**: nothing to list, so a refusal or a failed selection
  throws. It takes an envelope clip's `rt0/s0` or id like a session clip: it
  switches to the session view, highlights the return track's slot and reports
  `selectedClip` with `path: "rt0/s0"`. A path to a spot on a take lane the
  track doesn't have still selects the track and moves the start marker; the
  result's own `detail` says the lane isn't there. Live ignores a start marker
  position past the end of the song. The marker is read back, and when it didn't
  move the rest of the selection still happens and `detail` says so
  (`the start marker did not move to 125|1, past the end of the song; it is at 3|1`),
  after the missing lane if there is one. A blank `id` or `path` beside one that
  names the selection warns once (`blank id ignored`), like every tool that
  takes both.
- **The read tools answer per target named, through one `readFanOut`.** A target
  that can't be read holds its slot as `{id | path, ok: false, detail}`, and a
  lone one throws. A multi-target read checks the deadline before each target;
  every target it never reached gets the same skip the write tools give
  (`the request ran out of time; re-run for this <object>`). An empty clip slot
  is a miss: a lone `read-clip` throws `no clip at <path>` (or the group-track
  wording, for a group track's slot), a listed one is a skip, and `read-scene`
  and `read-track` leave it out of their clip lists.
- **read-track's `include: ["audio-analysis"]` adds `audioAnalysis`**, a report
  of what the track's PPal Listener measured. `analysisRange` picks the bars,
  `analysisCompare` adds a second range, and `analysisReference` (with
  `analysisReferenceRange`) compares with another track. The names they had
  before (include `audio`, `audioRange`, `audioCompare`, `audioReference`,
  `audioReferenceRange`) are still accepted but unlisted: the include silently,
  a param with the usual alias warning, and a param beside its old name is
  refused. Over MCP, small-model mode leaves out the include and the params, old
  names too; REST still accepts them all.
- **read-track's `audioAnalysis` reading says how the level is spread, in three
  fields after `cr`.** `spread` is the 10th, 50th and 95th percentile of the 400
  ms loudness in whole LUFS, windows under -70 LUFS left out. `above` is the
  share of samples whose peak (either channel) is over -3, -6, ... -24 dBFS,
  with two significant digits, listing only levels at 0.01% or more; with none
  it reads `above none`. `spike` is the crest at the highest peaks in whole dB:
  the median peak minus K-weighted level of the ~100 ms slices whose peak is
  within 3 dB of the range's highest. All always show on a reading from a
  listener that sends them: there is no opt-in, and each range of an
  `analysisCompare` shows its own. A field is left out, and nothing else
  changes, only when the listener didn't send a valid one: it is older, it sent
  the wrong shape, (`spread`) under two windows are over the gate, or (`spike`)
  there are no slices or only digital silence. A missing field alone never says
  a part is quiet: go by `lufs` and the `silent` flag. None is part of the
  `analysisCompare` differences.
- **read-track's `analysisReference` names tracks missing from contributor
  shares** once after all differing bands. Only measured tracks count toward
  percentages. `Not counted (nothing measured)` and frozen tracks stay separate,
  even when no tracks were measured.
- **read-track's `audioAnalysis` on a frozen track says a listener can't hear
  it**, with or without a listener there, in place of a reading: Live plays the
  freeze audio in place of the devices, so a listener reads silence. A frozen
  `analysisReference` gets the same line, and a mix's shares list a frozen track
  as `Not counted (frozen, so a listener can't hear it)`.
- **read-track skips comparison with a silent `analysisReference`** (below -70
  LUFS). It identifies the silent bars and gives no band differences or
  contributors. A silent mix is skipped the same way, with a line pointing at
  `analysisRange`. `analysisCompare` still compares silent ranges.
- **read-track's `audioAnalysis` flags a crest under 6 dB as `low_crest`.** It
  says what was measured, not why: a steady part reads low without any
  compression.
- **read-track's `audioAnalysis` reads a side over 100 dB under the mid as
  `mono`**, the same as no side at all, in a reading and in the
  `analysisCompare` differences.
- **read-track's `analysisCompare` differences name a band's side vs mid as the
  readings do**: `S/M lo mono→-10`, `S/M lo -10→all-side`. Going to or from
  `mono` always counts as a change; anything else (`all-side` included) must
  differ by 1.5 dB. A band that reads the same both times, or is `silent` in
  either range, is left out.
- **read-track's `audioAnalysis` band levels are the mean of left and right
  power**, so a band whose sides cancel (`all-side`) reads its real level, not
  the floor. Tilt, the reference compare and its contributor shares follow the
  same rule. An older listener sends mid only, and its levels are shown as sent.
