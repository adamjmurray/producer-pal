---
translate: true
title: Clip Automation
description:
  Ask Producer Pal to automate volume, pan, sends, and device parameters on
  Session and Arrangement clips. What it can do, what it can't, and how to ask.
---

# Clip Automation

Producer Pal can read and write automation on your clips: mixer **volume**,
**pan** and **sends**, and **device parameters**. Ask for it in plain words,
like "fade the pad in over the first four bars".

It needs the [remote script](/guide/remote-script). Writing automation also
needs Live 12.4 or later. On Live 12.3, reading and clearing still work.

## Session Clips

A session clip holds its own automation (clip envelopes). Producer Pal can read
it, write it, and clear it, and it travels with the clip when you duplicate it.

A read tells you when an unwarped audio clip's envelopes won't play, and when a
clip has envelopes Producer Pal can't see (modulation, Gain, or MIDI CC).

## Arrangement Clips

You can write automation on arrangement clips too. In the Arrangement,
automation belongs to the _track_, not the clip, so Producer Pal writes the
track's automation lane over exactly the span of the clip. A few things follow:

- **It can't read the points back or clear it.** Live's API doesn't show a
  track's arrangement automation (Producer Pal can tell which parameters have a
  lane). To change it, write it again: that overwrites the lane over the clip's
  span. After the clip ends, the lane returns to its old value. A coding agent
  can read the points of the last saved file with the
  [`ableton-read-als` skill](/guide/skills#companion-skills).
- **The automation stays on the track.** If you move the clip, the automation
  stays where it was. Automate the arrangement last, once the clips stop moving.
- **The clip gets a new ID.** The clip itself (notes, audio, settings) is kept.
- **Turn off Lock Envelopes first.** With **Options > Lock Envelopes** on, Live
  keeps automation where it is and Producer Pal's writes don't reach the track.
  Producer Pal says so when it can tell, but it can't always: if nothing seems
  to happen, check this setting. The same goes for copying an automated session
  clip into the Arrangement.

Copying an automated session clip into the Arrangement also writes its
automation onto the track, over the copy's span. For each parameter the clip
automates, that replaces what the lane held there. Other parameters' lanes, and
the lane outside the span, are kept. A copy longer than the clip loops its
automation, as playback would.

### Overridden automation

If you move a parameter by hand, or ask for a new value on a parameter that has
arrangement automation, Live ignores the whole lane until you press **Re-Enable
Automation**. Producer Pal says so when its write does this. Writing a new
envelope re-enables the parameter's automation for you.

More detail:
[Arrangement Automation Replaces the Lane Over the Clip](/features/limitations#arrangement-automation-replaces-the-lane-over-the-clip)
and
[Some Moves Drop Clip Envelopes](/features/limitations#some-moves-drop-clip-envelopes).

## Plug-ins With Full Control {#hosted-plug-ins}

Parameters of a plug-in added with [full control](/guide/plugins) can be
automated too. Live shows them under generic slot names, like "Slot 002". See
[Full Plug-in Control: Automation](/guide/plugins#automation).

## Per-Note Expression (MPE) {#mpe}

Producer Pal can bend, press or slide one note of a chord while the others stay
put. It does this with **PPal MPE Adapter**, a Max for Live MIDI effect that has
its own Bend, Pressure and Slide parameters for every pitch. The curves are
ordinary clip automation on those parameters.

Besides the remote script and Live 12.4, you need:

- **An instrument that supports MPE**, such as Wavetable, on the same track
  after the adapter. The AI can add the adapter for you.
- **The adapter in your User Library.** It installs with Producer Pal. If it's
  missing, install from the Chat UI's **Settings → Installation**, or ask the AI
  to install Producer Pal.
- **A matching bend range.** The adapter's **Bend Range** (1 to 48 semitones, 48
  by default) must be the same as the instrument's per-note bend range, or bends
  land on the wrong pitch.

A few things to know:

- **A curve belongs to a pitch, not a note.** It shapes every note of that pitch
  in the clip while it runs. If you transpose the notes, the curves stay on the
  old pitches.
- **It's built to add to MPE already in the notes**, recorded from a controller
  or drawn in Live. Producer Pal can't see or edit that MPE, and
  [some note edits remove it](/features/limitations#replacing-a-note-removes-its-mpe).
  The adapter's curves aren't stored in the notes, so note edits leave them
  alone.
- **Copying the clip to another track drops the curves**, as with any device
  automation. Duplicating the whole track keeps them.
- **Timing isn't sample-accurate.** Values update every 10 ms.

## Try Asking

- "Read the automation on the clip in track 2, scene 1."
- "Fade the volume of the pad clip in over the first four bars."
- "Sweep the Auto Filter's frequency on the bass clip up across all eight bars."
- "Pan the hi-hat clip slowly from left to right."
- "Add a send 1 swell on the last bar of the vocal clip."
- "Clear the volume automation on that session clip."
- "Bend only the top note of that chord up two semitones over the first bar."
- "Add a slow pressure swell to the E3 in the pad clip."

## How It's Written

For the curious: the AI writes each automation line as a parameter plus a list
of points, using the same `bar|beat` positions as notes. Points are joined by:

| Joiner | Meaning                                                                                   |
| ------ | ----------------------------------------------------------------------------------------- |
| `/`    | straight ramp to the next point                                                           |
| `_`    | hold the value, then jump at the next point                                               |
| `~N`   | curved ramp, `N` from -1 to 1: above the straight line when positive, below when negative |

For example, `1|1 0 / 3|1 0.8 _ 4|1 0.2 ~0.5 5|1 1` ramps from 0 to 0.8 over two
bars, holds it until bar 4, jumps to 0.2, then curves up to 1 at bar 5.

- **A plain value is raw**, usually 0 to 1, not the units Live shows (a filter
  in Hz, a percentage). Mixer volume 0.85 is 0 dB. Pan runs from -1 (hard left)
  to 1 (hard right).
- **A value in parentheses is what Live shows**: `1|1 (-12 dB) / 3|1 (0 dB)`,
  `(2 kHz)`, or an option by name like `(High-pass)`. A ramp between two of them
  is still a straight line in raw values, so it may not look straight in Live's
  units.
- **Mod wheel, pitch bend and other MIDI CCs** are automated through Live's CC
  Control MIDI effect, placed before the instrument. Its values use MIDI's range
  (0 to 127; pitch bend -64 to 64), not 0 to 1.
- **Each line replaces that parameter's whole envelope.** On a session clip, an
  empty line clears it.
- **On an arrangement clip**, bar 1 is where the clip starts. The points run
  once across the clip, however it loops.
- **Session audio clips must be warped.** An unwarped audio clip can't play
  envelopes, so writing one is refused until warping is on. Arrangement clips
  don't need it, since their automation is on the track.

The tool settings are `include: ["envelopes"]` on
[Read Clip](/features/tools#ppal-read-clip) and `envelopes` on
[Update Clip](/features/tools#ppal-update-clip). Reading envelopes works on
session clips only.
