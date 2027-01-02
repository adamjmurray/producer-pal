---
name: ableton-section-snapshot
description: >-
  Save a bar range of an Ableton Live arrangement to disk, show what changed
  since, and put it back. Use before reworking a section, and when the user says
  it was better before or wants an earlier version back. Any platform, through
  Producer Pal's REST API.
---

# Ableton: Section Snapshot

`section-snapshot.mjs` saves every arrangement clip in a bar range, plus the
mixer, to a folder. Later it can list what changed, or put the section back.

Live's undo steps back through everything in order. This brings back one
section, hours later, and keeps the work done elsewhere.

## Commands

```bash
node section-snapshot.mjs save --start "33|1" --end "49|1"
node section-snapshot.mjs diff "<snapshot folder>"
node section-snapshot.mjs restore "<snapshot folder>"
```

Quote `bar|beat` values: an unquoted `|` is a shell pipe. The section stops at
`--end`, so bars 33 to 48 are `33|1` to `49|1`.

All three print JSON on stdout. `save` and `diff` change nothing in Live. They
take a few seconds, or longer while Live is busy.

| Option               | For           | Does                                                          |
| -------------------- | ------------- | ------------------------------------------------------------- |
| `--out <folder>`     | save          | Where to save. Default: a new folder in `./section-snapshots` |
| `--tracks "A,B"`     | diff, restore | Only these saved tracks. Write a comma in a name as `\,`      |
| `--mixer`            | restore       | Put volume, pan, mute and sends back too, for the whole song  |
| `--clear-new-tracks` | restore       | Also empty the section on tracks added since the save         |
| `--set-renamed`      | restore       | Restore although the Set's name changed, as after Save As     |

## Workflow

1. **Save before you rework a section**, and tell the user where it went.
2. Make the changes.
3. If the user wants the old version, run `diff` and tell them what would
   change. Its `same` only covers the saved clips, so read `mixer` and
   `newTracks` too. Then `restore`.
4. Read the `restore` result. `ok: false` (exit code 1) means something is still
   different or was left behind: `stillDifferent`, `leftPastTheEnd` and
   `problems` say what. A `detail` is what Live said when it refused a change.

**Ask before using `--mixer` or `--clear-new-tracks`.** The first reaches
outside the section. The second deletes clips the user may want. Without them,
`mixerNotRestored` and `newTracksStillPlaying` say what was left, and why the
section may still sound different.

**Never add `--set-renamed` without the user confirming it's the same Set.** A
restore deletes clips, and another Set can have tracks with the same names.

`restore` saves the section as it is first. To undo a restore, restore the
folder in `undo`. After a restore with `--tracks`, that only changes the tracks
it worked on.

## What restore does

- A clip that is still there is corrected, not made again. If that can change
  its length, it is fixed past the end of the song and moved back, so it can't
  overwrite what follows it. If that fails it stays where it was.
- A clip that is gone is made again. `recreated` lists these. So is one that
  can't be corrected, and the old one is deleted only once the new one matches
  the saved clip. If it never does, the old one stays and is reported.
- A clip that wasn't there is deleted, once every saved clip on its track is
  back. Until then it stays, since it may be a saved clip that was moved. One
  that crosses the edge of the section is split there, and the part outside
  stays.
- **A muted clip is never deleted or overwritten**, because nothing can mute a
  new one. One that wasn't there, or was moved, stays and is reported, so `ok`
  is false. A clip whose place it takes isn't put back. The user can move or
  delete it in Live and restore again.
- A saved clip that crosses the edge is put back whole, so that one can reach
  outside the section.

Tracks are matched by name and type, so a snapshot still works after the Set is
reopened, but not on a track that was renamed. Tracks that share a name are
matched in order.

`restore` refuses before changing anything if a track is missing or frozen, a
sample can't be found, or the open Set has another name than the saved one. An
unnamed Set is refused too. The name is all Producer Pal says about which Set is
open, so two Sets with one name look alike.

An interrupt stops it after the clips in progress; run the same command again to
finish.

## What it can't bring back

Tell the user about any that matter to them. Saving a copy of the Set in Live
keeps all of it.

- **Devices**: added, removed or adjusted effects and instruments. Only clips
  and the mixer are saved.
- **Automation**, in the arrangement or in a clip.
- **Some mixer controls.** `mixerSkipped` lists them, and `ok` can still be
  true:
  - a volume, pan or send that automation was driving at the save or is driving
    now, since it would override the value. Overridden automation isn't driving
    its control;
  - every volume, pan and send of a track that was playing from Session, then or
    now, since its automation can't be seen;
  - split stereo pan;
  - a send whose return track can't be matched.
- **Automated mute.** Producer Pal doesn't say whether mute is automated, so
  `--mixer` writes it anyway, which overrides that automation.
- **On a recreated clip**: fades, warp markers set by hand, per-note expression
  (MPE) and muted notes. Check a recreated vocal or loop by ear. A clip that was
  moved inside the section is usually recreated too, not moved back.
- **A fade lost when a clip was shortened.** In Live 12.4.6 with Producer Pal
  2.6.1, three shortened clips were restored. Their fades, a moved warp marker,
  and per-note pressure and slide came through the restore unchanged, but one
  warped clip had already lost its fade-out when it was shortened, and that
  didn't come back. Per-note pitch bend wasn't tested.
- **An end marker set past the end of an unlooped clip.** If a restore has to
  reset the clip, the marker comes back where the clip ends.
- **Muted clips that were deleted or moved.** Nothing can mute a clip again, so
  a new one would play. They are not made again, and are reported. The clips
  that weren't there then stay on that track, since one may be the muted clip,
  unmuted and moved. If the user doesn't want them, they can delete them in Live
  and restore again.
- **Having no name.** Producer Pal can't clear a clip's name. A clip saved
  without one keeps any name it was given since, and a recreated audio clip is
  named after its file. `stillDifferent` lists both, so `ok` is false.
- **Take lanes and Session clips.** Only the main arrangement lane is saved.

Don't use it in a Set whose time signature changes partway: Producer Pal can't
see the change, so bar numbers after it are wrong.

## Gotchas

- **Don't edit the section during a restore**, by hand or from another agent.
- **"Left past the end of the song"** in an error means the restore couldn't put
  one of the user's clips back. The message says where it is. Tell the user
  before running anything again.
- **`tempo` in the result** means the song's tempo changed since the save.
  Unwarped audio clips then cover a different number of bars and may stay
  different.
- **`leftPastTheEnd`** lists clips a failed step left past the end of the song.
  Tell the user, and ask before deleting one: it is usually a spare copy, but it
  can be the original.
- **`PPAL-SNAPSHOT-TEMP` is a reserved clip name.** A clip being rebuilt has it,
  past the end of the song. A restore deletes any it finds on the tracks it
  works on, clearing leftovers from a run that was killed. A clip saved without
  a name never gets it, so after a killed run, look there for one.

## Prerequisites

- Ableton Live with the **Producer Pal** device loaded. REST API on port 3350
  (`PPAL_PORT` to override).
- Node.js 18+, no npm packages.
