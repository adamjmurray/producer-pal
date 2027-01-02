# Encrypted AIFF in Sample Audio

Most factory-pack samples are Ableton's own AIFF: AIFF-C with compression type
`able`. It is encrypted, and only Live can open it. When `ppal-read-clip`'s
`sample-audio` meets one, Live decrypts it, Max writes a temp WAV, and Node
attaches that WAV and deletes it.

A file Live has locked takes the same path: see [Locked files](#locked-files). A
FLAC takes it without Live: see [FLAC](#flac).

What the tool answers is in the
[sample audio spec](../specs/tool-behavior/clips-playback-and-sends/sample-audio.md).

## The flow

1. **Node plans** (`src/mcp-server/rpc/audio-files/sample-audio-route.ts`). The
   `sampleAudio.check` route reads the file's `COMM` chunk. For an `able` file
   it answers with a decode plan: a temp WAV path and a sample type. The file
   counts toward the 10 MB limit at its WAV's size: frames × channels × bytes
   per sample, plus 104, since Max pads the WAV header with a `JUNK` chunk.
2. **V8 decodes** (`src/tools/clip/read/helpers/live-decoding.ts`), one file at
   a time, while the request has time left. It lists the temp WAV in
   `audioFiles` in place of the source.
3. **Node attaches** (`attach-sample-audio.ts`) the WAV like any other file,
   then deletes it, sent or not.

The temp folder is `producer-pal-sample-audio` in the system temp folder
(`decoded-wavs/decoded-wav-files.ts`). When V8's answer comes after Node timed
the call out, Node deletes the WAVs it lists without attaching them. An age
sweep covers files no answer lists: the call died in V8, or its result was too
big to send and the list went with it. The sweep runs at startup and on each
check, and deletes files over 2 minutes old. It goes by age alone because every
Live on the machine shares the folder, and another may be mid-call.

The sample type is `int16` for sources up to 16 bits, and `int24` above that.
`buffer~` holds 32-bit floats, so more than 24 bits gains nothing, and `int32`
makes Max write a float WAV.

## The device patch

In the top level of `Producer_Pal.amxd`:

`live.drop` → `route none` (right outlet) → `prepend replace` → `buffer~`

| Object                       | Scripting name         |
| ---------------------------- | ---------------------- |
| `live.drop` (hidden)         | `sample-decoder`       |
| `buffer~ ppal-sample-decode` | `sample-decode-buffer` |

V8 reaches both with `patcher.getnamed()`. A device whose patch lacks them
answers as when Live gives no audio.

Sending `set <path>` to `live.drop` decrypts the file and outputs a temp name
that only Max objects can open. The patch loads it into the `buffer~`, and V8
sends the `buffer~` `samptype` and `writewave`. The whole chain finishes inside
one V8 call, in 10 to 30 ms for a small file, so nothing is awaited.

## Locked files

On Windows, Live keeps a take it recorded locked after the take ends. Every
other open fails with `EBUSY`, including Max's own: a `buffer~` `replace` loads
nothing. `live.drop` does load it.

- **Node plans** kind `in-use` when opening a file fails with `EBUSY`. `stat`
  and `access` both pass on a locked file, so the check has to open it.
- **The header can't be read**, so the plan is always `int24`, and the size is
  the one on disk.
- In Live 12.4.17, a 24-bit mono take came out with the same samples as its
  file, compared once deleting the track had unlocked it. It was still locked 30
  seconds after the take ended, and after disarming the track.
- **Another program can't lock a loaded clip's file**: Live holds it open, and
  Windows refused the lock.

Not tested: whether saving the Set unlocks it, 16 and 32-bit takes, and takes
recorded as AIFF.

## Many files in one call

Healthy files are quick. On Windows, one call read 24 encrypted AIFFs (6.7 MB)
in about half a second, sent them all, and took under 0.1 seconds for one. After
six in one call, one undo still took back the user's last edit.

The check guards against files that are slow to open, on any platform: a drive
that is asleep, unplugged or on a network.

- **All of a call's files share one second.** An encrypted AIFF whose header
  isn't read in time can't be sent. The rest of the call goes on.
- **Files are checked two at a time, AIFFs first**, so one slow file doesn't
  hold up the others. Two at once still can.
- **Don't check them all at once.** Node does its file work on 4 threads, and a
  hung file keeps its thread after the check gives up on it. Four would block
  all of the server's file work until the drive answers.

## FLAC

Max's `buffer~` reads FLAC by itself, so `live.drop` stays out of it. The plan's
`kind` field says which way to go.

- **Node plans** from the `STREAMINFO` block (`flac/read-flac-format.ts`). The
  temp WAV's name starts with `flac-`, so a warning can say what it was.
- **V8 decodes** (`flac-decoding.ts`) by sending the `buffer~` a `replace` with
  the FLAC's path, then `samptype` and `writewave`. It all finishes inside one
  V8 call.
- **There is no undo step to take back.** `buffer~` isn't a Live parameter.
- **When it fails, the FLAC is sent as stored**, with a caution, since some
  models can read it.

In Live 12.4.17 on macOS, the WAVs had the same samples as a reference decode:
mono and stereo, 16 and 24 bits, at 44.1, 48 and 96 kHz. On Windows a 16-bit
mono file was attached, from a path with spaces and non-ASCII characters too.
Not tested: 8 and 32 bits, and more than 2 channels, which are sent as stored.

## Undo

`live.drop` is a Live parameter, so each `set` of a file that exists adds a step
to the user's undo history. V8 calls `undo` on the Live Set once before it
returns. The user's last edit is then the next undo again.

- It must be the same V8 call. After an await, the top step could be someone
  else's.
- **One `set`, one undo, whatever the drop held.** A `set` over a file already
  there, the same one or another, loads the audio and adds one step.
- **A step was added when audio arrived in the `buffer~`, or the drop's value
  changed.** A missing file does neither and adds no step. When neither sign is
  there, V8 undoes nothing: a step left behind costs less than an edit of the
  user's taken back.
- **The drop's value alone can't say.** On macOS undoing the `set` empties it.
  On Windows it keeps showing the file, seconds later too, so every read after
  the first finds its own file there.
- V8 undoes nothing while `can_undo` is 0.
- **The user's redo history is replaced by our `set`** (`can_redo` is 1 after
  the call). A Redo right after a read loads the file into `live.drop` instead
  of redoing the user's own edit. That is harmless: the next decode sets over
  it.

### How it got here

The first version sent a `clear` before the `set` when the drop held a file,
counted both steps, and checked each undo: if the drop still showed the file
after the undo of our `set`, the undo was taken for someone else's step and
redone. The `clear` was there only to make that check possible.

Both were written on macOS. On Windows the drop never stops showing the file, so
the check redid every undo and each read left a step in the user's history.
Nothing was ever known to trip the check for real, so it went, and the `clear`
with it.

## Traps

- **Never send `buffer~` a `replace` with no file name.** It opens an Open
  dialog that blocks all of Max, and Producer Pal's server with it. `live.drop`
  outputs `none` when emptied, which is what `route none` is for. The FLAC
  decode sends its own `replace`, and refuses an empty path first.
- **`buffer~` keeps its old audio when a load fails.** V8 sets it to one sample
  first, and takes more than one frame after as success.
- **`live.drop` must be saved in the patch with its parameter on.** One made by
  script, or with the parameter off, outputs nothing. A unit test checks the
  committed device.
- **`getvalueof()` gives the source path.** The temp name only comes out of the
  outlet.
- **The temp name dies when `live.drop` gets another file.** So each file is
  loaded and written before the next `set`.

## Untested

- The one-`set` decode was checked on Live 12.4.17, on macOS and Windows: over
  an empty drop, the same file, another file, a file a Redo loaded, and after a
  `set` of a missing file. On Live 12.3.8 on macOS, all but the missing file
  were checked too. Some samples there come out 1 lower than on 12.4.17, in
  FLACs as well. Not tested: 12.3.0, and a `set` of a missing file on 12.3.
  `ppal-read-clip-encrypted-aiff` in the MCP e2e suite covers those cases but
  the missing file.
- On Windows: 16, 24 and 32-bit sources in mono and stereo, paths with spaces
  and non-ASCII characters, and a pack on another drive than the temp folder.
  The temp WAV was gone after every call.
- **A read marks the Set as changed**, seen on Windows: Live keeps the mark when
  the step is undone. A FLAC read doesn't.
- A read while Live records, into the arrangement or a Session slot: the take
  kept running, and undo afterwards took back the take, then the edit before it.
- A write call that arrives during the check can be running when the decode
  starts. Our step is still the one undone, but that write may end up as two
  undo steps. Not tested.

- **The locked-file check on macOS**, on Live 12.4.17: a new Session take and a
  new arrangement take opened without `EBUSY` and went as stored, byte for byte.
  A WAV, MP3, FLAC, AIFF and encrypted AIFF in one call were all sent, in order.
  24 encrypted AIFFs (6.2 MB) took about a third of a second, and one undo after
  those reads still took back the user's last edit. Not tested: files that are
  online-only or on a network drive.
- A drive that really hangs, on either platform. Only simulated.

## Rejected

- **Decoding the format ourselves.** It is encryption with no public spec.
  Breaking it is not something to ship.
- **Passing samples from V8 to Node over Max messages.** It avoids the temp
  file, but 10 MB of floats is slow that way, and needs a second WAV writer.
- **Rendering or resampling in Live.** Slow, and it changes the Set.
- **A `clear` before the `set`, and a check after each undo.** See
  [How it got here](#how-it-got-here). The check can't work on Windows, and a
  check on one platform only is two code paths for a case nobody has seen.
- **Leaving the undo steps.** A read tool must not fill the user's undo history.
