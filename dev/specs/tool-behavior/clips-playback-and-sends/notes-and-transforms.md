# Notes and transforms

Part of [Clips, Playback and Sends](README.md).

## The scale transforms snap to

`snap()` and `step()` use the scale of the clip being edited, the `scale:mask`
variable. update-clip reads it after writing any `scale` of the same call. A
clip with its scale off, or on chromatic, has no mask, so they pass notes
through, even while the Live Set has a scale. create-clip has no clip to read
yet, so it uses the scale it was asked for, or else the Live Set's, which a new
clip starts with. On Live older than 12.4.15, clips have no scale and every
transform uses the Live Set's. An audio clip's transforms use the Live Set's
too.

## Transform counts

`ppal-create-clip` and `ppal-update-clip` (transforms alone, or with `notes`)
report what the transforms did to the notes, by comparing each note before and
after:

- `transformed`: notes the transforms changed or made that are still in the
  clip.
- `deletedNotes`: notes the transforms removed (driven to 0, or merged into
  another). It pairs with `mutedNotes`; `deleted: true` on an entry means
  something else (another clip in the call moved onto it). Only notes the clip
  held count: pieces a `ratchet` made and then deleted don't, but the note they
  replaced does. A `merge()` keeps one note of each group it joins and deletes
  the rest; a short note swallowed by a longer one is deleted and the longer one
  counts as unchanged.
- A note a transform selected but left exactly as it was counts as neither
  (`velocity += 0`, a ratchet with no grid line to cut at, a split with no cut,
  `merge()` on a lone note). A `repeat` counts its copies, not the originals.
  Values are compared at 32-bit float resolution, the way Live stores them, so
  writing back the value a note already holds changes nothing.
- `transformed: 0` is reported when transforms ran and changed nothing. Only
  `deletedNotes` is left out at 0, and `transformed` is absent when no transform
  ran.
- When transforms ran and changed and deleted nothing, the clip's entry says why
  in `detail`, because the two causes need different fixes: "no notes matched
  the selector", or "the transforms changed none of the N matched notes" ("the
  transforms didn't change the 1 matched note" for one). `preTransforms` and
  `transforms` are judged together. Neither is said when a statement failed or
  was skipped (an expression error, a failed `where()`, a skipped note op),
  since that has its own detail, nor when every statement was an audio-only
  parameter ignored on a MIDI clip. Every tool that runs transforms says it the
  same way (update-clip, create-clip, and duplicate through update-clip). With
  `duplicateLoop`, preTransforms and the later notes/transforms stage are judged
  together, the stage that matched more notes giving N.
- `preTransforms` and `transforms` in one call count as one pass running both
  would, against how each note started: a note both changed counts once, and one
  that `transforms` puts back as it was counts as neither. When `transforms`
  deletes every piece a `preTransforms` `ratchet` or `split` made, the note they
  replaced counts as deleted. With `duplicateLoop` the two passes re-read the
  clip around Live's double, so they can't share a starting point: each compares
  its own before and after, the report is their sum, and a note changed in both
  counts twice.

## Notes an edit keeps

`ppal-update-clip` changes the notes it keeps in place, so they keep their MPE
(per-note pitch bend, pressure and slide). It adds new notes, and removes only
the ones that are gone.

- A note restated at its pitch and start is the same note. It takes the new
  note's values and keeps its MPE. With `code`, this is how every returned note
  is matched.
- A note that `split`, `ratchet` or `merge` replaces loses its MPE. So does a
  note cleared by `preTransforms`, even when `notes` writes it again.
- The result doesn't mention MPE: the Live API can't see it.

## Notes outside the region

Live keeps a note that starts before the clip's region or at or after its end,
but never plays it. A note far enough out is also past the window every note
read and rewrite uses, so it drops out of `noteCount` and later reads. On a
looping clip the window ends at `loop_end`, so every note at or past it drops
out, and no edit (replace, transform, delete) touches it. No refusal, no skip:
the write lands as asked, and the clip's entry says so in `detail`:

- `ppal-create-clip`: `N notes landed outside the region and won't play`, for
  the notes the call wrote (after any transform).
- `ppal-update-clip` that moves the region (`start` or `length`) and edits
  notes: `N notes are outside the region and won't play`, for every note the
  clip then holds outside it, since the region move is what put them there.
- `ppal-update-clip` that edits notes and leaves the region alone:
  `N notes landed outside the region and won't play`, for the notes the edit put
  there. Notes that were already outside are not counted, so a clip with old
  overhang doesn't nag on every edit.
- An update with `duplicateLoop` or `arrangementLength` is not checked: either
  can change the region after the notes are written.
- Muted notes are never counted. `code` rewrites are not checked yet.

### What plays

The region is what the clip sounds, not what its markers span:

- A session clip plays `start_marker`..`end_marker`, or when looping from the
  earlier of `start_marker` and `loop_start` to `loop_end`.
- An arrangement clip also stops where it ends on the timeline. Live keeps a
  trimmed clip's notes and markers and only shortens the clip, so a 2-bar piece
  cut from an 8-bar clip still holds 8 bars of notes and an `end` of `9|1`. This
  is true of every trim: `arrangementSplit`, a shorter `arrangementLength` (on
  `ppal-update-clip` or `ppal-duplicate`), a `sourceStart` copy, and a clip
  trimmed by hand in Live. No tool deletes the notes it trims away, so dragging
  the clip's edge back out in Live restores them.
- A looping arrangement clip that ends partway round its loop plays two
  stretches: `loop_start` up to where it stops, and `start_marker`..`loop_end`.

Edits reach every note a read lists, silent ones included, so `read-clip` keeps
listing them and says which ones sound. When any listed note starts outside what
plays it adds:

- `unplayedNotes`: how many do.
- `plays`: the stretch that sounds, in the clip's meter with the end excluded
  (`"3|1-5|1"`), or two comma-separated stretches.

Neither field is shown when every listed note plays.

## Notes cut short by an overlap

Live holds no two overlapping notes at one pitch: it cuts the earlier one at the
later one's start. A write that overlaps notes this way (a quarter note on every
eighth beat in 6/8, say) lands shorter than written, and the clip's entry says
so in `detail`: `N notes shortened by the next note at the same pitch`.

- Every path that writes notes checks it: `ppal-create-clip` (notes, and `code`
  as its own write), and `ppal-update-clip` notes, transform-only edits and
  `code` rewrites. A notes write in any notation counts: the cause is Live's
  rule, not the spelling.
- The clip is read back and compared with what was written, and only when two
  written notes at one pitch overlap, so a write with no overlap costs no read.
  A note already restated from the clip counts too when a new note cuts it.
- Counted apart from the muted variants below, so a note is never reported
  twice. A muted note cut by a muted note is not counted: neither is visible.
- A create-clip call with `code` reports the code's overlaps, not those of the
  `notes` it replaced.

## A pitch list read as a scale

In bar|beat, `C3 D3 E3 F3 1|1,2,3,4` plays all four pitches on every beat, but
it's what a model writes when it means one pitch per beat. When a bare list of 3
or more pitches sits over exactly as many positions, the notes land as written
and the clip's entry says so in `detail`:
`all 4 pitches play on each beat (16 notes). If you meant one pitch per beat, write [C3 D3 E3 F3] 1|1,2,3,4 instead`.

- `ppal-create-clip` and `ppal-update-clip` notes writes check it; a create with
  `code` doesn't, since code replaced the notes.
- A pitch bracket, a repeat (`x3`) or a different count of positions isn't
  flagged: those are how chords and lines are written. Two pitches aren't
  either, since a dyad on two beats is common. A bracket after the group's
  positions just ends the group (`C3 E3 G3 1|1,2,3 [C4 D4] 2|1,2` is flagged).
- The positions in the rewrite are counted in the clip's own meter, so in 6/8 an
  eighth is one beat.
- Only flagged when the group is just distinct pitches then distinct plain
  positions and the rewrite parses, so the count holds and the rewrite loses
  nothing. A setting or bar copy among them, an out-of-range pitch, or any `v0`
  in the string (it can delete the group's notes) means no hint.
- Only the first such group in a string is reported. Stark and MIDI JSON have no
  such shape.

## A beat past the bar

`1|5` in 4/4 lands at `2|1`, and `1|9` at `3|1`, which is rarely what was meant.
The position is honored and the call warns:
`Beat 9 exceeds the bar (beatsPerBar=4); it will land in a later bar — did you mean a higher bar number?`

- The same check covers a standalone position (`start`, a locator time, an
  envelope point), a transform range bound and a beat written in bar|beat
  `notes`.
- A transform range's end may be the next bar's downbeat (`1|1-1|5` in 4/4, the
  whole of bar 1) and is quiet; anything later warns. Everywhere else the first
  beat past the bar's last warns.
- `notes` warns once per call, naming the first such beat, however many notes or
  clips it covers. The meter is each clip's own.
- A repeat or bar copy that runs over the bar line is normal and quiet; only the
  repeat's written start is checked.

## Muted notes

No note notation can spell a muted note, so a muted note read back as an
ordinary one and the model took it for a note that plays. Muted notes (Live's
`mute` flag, "deactivated" in the UI) don't exist to the model:

- **Reads hide them.** `read-clip` leaves them out of `notes` and out of every
  count (`noteCount`, notes outside the region), so a count always matches what
  a read shows. It reports how many it hid as `mutedNotes`, only when there are
  some, so a clip of only muted notes isn't read as empty.
- **Edits treat them as absent and leave them in place.** Transforms don't
  select, change, delete or count them, and neighbor functions (`legato`,
  `note.index`, ...) skip them. Merges, transform-only updates and `code`
  rewrites leave them as they were. A transform-only update on a clip of only
  muted notes is ignored, and says so.
- **A note whose pitch is outside 0-127 is skipped with a warning** in every
  notation (bar|beat, MIDI JSON, Stark notes and chord symbols) and in the notes
  `code` returns. It is never clamped: a clamped pitch is a note nobody wrote. A
  transform is not a notation: its `pitch` result is clamped to 0-127, like its
  other values.
- **An out-of-range velocity, velocity deviation or probability is clamped with
  a warning** in bar|beat, MIDI JSON and `code` notes. MIDI JSON and `code` warn
  once per clip, counting each key (`v outside 1 to 127 (2)`), and report
  malformed notes they dropped the same way. Two other changes are reported in
  the same warning: a duration under 0.001 raised to it (`d below 0.001`; not on
  a delete marker), and a `d`, `v` or `vd` replaced by its default because it
  isn't a number (`non-numeric vd set to 0`). `vd` is coerced first, so a
  numeric string like `"5"` is used and stays quiet; `d` and `v` take only real
  numbers. An omitted value is no change and says nothing.
- **A note written at a muted note's pitch and start replaces it**: the model
  asked for a note there. A delete marker aimed at one is a no-op, since the
  note doesn't exist to it. A transform that moves a note there replaces it too,
  and the clip's entry says so in `detail` (with a count when several), since
  the model never asked for that note's slot.
- **Overlaps follow Live**: Live cuts whichever same-pitch note starts earlier
  at the next one's start, muted or not. After a note write the clip is read
  back (when it has muted notes or same-pitch overlaps), and `detail` says when
  a muted note shortened a note, or a note shortened a muted one. A `code`
  rewrite is a note write too, so update-clip says the same of it. A clip
  create-clip just made holds no muted notes, so its `code` has nothing to
  report.
- **Bar copy skips them**: they aren't in the source bar the model sees.
- **Copying a whole clip keeps them** (duplicate to a new place, take lanes);
  that isn't an edit of notes the model sees. Replacing, emptying or moving a
  clip carries or drops them with it.
- **Native Live operations act on them**, because Live does: `quantize` moves
  them and `duplicateLoop` copies them. The entry's `detail` says how many
  (`quantized 2 muted notes`, `duplicateLoop copied 1 muted note`). Quantize
  counts only the muted notes that moved, and on a clip of only muted notes that
  moved none it says so, so it never looks like nothing happened. A clip with no
  muted notes costs one note read for a quantize and one for a `duplicateLoop`.
- Clearing a clip (`preTransforms: "delete"`) leaves muted notes behind, so the
  read then shows an empty clip with `mutedNotes`.

Showing them with a marker was rejected: no notation can spell one, and a marker
spreads into every serializer and the Skills. Letting edits touch them would
change notes the model can't see and report counts that don't match a read.
