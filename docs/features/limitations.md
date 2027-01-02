---
title: Limitations
description:
  What Producer Pal can't do in Ableton Live, with workarounds where possible.
  Covers VST/AU plug-ins, arrangement automation, audio, and time signatures.
---

# Limitations

These are design boundaries, not bugs. They come from what the Live API and Max
for Live expose. For things that are broken or surprising, see
[Known Issues](/support/known-issues).

## VST/AU Plug-in Internals Can't Be Controlled Directly

Producer Pal can open or close a plug-in's editor window and
[list the plug-ins you have installed](/features/tools#ppal-library) (both Live
12.4+), but it cannot read or set the parameters inside a third-party VST/AU
plug-in that Live loaded.

::: tip Workaround: add the plug-in with full control

Ask Producer Pal to add the plug-in with [full control](/guide/plugins). It
loads inside a Producer Pal wrapper, and the AI can read and set every
parameter. A plug-in already in your Set can't be converted.

:::

::: tip Workaround: map the parameters you need

Map them onto the Live plug-in device with Live's
[Configure mode](https://www.ableton.com/live-manual/12/working-with-instruments-and-effects/#plug-in-configure-mode)
by expanding the device, clicking **Configure**, then clicking the controls you
want in the plug-in's window. Producer Pal can then set those mapped parameters
like any other device parameter.

You map them yourself, up to 128 parameters, and not every plug-in parameter is
mappable, so pick the ones that matter most.

**Save the mappings in a rack, not a plug-in preset.** Saving a preset for the
plug-in device on its own loses the mappings (still true as of Live 12.4). Wrap
the plug-in in a rack and save a rack preset instead. A rack preset keeps the
mappings of every plug-in inside it.

:::

::: tip Workaround: use Live's own devices

Live's instruments and effects expose every parameter, so anything built from
them works fully: no mapping step, nothing to keep in sync.

:::

## Some Moves Drop Clip Envelopes

A session clip's envelopes are safe through most edits: they live in the clip,
so they travel with it. In the Arrangement, automation belongs to the track, so
it stays where it was when a clip moves (see
[below](#arrangement-automation-replaces-the-lane-over-the-clip)).

Moving or duplicating a session clip **to another track** drops its device
envelopes, even if that track has the same devices. The track's own volume, pan
and send envelopes are kept, and the result says when device envelopes were
dropped.

Some moves and copies have to **re-create** the clip (from its notes for MIDI,
from its sample for audio), which leaves all of its envelopes behind:

- moving or duplicating a clip onto or off a take lane
- moving or duplicating an arrangement clip into a session slot

A re-created audio clip also loses any warp markers you edited by hand, and the
result says which of the two applied.

## Replacing a Note Removes Its MPE

Per-note expression in a MIDI clip (MPE: per-note pitch bend, pressure or slide,
recorded from an MPE controller or drawn in Live) stays with its note. Adding
notes, or changing a note's velocity, pitch, timing or length, keeps it. A note
loses its MPE when an edit replaces it:

- splitting it, ratcheting it or merging it with others
- clearing notes and writing them again, even the same ones
- moving or duplicating its clip onto or off a take lane, or moving an
  arrangement clip back into a session slot

Producer Pal can't see MPE in a clip, so it can't warn you or put it back;
Live's undo restores it. Keep a copy of a clip with MPE you care about before
asking for edits like these.

Producer Pal can add per-note expression of its own as clip automation, which
these edits don't remove unless they re-create the clip. See
[Per-Note Expression](/guide/automation#mpe).

## Arrangement Automation Replaces the Lane Over the Clip

Live's API can't read or draw a track's arrangement automation directly. With
the [remote script](/guide/remote-script), Producer Pal writes automation onto
an arrangement clip by writing the track's automation lane over exactly that
clip's span. That comes with limits:

- Producer Pal can't read the lane's points back from the open Set (it can tell
  which parameters have a lane), or clear it. A coding agent can read the points
  of the last saved file with the
  [`ableton-read-als` skill](/guide/skills#companion-skills). Writing again
  overwrites it over the clip's span, and the lane returns to its old value
  after.
- The clip is re-created to do it, so it comes back with a new ID.
- Moving an arrangement clip leaves its automation where it was.

## Audio Content Can't Be Recognized or Generated

Producer Pal can manage audio clips (set gain, pitch, and warp settings, change
clip length, arrange clips in the Arrangement, and load and manage samples on
Simpler instruments, Drum Rack pads included). With a PPal Analyzer on a track
it can measure level, stereo width, phase and frequency balance while Live
plays, for mixing advice. It can't recognize what the audio is: no detecting key
or tempo from a waveform, no synthesizing audio from scratch. The one
audio-to-MIDI route is Live's own
[conversion of an audio clip to a new MIDI track](https://www.ableton.com/en/manual/converting-audio-to-midi/)
(drums, melody or harmony), which needs the
[remote script](/guide/remote-script).

If your AI app and model accept audio, Producer Pal can
[send a clip's source file](/features/tools#sample-audio) for the AI to listen
to. That is off by default.

::: tip Workaround: drive it from a coding agent

A coding agent runs outside Live, with a real runtime and a filesystem, so the
[companion audio skills](/guide/skills#companion-skills) cover the whole round
trip today: synthesize audio from scratch, render a MIDI track or the entire mix
to a file, and analyze what comes back. That's the better home for it: synthesis
is open-ended enough that an agent writing real code beats any DSL Producer Pal
could teach it.

:::

## Time Signature Changes Aren't Visible

Live lets you change meter partway through the Arrangement. Producer Pal can't
see those changes. The Live API exposes a single song time signature (the meter
at the playhead) and no list of where the changes are, so Producer Pal treats
the whole timeline as one meter.

Two things follow, and both are silent:

- **Arrangement bar numbers are wrong past the first change.** In a Set that
  runs 16 bars of 4/4 and then switches to 3/4, asking for bar 17 lands on
  bar 13.
- **The error moves with your playhead.** The meter Producer Pal reads is
  whichever one is under the playhead, so the same request lands somewhere else
  depending on where the playhead was sitting when you asked.

Live's own API has the same blind spot in its bar-number lookup, which reports
bar 22 for the position Live's ruler calls bar 17, so there is nothing to read
back to catch the mistake.

::: warning Don't arrange with Producer Pal in a Set that changes meter

There is no workaround. If your Set changes time signature, keep Producer Pal
away from arrangement positions: place and move clips in Live's timeline
yourself.

:::

Only positions on the song timeline are affected. Session clips are fine, and so
are **clip** time signatures: each clip carries its own meter, which Producer
Pal reads and sets normally. Arrangement clip positions, arrangement lengths,
and locator positions are the parts that go wrong.

## Tracks Can't Be Grouped or Ungrouped

Live gives Producer Pal no way to put tracks into a group or take them out. The
AI can read groups and work with the tracks inside them, but making or breaking
a group is up to you in Live.

A new track can start out in a group you already have: ask the AI to create it
at the position of a track inside that group. It goes in before that track, and
it can't be the group's last track. The position just after the last one is
outside the group.

## Step Sequencer Clips Can't Be Read or Edited

Live 13 adds step sequencer clips. Producer Pal recognizes one, and can rename,
recolor, move and copy it. But it can't see or change the steps inside, can't
create one, and can't turn a regular MIDI clip into one. That also means it
can't move or copy one onto or off a take lane, or from the Arrangement into a
session slot, since those [re-create the clip](#some-moves-drop-clip-envelopes).
Ask the AI to add notes to one and it will tell you it can't.

If you want the AI to write a pattern, have it use a regular MIDI clip.

This stays true until a Producer Pal update adds it, even if a later version of
Live 13 opens up the steps.

## One Drum Rack Pitch Map Per Track

Reading a track gives the AI a map of which MIDI pitch triggers which drum pad,
so it can place your kick and snare by name instead of guessing. That map comes
from the first Drum Rack on the track, including ones nested inside other racks,
so if you layer several, the AI goes by the first one's pad names.

## Backslashes in Names Read Back Changed

Producer Pal writes a backslash into a track, scene, clip or other name as
written, and Live shows it correctly. But Max for Live changes it when Producer
Pal reads the name back, so the AI sees a different name than the one in Live:

- **macOS:** the backslash is dropped. `Kick\Snare` reads as `KickSnare`.
- **Windows:** it reads as a slash. `Kick\Snare` reads as `Kick:/Snare`.

If the AI then writes that name somewhere else, the changed version is what gets
saved. Leave backslashes out of names you want Producer Pal to work with.

File paths aren't affected in practice. A Windows sample path reads back with
forward slashes (`C:/Users/...`), and one on a network share as
`\\server\share\...`. Live accepts both.

---

For what Producer Pal _does_ do, see [Features](/features) and the
[Tool Reference](/features/tools).
