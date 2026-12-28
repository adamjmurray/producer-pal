# Encrypted AIFF in Sample Audio

**Status: proposal. None of this is built.** For how `sample-audio` works now,
see the
[sample audio spec](../specs/tool-behavior/clips-playback-and-sends/sample-audio.md).

## Goal

`sample-audio` attaches a clip's file even when it is Ableton's own AIFF (AIFF-C
of type `able`). Today those are skipped with
`not attached: Ableton's compressed AIFF, which models can't read`.

## What the probe proved

On Live 12.4.17, macOS. `scripts/probes/live-drop-probe.ts` repeats most of it;
its header says how to run it.

- `set <path>` into `live.drop` decrypts an `able` file and outputs a temp name.
  Only Max objects can open that name; it is not a file on disk.
- `buffer~` loads the temp name. `samptype int24` then `writewave <path>` writes
  a true 24-bit WAV that Node can read.
- It works with the device off screen, Live hidden, and `live.drop` off the
  device face.
- A 101 MB file takes about 0.6 s end to end. A 10 MB file (our limit) is well
  under 0.2 s.
- The temp name dies the moment `live.drop` is given another path. So files go
  one at a time: load into `buffer~` before the next `set`.
- An `able` file is about the size of the plain audio in it, and its `COMM`
  chunk (channels, frames, bit depth, rate) is readable.

## Proposed design

Live decrypts, Max writes a temp WAV, Node attaches it and deletes it. The
existing two-step flow stays; each step gains one job.

### 1. Node check (`sampleAudio.check`)

For an `able` file that fits the limit, the check no longer answers with a
problem. It answers with a decode plan:

- `tempFile`: a path Node picks in its own temp folder, unique per file.
- `sampleType`: `int16`, `int24` or `int32`, from the file's `COMM` bit depth
  (rounded up to the next of those).

The file counts toward the 10 MB limit at the size its WAV will be: frames ×
channels × bytes per sample, from `COMM`. That is about the source size, but
more when the sample type is rounded up.

An `able` file whose header there was no time to read gets no plan. Today its
entry says `attached` and a late warning then says otherwise. With no plan it
should say `not attached: the request ran out of time` up front.

### 2. V8 decodes (`attachClipAudio`)

For each file with a plan, in entry order, and only while the deadline allows:

1. `set <path>` to `live.drop`. The patch feeds its outlet into
   `prepend replace` → `buffer~ ---ppal-sample`.
2. Confirm the buffer loaded (frame count above zero).
3. Send `samptype <sampleType>` and `writewave <tempFile>` to the `buffer~`.
4. Clear `live.drop` and shrink the buffer, so nothing is held after the call.

V8 then lists `tempFile` in `audioFiles` in place of the source path, marked as
temporary. It lists every planned temp file on the response, written or not, so
Node knows what to delete: the check and the response share no request id, so
Node can't match them up by itself.

### 3. Node attaches (`attachSampleAudio`)

Node reads the temp WAV like any other file and sends it as `audio/wav`. It
deletes every temp file the response lists, whether or not it was sent. A call
that errors or times out in V8 returns no list, so Node also deletes temp files
older than the longest a call can run, and empties the folder at startup.

### The device patch

`Producer_Pal.amxd` gains three hidden objects with scripting names:
`live.drop`, `prepend replace`, `buffer~ ---ppal-sample`. V8 reaches them with
`patcher.getnamed()`. This is a hand edit in Max. The `---` keeps the buffer
private to each device instance.

## What the tool says

| Case                   | `sampleAudio`                                                 |
| ---------------------- | ------------------------------------------------------------- |
| Decoded and sent       | `attached` (no mention of the change, as with AIFF → WAV)     |
| Live didn't decode it  | `not attached: Live couldn't decode Ableton's encrypted AIFF` |
| No time left to decode | `not attached: the request ran out of time`                   |
| Too big                | the existing limit messages                                   |

The late Node warning for an `able` file stays, for a file that changed after
the check or has no AIFF extension. Its wording changes from "compressed" to
"encrypted", since that is what the format is.

This changes how the tool answers, so the sample audio spec changes with it.

## Other formats the same route covers

Probed on the same setup, with files made by `afconvert` from one 16-bit WAV.
FLAC, raw AAC and compressed AIFF-C are the formats sent today with a caution.

| File                          | `buffer~` reads it          | Written back as WAV          |
| ----------------------------- | --------------------------- | ---------------------------- |
| FLAC                          | yes, straight from its path | byte-identical to the source |
| M4A (AAC)                     | yes                         | yes (lossy, as expected)     |
| AIFF-C `ima4`, `ulaw`, `alaw` | no                          | no                           |
| Raw AAC (`.aac`)              | no                          | no                           |

- **FLAC can use steps 2 and 3 as they are, minus `live.drop`**:
  `replace <path>` on the `buffer~`, then `samptype` and `writewave`. So the V8
  write step and Node's temp file handling can serve both formats.
- **`live.drop` only helps with `able` files.** Given any other file by `set`,
  it hands back the original path and decodes nothing.
- **Compressed AIFF-C and raw AAC get nothing from this route.**

Not tested: whether Live can load compressed AIFF-C or raw AAC as a clip at all
(if not, they need no support), FLAC at 24-bit, and Windows.

## Rejected

- **Decoding the format ourselves.** No public spec; it is encryption, so
  breaking it is not something to ship.
- **Passing samples from V8 to Node over Max messages** (`Buffer.peek()`).
  Avoids the temp file, but 10 MB of floats through the message channel is slow
  and needs our own WAV writer in a second place.
- **Rendering in Live** (export, resample). Slow, and it changes the Set.

## To probe before building

None of these are tested. Each could change the design.

1. **Is the chain synchronous?** The design assumes `set`, the `buffer~` load
   and `writewave` all finish inside one V8 call. If the load is deferred, V8
   needs a callback and a suspension point (with warning capture handled).
2. **Does `live.drop` touch the Set?** It is a Live parameter object. `set` may
   add an undo step, mark the Set changed, or save the sample path in the Set.
   If so, it needs parameter storage turned off, or another approach.
3. **Windows.** Path forms for `set` and `writewave` are untested there.
4. **Oldest supported Live.** Only 12.4.17 was tried.
5. **Other bit depths.** Only 16- and 24-bit `able` files have turned up.
   Whether float ones exist is unknown.
6. **Mono and multichannel files.** Only stereo was tried.

## Risks

Moderate, which is why it was left out of 2.7.0.

- **Every user gets the patch change**, even with sample audio off: three new
  objects in `Producer_Pal.amxd` and a new V8-to-patcher path. With the setting
  off nothing sends them a message.
- **Proven on one setup only**: macOS, Live 12.4.17. Windows and the oldest
  supported Live are untested.
- **It may touch the Set** (probe 2 above). An undo step or a "changed" flag
  from a read tool would be a defect.
- **It runs on Max's main thread.** At the 10 MB limit that is under 0.2 s, but
  a slow or online-only disk could stall Live for longer.
- **A decrypted copy is on disk for a moment.** A call that fails after the
  write leaves it until the next sweep; a crash leaves it until the next start.
- **A bug's reach is small**: sample audio is off by default, and a failed
  decode falls back to `not attached`.

## Open decisions

1. **Licensing.** This sends decrypted factory content to the model provider,
   and writes it to a temp file for a moment. Whether Ableton's terms allow that
   is unanswered.
2. **Setting.** The proposal keeps it under the existing `sampleAudioEnabled`,
   with no new switch, and says in the user docs that it covers factory samples.
3. **ADR-0022.** Its exception says the file is passed through "as stored". That
   line needs rewording: Live decodes, we still don't.

## Work list

- Patch edit by hand in Max, then V8 decode step, check route plan, Node temp
  file cleanup.
- Unit tests on both sides; one e2e that makes a clip from a Core Library `able`
  sample at run time (no change to the test Set).
- Docs: the sample-audio spec, `dev/architecture/runtime-boundary.md`, ADR-0022,
  and `docs/features/tools.md`.
