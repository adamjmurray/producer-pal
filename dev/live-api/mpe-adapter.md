# MPE Adapter Device

The Live API can't read or write the per-note pitch bend, pressure and slide
stored in a clip. The workaround: a Max for Live MIDI effect on the track whose
parameters clip envelopes can automate, and which turns those values into
per-note MIDI as the clip plays.

## What the first probe proved

Live 12.4.16. A session clip holding C3, E3 and G3, a throwaway device, then
Wavetable. The track's audio was recorded and its pitches measured.

- **A device can target one note.** With the patcher's `is_mpe` flag on, Live
  gives the device each clip note on its own MIDI channel. A bend sent on E's
  channel moved only E, before the note-on or mid-note.
- **The flag is required.** With `is_mpe: 0` every note arrives on channel 1, so
  a bend hits the whole chord.
- **Live resets each channel first.** Before every note-on it sends bend centre,
  pressure 0 and slide (CC 74) 0 on that note's channel. A device's own values
  have to come after those.
- **Wavetable's per-note bend range is 48 semitones** by default.

## How it works

`max-for-live-device/mpe-adapter/PPal MPE Adapter.amxd` is generated whole from
`adapter.js` beside it (`npm run mpe-adapter:build`) and is not committed:
`npm run plugin-host:build` builds it with the plug-in hosts, and tests, builds
and `install:plugin-host` run that first. It goes on the track before an
MPE-capable instrument.

It ships like the plug-in host wrappers, as a companion device: every build
embeds it and every install copies it to the User Library's
`Presets/MIDI Effects/Max MIDI Effect/`, so Live's browser finds it by name. In
a checkout, `npm run install:plugin-host` copies it. See
[plugin-hosting.md](plugin-hosting.md#installing-the-devices).

- **Parameters.** Three per MIDI pitch, 384 in all: `<pitch> Bend` (semitones,
  -48 to 48), `<pitch> Pressure` and `<pitch> Slide` (0 to 1). Pitch names use
  flats as in Producer Pal's output (`Db3`), MIDI 60 is C3 (`C-2` to `G8`).
  They're hidden from the panel and default to 0.
- **Curves are clip envelopes** on those parameters, written with
  `ppal-update-clip`'s `envelopes` param: `t5/d0/E3 Bend: 1|1 0 / 2|1 2`. Live
  stores them in the clip, plays and loops them, and returns a parameter to its
  manual value (0 unless someone moved it) when the clip stops or a clip without
  that envelope plays.
- **Additive.** The device remembers the bend, pressure and slide Live last sent
  on each channel and sends that plus the parameter's value, clamped. With every
  parameter at 0 the clip's own messages pass through unchanged. By design, a
  clip's own MPE is kept and added to (not yet measured).
- **Bend Range** is a setting on the panel, whole semitones 1 to 48 (the most a
  Bend param reaches), default 48. It should match the instrument's per-note
  range: a bend of N semitones is N / range × 8192 on the 14-bit bend.
- **Playback.** On a note-on the device reads that pitch's three parameters and
  sends what differs from the channel's last values, then the note-on. Every 10
  ms it re-reads them and sends what changed. A released note keeps its
  channel's offset through its release tail, until the next note-on there.

## Measured

Live 12.4.16, with the generated device in front of an MPE instrument:

- A session envelope `E3 Bend: 1|1 2` bent only E3, by 2 semitones (measured
  from the audio). Bend Range 24 doubled it to 4.
- `E3 Pressure: 1|1 0 / 2|1 1` sent a smooth channel-pressure ramp, 0 to 127
  with 128 distinct values, on E3's channel only.
- `G3 Slide: 1|1 0.5` sent CC 74 at 64 on G3's channel, before its note-on.

Live 12.4.17:

- Curves and a changed Bend Range survive saving and reopening the Set, and the
  bend sounds the same. The device keeps no state but its parameter values.
- A copy of the device alone keeps Bend Range and gets no curves. The clip's
  curves stay on the original, and with both in the chain the bend sounds the
  same.
- Copying the clip or the track, and undo, are covered by
  `e2e/mcp/clip/remote-script/ppal-mpe-adapter.test.ts`.

Earlier, with a throwaway device of 384 hidden `live.numbox` parameters and the
same reading model:

- An arrangement clip's lane bent its pitch too, and `ppal-read-clip` reads a
  session envelope back.
- Reading the parameter in `v8` at note-on returned the automated value every
  time, at clip launch and at each loop wrap. No launch handling is needed.
- With no clip automating it, Live returns the parameter to its manual value (0
  there).

## Rejected: curves stored in the device

The first version kept the curves in a stored blob inside the device, keyed by
scene index, and fed them through a messaging protocol. The curves stayed with
the slot instead of the clip, so moving, duplicating or deleting a clip left
them behind, and arrangement clips had nothing stable to key on.

## Known limits

- **Timing** goes through `v8`, which runs in Max's low-priority thread: not
  sample-accurate, and values update every 10 ms.
- **Bend Range stops at 48**, the most a Bend param reaches. An instrument set
  wider bends by the wrong amount.
- **It keeps reading after the first note.** Every 10 ms, for each channel it
  has used, so moving a parameter by hand while stopped sends a message on the
  channel where that pitch last played.
- **A line shapes every note of that pitch** in the clip, not one note.
- **Duplicating a clip to another track** drops device-parameter envelopes
  (Live's behaviour, see [clip-envelopes.md](clip-envelopes.md)).
- **Arrangement lanes** can be written but not read back
  ([arrangement-automation.md](arrangement-automation.md)).
- **`ppal-read-device` lists 200 parameters at a time**, so address a parameter
  by name.
- **Placement.** The adapter must sit before the instrument, and the instrument
  must be MPE-capable.

## A clip's own MPE and note edits

Live keys a note's curves to its `note_id`. Probed on Live 12.4.17 with a Core
Library Set whose clips hold per-note slide (`Lessons/Sets/Drums Lesson.als`, 16
`PerNoteEvent`s), by saving the Set after each edit and counting the events in
its XML:

- Removing notes (`remove_notes_extended`) and adding them back
  (`add_new_notes`) wiped every event: each note gets a new id.
- `apply_note_modifications` kept all of them, through a velocity, pitch and
  start-time change.

So every note edit goes through `writeClipNotes`
(`src/tools/shared/clip/notes/write-clip-notes.ts`), which modifies the notes it
keeps by id, adds the new ones, and removes only the rest:

- **Kept:** a note a transform changes, a note a merge leaves alone or restates
  at the same pitch and start, the original a `repeat` copies, and a `code` note
  at an existing note's pitch and start.
- **Lost:** a note that `split`, `ratchet` or `merge` replaces (the curve covers
  the old length, so no piece clearly owns it), and a `code` note given another
  pitch or start. An edit that keeps no note removes everything and rewrites,
  such as clearing with `preTransforms` and writing new notes.

It never relies on how Live settles an overlap during these calls, which is
undocumented. It cuts overlapping notes itself first, and when a note would land
where another still is, it moves the changed notes past the clip's content and
then into place.

Checked the same way on Live 12.4.17: every kept note's curves came back point
for point, and the two-step move left the clip's length, loop and markers alone.
When a note is shortened, Live keeps its points past the cut and adds one at the
cut. A move that re-creates the clip (onto a take lane, or an arrangement clip
into a session slot) loses the MPE; an arrangement move to another track keeps
it.

Nothing in the result says MPE was lost: the Live API can't see it. The only
known way to edit stored clip MPE is the clip's XML in the saved `.als`. Users
are told in `docs/features/limitations.md`.

## Not tested

- Recording the adapter's output onto another track, to turn it into real clip
  MPE.
- Pressure and slide by ear.
- A clip with MPE of its own playing through the adapter.
- Which parameters Live lists first for a device this size (where Bend Range
  lands in the device's parameter order).
- More held notes than MPE channels (15), and the adapter inside a rack.
