# Encrypted AIFF in Sample Audio

Most factory-pack samples are Ableton's own AIFF: AIFF-C with compression type
`able`. It is encrypted, and only Live can open it. When `ppal-read-clip`'s
`sample-audio` meets one, Live decrypts it, Max writes a temp WAV, and Node
attaches that WAV and deletes it.

A FLAC takes the same path without Live: see [FLAC](#flac).

What the tool answers is in the
[sample audio spec](../specs/tool-behavior/clips-playback-and-sends/sample-audio.md).

## The flow

1. **Node plans** (`src/mcp-server/rpc/audio-files/sample-audio-route.ts`). The
   `sampleAudio.check` route reads the file's `COMM` chunk. For an `able` file
   it answers with a decode plan: a temp WAV path and a sample type. The file
   counts toward the 10 MB limit at its WAV's size: frames × channels × bytes
   per sample, plus 104, since Max pads the WAV header with a `JUNK` chunk.
2. **V8 decodes** (`src/tools/clip/read/helpers/encrypted-aiff-decoding.ts`),
   one file at a time, while the request has time left. It lists the temp WAV in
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
answers `Live couldn't decode Ableton's encrypted AIFF`.

Sending `set <path>` to `live.drop` decrypts the file and outputs a temp name
that only Max objects can open. The patch loads it into the `buffer~`, and V8
sends the `buffer~` `samptype` and `writewave`. The whole chain finishes inside
one V8 call, in 10 to 30 ms for a small file, so nothing is awaited.

## FLAC

Max's `buffer~` reads FLAC by itself, so `live.drop` stays out of it. The plan's
`decoder` field says which one to use: `live.drop` or `buffer~`.

- **Node plans** from the `STREAMINFO` block (`flac/read-flac-format.ts`). The
  temp WAV's name starts with `flac-`, so a warning can say what it was.
- **V8 decodes** (`flac-decoding.ts`) by sending the `buffer~` a `replace` with
  the FLAC's path, then `samptype` and `writewave`. It all finishes inside one
  V8 call.
- **There is no undo step to take back.** `buffer~` isn't a Live parameter.
- **When it fails, the FLAC is sent as stored**, with a caution, since some
  models can read it.

In Live 12.4.17 on macOS, the WAVs had the same samples as a reference decode:
mono and stereo, 16 and 24 bits, at 44.1, 48 and 96 kHz. Not tested: Windows, 8
and 32 bits, and more than 2 channels, which are sent as stored.

## Undo

`live.drop` is a Live parameter, so each `set` of a file that exists adds a step
to the user's undo history, and so does each `clear`. V8 counts its steps and
calls `undo` on the Live Set that many times before it returns. The user's last
edit is then the next undo again.

- It must be the same V8 call. After an await, the top step could be someone
  else's.
- `getvalueof()` is non-empty after a `set` exactly when the `set` added a step.
  A missing file leaves it empty and adds none.
- Undoing the `set` also empties `live.drop`, so no `clear` is needed after.
- **The undo of our `set` is checked.** It empties `live.drop`, and
  `getvalueof()` shows that as soon as `undo` returns. If a file is still there,
  the undo took back someone else's step, so V8 calls `redo` once and stops.
  Nothing is known to cause that. Forced in Live, the redo put the user's edit
  back whole.
- The undo of our `clear` can't be checked the same way: when the old file has
  been deleted, it leaves `live.drop` empty.
- V8 undoes nothing while `can_undo` is 0. A redo after an undo that did nothing
  would bring back an edit the user had undone.
- **The user's redo history is replaced by our `set`** (`can_redo` is 1 after
  the call). A Redo right after a read loads the file into `live.drop` instead
  of redoing the user's own edit. That is harmless: the next decode clears a
  file it finds there.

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

- Checked on Live 12.4.17 on macOS only. Not tested: Windows, including the path
  forms `set` and `writewave` take there, and the oldest Live we support.
- Not tested: whether Live marks the Set as changed.
- A read while Live records into the arrangement was checked once on macOS: the
  take kept running, and undo afterwards took back the take, then the edit
  before it. Not tested: Session recording.
- A write call that arrives during the check can be running when the decode
  starts. Our steps are still the ones undone, but that write may end up as two
  undo steps. Not tested.

## Rejected

- **Decoding the format ourselves.** It is encryption with no public spec.
  Breaking it is not something to ship.
- **Passing samples from V8 to Node over Max messages.** It avoids the temp
  file, but 10 MB of floats is slow that way, and needs a second WAV writer.
- **Rendering or resampling in Live.** Slow, and it changes the Set.
- **Setting the new file over one already in `live.drop`, without the `clear`.**
  It is one undo step, but after that step is undone `getvalueof()` still gives
  the new file. So the undo can't be checked, and the `clear` stays.
- **Leaving the undo steps.** A read tool must not fill the user's undo history.
