# MPE Adapter Device (Spike)

The Live API can't read or write the per-note pitch bend, pressure and slide
stored in a clip. The idea: a Max for Live MIDI effect on the track adds that
expression as the clip's notes play, from its own timeline. Nothing here ships.
This page records what a throwaway probe proved and what is still open.

## What the probe proved

Live 12.4.16. A session clip holding C3, E3 and G3 for four bars, then the probe
device, then Wavetable. The track's audio was recorded and its pitches measured.

- **A device can target one note.** With the patcher's `is_mpe` flag on, Live
  gives the device each clip note on its own MIDI channel (2, 3, 4 for the
  chord). A pitch bend sent on E's channel just before its note-on gave C3, F#3,
  G3. C and G didn't move.
- **Mid-note works too.** A bend sent on G's channel two seconds into the note
  moved it to A3 and left the other two alone.
- **Live resets each channel first.** Before every note-on it sends pitch bend
  centre, pressure 0 and slide (CC 74) 0 on that note's channel. A device has to
  send its own values after those, or they are wiped.
- **The flag is required.** With `is_mpe: 0` all three notes arrive on channel
  1, so a bend hits the whole chord.
- **Wavetable's per-note bend range is 48 semitones** by default: 341 of 8192
  was exactly 2 semitones. The range is a setting of each instrument, so a bend
  in semitones needs it.

## How the probe device works

- A Max MIDI effect with `"is_mpe": 1` at the top of its patcher.
- `midiin` → a `v8.codebox` → `midiout`. The code reads raw MIDI bytes, keeps a
  pitch → channel map of held notes, and writes its own bend, pressure or CC 74
  on a note's channel.
- The `.amxd` was written by a script, with no patching in Max: a 32-byte header
  (`ampf`, `mmmm` for a MIDI effect, `meta`, `ptch` + length) and then the
  patcher JSON. [plugin-hosting.md](plugin-hosting.md) builds its devices the
  same way.
- A device's `v8` can call the Live API, so it can find out what is playing on
  its own track.

## Not tested

- **Pressure and slide by ear.** Both were seen arriving from Live, and sending
  them uses the same path as the bend. No instrument was set up to make them
  audible.
- **A clip that already has MPE curves.** Whether the device's values replace
  Live's or fight them as the curve plays.
- **Timing.** The probe ran its MIDI through `v8`, which is not sample-accurate.
  Good enough to hear; unknown for fast curves.
- **Arrangement clips**, and more notes than there are channels (15).

## Open design questions

- **The data lives in the device, not the clip.** Moving, duplicating or
  deleting a clip won't carry the expression unless something syncs it. Live's
  Note Expression editor won't show it.
- **Matching the timeline to notes.** Arrangement is song time plus pitch. A
  session clip needs the device to know which clip is playing and where,
  including loops and launch offsets.
- **One adapter per track**, before the instrument.
- **A second notation** to spec, teach in the Skills and round-trip.
- **Baking.** Recording the adapter's output onto another track might turn it
  into real clip MPE.
