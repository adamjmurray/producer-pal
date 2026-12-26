---
name: ableton-record-audio
description: >-
  Record a bar range of one Ableton Live track, or the Main mix, to an audio
  file in real time and print its path. Taps the track after its devices by
  default, so its mute, solo and fader don't matter. Use to hear or analyze a
  passage, one sound at any point in its chain, or quick repeats while editing a
  sound. Any platform, through Producer Pal's REST API. No API key.
---

# Ableton: Record Audio

`record-audio.mjs` records a range of one track through Producer Pal in one
command and prints the recorded file's path. Pair it with
`ableton-analyze-audio` to hand the file to an audio-capable LLM.

## Record or bounce?

- **Record** (this skill): a bar range, one track at any point in its chain,
  quick repeats while you edit a sound. Takes as long as the passage plays. The
  file uses Live's Record settings (file type and bit depth; WAV, 24-bit by
  default), so it's large: about 0.6 MB per bar of stereo at 108 BPM.
- **Bounce** (`ableton-export-audio`): the whole arrangement, offline, to MP3.
  Smaller and better for a full mix. macOS and Windows only.

## Running it

**The command takes as long as the passage plus a few seconds.** Give it a
timeout longer than that, or run it in the background and wait for it. **Never
kill it mid-run**: it cleans up after an interrupt (up to 30 s), but a second
interrupt or a hard kill leaves the Live Set changed (a temp track, other tracks
disarmed, the start position moved).

**One run at a time.** Two runs that start together can both pass the check and
fight over the transport.

## What a run does

1. Adds an audio track named `PPAL-RECORD-TEMP-<6 hex>`, fed from the source
   track at the tap, with monitoring off so nothing plays twice.
2. Disarms every other armed track (every armed track records) and arms the new
   one.
3. Records the range with `ppal-playback` `play-arrangement` (`record`,
   `startTime`, `endTime`). The transport stops at the end.
4. Checks there is one take, starting at `--start` and covering the range, and
   reads its file.
5. Puts back the arm states, the arrangement loop (turned off for the run only
   if it would wrap inside the range) and the start position, then deletes the
   temp track.

## What it changes

- **The file stays where Live wrote it**: the project's `Samples/Recorded`
  folder, or a Temp Project under Live's recordings folder for an unsaved Set.
  Nothing deletes it, so recordings pile up there. Delete one when the **user**
  is done with it.
- **The Set ends as it was**, except:
  - The undo history: the temp track, the recording and the cleanup each add
    steps.
  - Playing the arrangement hands tracks that Session clips had taken over back
    to the Arrangement.
  - The transport ends stopped, even if it was playing before.

## Prerequisites

- Ableton Live with the **Producer Pal** device loaded. REST API on port 3350
  (`PPAL_PORT` to override).
- Live's **Count-In set to None** (Settings → Record, Warp & Launch). Recording
  is refused otherwise, and the script passes the message on.
- **Arrangement Record off.** The script refuses if the switch is on or cannot
  be read, even if the transport looks stopped during Count-In.
- **No Session clips playing.** Recording writes them into the Arrangement on
  their tracks, so the script refuses. Stop them first (`ppal-playback`
  `stop-all-session-clips`).
- Node.js 18+, no npm packages. Any platform: no UI scripting.

## Usage

```bash
node record-audio.mjs --track "Bass" --start "1|1" --end "5|1"   # 4 bars of Bass
node record-audio.mjs --track Main --start "9|1" --end "17|1"    # the whole mix
node record-audio.mjs --track "Pad" --start "1|1" --end "3|1" --tap pre-fx
```

Quote `bar|beat` values: an unquoted `|` is a shell pipe.

`--track` takes a track name, or `Main` for the whole mix. The script fails with
the list of tracks if no track has that name, and when two names differ only by
case.

`--tap` picks where the signal is taken from the source track:

| Tap                 | Gives                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `post-fx` (default) | After the track's devices, before its fader. Mute, solo and volume don't affect it.       |
| `pre-fx`            | Before the track's audio effects. On an instrument track, the instrument's output.        |
| `post-mixer`        | After the fader, pan and mute. A muted track, or one silenced by a solo, records silence. |

If Live doesn't offer the default tap for an input (possibly `Main`), the script
records Live's own choice instead, says so on stderr, and names it in `tap`,
e.g. `"Post Mixer (Live's choice: no Post FX)"`. Then the mixer may apply. An
explicit `--tap` that isn't offered fails. Before arming, the script checks the
actual source, tap and monitoring state. If Live substituted another offered tap
or monitoring is still on, the script stops.

Output on stdout:

```json
{
  "audio": "/…/Samples/Recorded/<take file>",
  "track": "Bass",
  "tap": "Post FX",
  "start": "1|1",
  "end": "5|1"
}
```

## Gotchas

- **The take runs 20 to 80 ms past `--end`**: the stop lands a little late.
- **Track names must be unique.** Routing goes by name, so a name two tracks
  share fails with their paths. Rename one. A track named `Main` clashes with
  the Main mix the same way.
- **On any failure the script cleans up first**, then exits 1 with the error and
  any cleanup step that failed too. That includes a take that is missing, short
  or doesn't start at `--start`. If cleanup fails after a good recording, the
  JSON is still printed, and the exit code is 1.
- **An interrupted run exits 130** (143 when terminated) after it has cleaned
  up, so a caller can tell an interrupt from a failure.
- **If cleanup has to stop playback**, it confirms playback has stopped and
  Arrangement Record is off. Otherwise it skips re-arming and names the tracks.
- **Re-arming can fall short with Live's exclusive arm**: arming one track can
  disarm another. The script checks and names any track left disarmed.
- **If another armed track recorded anyway**, the script fails and names it.
  Check that track for new clips in the range; Undo in Live removes them.
- **`PPAL-RECORD-TEMP-<6 hex>` is a reserved track-name pattern.** The script
  refuses to start if any track matches it. Wait for the other run to finish. A
  killed run leaves one, and Undo after a run can bring one back: ask the user
  to check the track, and delete it to run again.
