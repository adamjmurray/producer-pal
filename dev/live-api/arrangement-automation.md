# Arrangement Automation

What Producer Pal can do with a track's arrangement automation lanes, as
measured on Live 12.4.6 through the remote script. On Live 12.3, writing points
needs 12.4 there too (see [clip-envelopes.md](clip-envelopes.md)), and copying a
hand-automated session clip onto the arrangement at a longer and a shorter
length wrote the lane right (checked by eye). Nothing else here is checked on
12.3.

Measure on a track with an instrument. On a MIDI track with no audio output, the
mixer volume's automation followed the clips instead: arrangement copies carried
it, and creating or deleting a clip cleared it.

## Summary

| Capability                      | Route                                     | Catch                     |
| ------------------------------- | ----------------------------------------- | ------------------------- |
| Which parameters have a lane    | `DeviceParameter.automation_state`        | only while in Arrangement |
| A lane's value at a time        | move the playhead, read `parameter.value` | values only, ~10 reads/s  |
| A lane's breakpoints and curves | saved `.als` only                         | as of the last save       |
| Write a lane over a span        | copy a session clip with envelopes        | replaces clips there      |
| Write a lane under a clip       | park, stamp, put back (below)             | new clip id               |
| Clear or remove a lane          | none                                      | —                         |

No Python object holds a track's automation lane. `Track`, `MixerDevice`,
`DeviceParameter` and `Song` have no envelope members, and an arrangement clip's
`automation_envelope(param)` is always None. Max's LOM allowlist has nothing
more (12.4.6 and 12.4.15b1 match).

## Writing: copy a session clip

`Track.duplicate_clip_to_arrangement(session_clip, time)` writes each of the
clip's automation envelopes into the track's lane. Over the copy's span:

- The lane takes the envelope's values for the part of the clip that's visible:
  from the loop start (or start marker) to the clip end. Points past the clip
  end are dropped.
- At the span's end, the lane steps back to what it was before: the old lane
  value, or the parameter's value when there was no automation. It doesn't hold
  the envelope's last value.
- A parameter the clip has no envelope for keeps its lane untouched.
- Outside the span, nothing changes.
- **The copy replaces any arrangement clips under the span**, splitting the ones
  that cross its edges. So carrying automation onto existing notes needs a
  carrier clip that holds the same notes.

Deleting the arrangement copy afterwards leaves the lane as written.

Warped audio clips behave like MIDI clips. An unwarped audio clip writes nothing
to the lane, matching its envelopes never playing.

**Lock Envelopes.** With Options > Lock Envelopes on, the copy places the clip
and writes nothing to the lane, without an error (Live 12.4.16). Nothing in the
Python or Max API reads the setting. What does show it: right after a copy that
wrote a lane, the parameter's `automation_state` reads 1 in the same tick; with
the lock on it stays 0. `ppal-update-clip` `envelopes` and `ppal-duplicate`
check that after copying (`lane-outcome.ts`). A parameter that already had a
lane reads 1 either way, so that case can't be told apart.

**No lane with the lock off** (Live 12.4.17). A missing lane alone doesn't prove
the lock:

- An envelope that never leaves the parameter's current value makes none: one
  point at it (volume, pan, a send and a device parameter), or two with the
  second on the clip's end (pan). With the second point inside the clip, it does
  make one, so look at the lane rather than predict it from the points. Points
  past the clip's end don't change this: flat to the end and moving after it
  still makes none.
- One point at any other value makes a lane, and so does a ramp. A flat envelope
  beside it in the same copy doesn't stop it (reported, not measured).
- On a MIDI track with no instrument (`has_audio_output` 0), no volume, pan or
  send envelope makes one, whatever its shape. Adding an instrument fixes it. A
  session clip there takes and keeps them. Device parameters weren't checked.

The setting is Live's, not the Set's: the saved `.als` is the same with it on or
off, toggling it doesn't mark the Set changed, and it survives a restart. It is
a `LockEnvelope` entry in Live's binary `Preferences.cfg`, which was rewritten
when a Set was saved (not checked: whether the toggle alone writes it). The Lock
Envelopes button is also in Live's accessibility tree on macOS.

**Other lengths.** A copy at the clip's own length does the above. At any other
`arrangementLength`, `ppal-duplicate` writes the lane itself, by stamping (see
[arrangement-operations/core-techniques.md](arrangement-operations/core-techniques.md#stamping-a-session-clips-automation)):
the lane gets the content the final copy will play, looping like playback, and
the clip is then placed from a copy with no envelopes. It skips the stamping for
a clip with no envelopes (`has_envelopes`) and for unwarped audio.

Copying an **arrangement** clip (or moving one, which Producer Pal does by copy
and delete) neither writes nor clears the lane: automation stays at the old
position. Live's own UI moves the lane with the clip; Producer Pal can't, since
it can't read what to carry. A clip re-created on a take lane carries no
envelopes at all.

What carries: mixer volume, pan, sends, track activator, rack macros, and device
parameters inside racks. A rack chain's own volume carried too when written
through `ppal-update-clip` on Live 12.4 (an earlier check found it didn't).
`ppal-update-clip` refuses drum-pad parameters.

## Writing a lane under an existing arrangement clip

Code: `src/tools/clip/envelopes/arrangement/` (`apply-arrangement-envelopes.ts`,
`parking-spot.ts`, `stamp-clip-lane.ts`).

`ppal-update-clip` `envelopes` on an arrangement clip (MIDI or audio) writes the
lane over exactly that clip's span, keeping the clip. The copy that writes a
lane replaces the clips under it, and copying an arrangement clip writes
nothing, so the route is:

1. Make a scratch session clip on the same track (an empty MIDI clip, or a
   warped silent audio clip on an audio track), as long as the clip, and write
   the envelopes into it. Nothing in the arrangement has changed yet.
2. **Park**: `duplicate_clip_to_arrangement(clip, farTime)`, a bar past the
   Set's end and the last clip on the main lane and take lanes, so it lands on
   nothing.
3. **Stamp**: `duplicate_clip_to_arrangement(scratch, clip.start_time)` writes
   the lane and replaces the clip with an empty one.
4. **Put back**: delete the stamped clip whole (the lane keeps what it wrote,
   and copying onto a clip can crash Live, see [crashes.md](crashes.md)), then
   `duplicate_clip_to_arrangement(parked, clip.start_time)` restores the clip
   (new id) and writes nothing to the lane.
5. Delete the parked copy and the scratch clip.

Parking beats re-creating the clip from its notes: the copy keeps everything the
API can't read back (MPE, warp markers, file, gain, pitch). The Set grows while
a clip is parked and shrinks back when it is deleted. The scratch clip must be
warped on audio tracks, or its envelopes never play; the arrangement clip's own
warping doesn't matter.

If putting the clip back fails, the parked copy is the only one holding its
content: it is kept, and the entry names its position and id. A lane can't be
cleared this way either; a flat line overwrites it.

## Reading

**Which parameters are automated.** `automation_state` reads 1 when the
parameter has a lane, at any playhead position, and 2 when the user has
overridden it. It reads 0 while the track plays a session clip or is stopped in
Session (`Song.back_to_arranger` lit, `playing_slot_index` not -1). Session clip
automation also sets it while the clip plays. It's cheap.

**Writing an automated parameter overrides it.** Setting the value of a
parameter whose state reads 1 (a `DeviceParameter` `value`, a send,
`Song.tempo`, or `Track.mute` / `Chain.mute`, which drive the activator
parameters) moves it to 2: Live then ignores the whole lane, everywhere and
during playback, until the user presses Re-Enable Automation. Writing the value
the parameter already holds does not override it.

`automation_state` updates a tick after the write, so a read in the same request
still shows 1 (the same lag as reading values after moving the playhead; even
`Song.re_enable_automation()` followed by a read still shows 2). Values do read
back at once. The write tools therefore read the state before the write and say
so on the target's entry when it was 1 and the value changed. 2, no lane, and 0
(unknown) stay silent. Probed on 12.4 for tempo, track and chain volume and a
rack macro. Mute is checked the same way (the activator's value) but not probed
yet.

**Whether it can be trusted.** A regular track follows the arrangement exactly
when `Track.playing_slot_index` is -1. It is -2 when the track was stopped in
Session (clip stop button) and >= 0 while a session clip plays or Back to
Arrangement is lit. Return and main tracks always follow: they have no clip
slots on Live 12 (`playing_slot_index` throws), and Live 13 return tracks' slots
aren't checked yet. `ppal-read-track` (`mixer`) and `ppal-read-device` (param
values) show `automation` only when the track follows, and otherwise say it's
unknown. `ppal-read-live-set` (tempo) and rack chain mixers (`ppal-read-device`
`chains`) work the same way.

The tempo (`master_track.mixer_device.song_tempo`) and return track parameters
stay readable even with every track stopped in Session. A rack chain's mixer
follows its owning track: its `automation_state` reads 1 while the track follows
the arrangement and 0 while the track is stopped in Session.

**The value at a time.** With the transport stopped, set
`Song.current_song_time` and read `parameter.value` on a **later** request: the
value follows the lane, curves included. `sync_parameter_changes()` doesn't
help; the read lands on Live's next update tick, about 100 ms. So ~10 samples a
second per request loop, values only, no breakpoints. It moves the playhead,
can't pass `song_length` ("Cannot set the Songtime behind the Songlength"), and
reads the wrong thing while the parameter is overridden or the track is in
Session.

**Breakpoints.** The saved `.als` stores each lane as an `AutomationEnvelope`
keyed by the parameter's `AutomationTarget` id, with timed events and curve
controls. The `ableton-read-als` skill reads them
(`examples/skills/ableton-read-als/als-automation.mjs`). Not checked against
lanes drawn in Live. It reflects the last save only, and Producer Pal can't
trigger a save.

## Moving a device

`Song.move_device` keeps or drops the device's automation by where it goes. The
device keeps its id and its parameters' ids either way. Measured on Live 12.4.17
with native devices, for clip envelopes and arrangement lanes alike unless it
says otherwise:

- **To another track**: dropped, with no error.
- **To another slot on its own track**: kept.
- **Into a new Instrument Rack** (`ppal-update-device` `wrapInRack`): dropped.
  The instrument waits on a temp track while the rack is made, so it changes
  tracks twice.
- **Into a rack chain on its own track**, which is also how `wrapInRack` moves
  an effect: clip envelopes kept. Arrangement lanes weren't measured.

Not measured: a move between two chains, and moves to or from return and main
tracks. The tools claim no loss for a move that stays on the track, and treat
return and main tracks like any other (`changes-track.ts`).

Converting a track to a Drum Rack doesn't go through `move_device` and keeps it:
see [conversions.md](conversions.md#track-devices-to-a-drum-rack-pad).

### Copying a device

A copy made by `ppal-duplicate` has no automation, and the original keeps its
own. Measured on Live 12.4.17 with the remote script running:

- **An effect**: Live's own `duplicate_device` leaves the copy without
  automation, arrangement lanes and clip envelopes alike. Lanes were checked
  next to the original and on another track, clip envelopes next to it.
- **An instrument to another track**, through a temp track: no arrangement lane.
- **A chain into its own rack**, its devices through a temp track: no
  arrangement lane on the device.

Not measured: racks and devices on return or main tracks through
`duplicate_device`, drum pad copies (`copy_pad`, and a pad's copy to a new
track), and any copy without the remote script.

## Dead ends

- **Ableton's own remote scripts** read and write session clip envelopes only.
  Push's `AutomationComponent._can_edit_clip_envelope` refuses arrangement clips
  (`is_arrangement_clip`).
- **Live's undo file** (`Preferences/Ableton/Live x/Undo/0.band`) updates with
  every edit, but it's a binary undo log for crash recovery.
- **Menu commands.** No menu item deletes or clears automation. Edit → Delete
  needs a time selection, and Edit → Select Loop only makes one while Live is
  frontmost: driven from the background, Delete stays disabled.
- **Recording.** Arrangement recording (`Song.record_mode` 1 with the transport
  running) does write lanes when the API changes a parameter's `value`, but in
  real time only: a 32-bar lane takes 32 bars of playback. The e2e tests use it
  to make lanes on the tempo, return tracks and rack chains, which clip copies
  can't reach. Disarm every track first so nothing else records.

## Probing

To sample a lane, have each `/probe` request read the value for the time the
previous request set, then set the next time, ~20 ms apart. See
[python-remote-script-api/](python-remote-script-api/README.md) for the probe
route.
