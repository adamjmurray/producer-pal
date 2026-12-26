# Hearing the Arrangement

`ppal-listen` plays the Arrangement aloud and returns processed stereo WAVs.
Send `x-producer-pal-listen: true` on each MCP request, including discovery and
connect. Disabling the tool or using small-model mode keeps it off.
[Source files](sample-audio.md) have their own opt-in.

## One pass

```json
{ "path": "t1,t2,rt0,mt", "start": "5|1", "length": "2bar" }
```

- `listen` is the default action. Name up to three tracks or returns plus Main
  by comma-separated `id` or `path`. Results follow the request, ids first. One
  `tap` applies to the tracks and returns. Choose `post-fx` (default), `pre-fx`
  (needs audio input) or `post-mixer`. Main always uses `main`, at the device,
  before downstream effects and the Main fader.
- `start` uses bar|beat. `length` takes positive bars or quarter notes
  (`1.5bar`, `3beat`). `preroll` defaults to `1bar` and takes whole bars, beats
  or seconds. It plays but is cut away. `tail` adds seconds to the returned
  audio and defaults to `0s`. The device allows up to 128 bars and 90 seconds
  including preroll and tail. The request deadline can be shorter.
- A pass requires one enabled [PPal Capture](../../../live-api/capture.md)
  directly on Main, audio running, transport stopped, both recording switches
  off and no Session override. Reject a busy device, another session's routes,
  duplicates, a missing or ambiguous source or tap, an invalid range or too
  little time. The sources share one clock and one pass. A failed input,
  interrupted playback, rate change or broken clock fails the whole take.
- The result gives `sessionId`, `passes` and `simultaneous`. One take has its
  fields at the top level. Several have one entry each in `captures`. Each
  identifies the source, tap, `captureId`, range, native `frames`, `sampleRate`
  and applied `offsetFrames`. A shared cut doesn't prove alignment with the
  grid. `timingVerified` stays false.

## Repeat and compare

Keep the returned `sessionId` private. Send it alone to play the last selection
again after an edit. Each pass gets new capture IDs. A changed Set, device or
track identity invalidates a repeat. To take a new selection, name its source
and range. Supply any [measured delay](../../../live-api/capture.md#timing)
again on each call.

```json
{
  "action": "compare",
  "sessionId": "…",
  "a": { "captureId": "…" },
  "b": { "path": "t2", "tap": "post-fx" }
}
```

Each side takes one saved `captureId` or one live `path` or `id`. A saved side
already has a tap. Two saved sides need no playback. Each live side needs its
own pass and defaults to the saved side's range when present. For simultaneous
timing use a single `listen` with several targets. Compare returns `a` then `b`
at original levels and lists `mismatches` in the range, Set, tempo, tap, sample
rate, frame count or correction.

## Sessions and delivery

- `status` checks the device and transport without playback. It includes
  `sessionId`, capture count and any current selection.
- `end-session` releases the routes and selection, retaining saved takes.
  `restore: true` requests release after a fresh pass. Otherwise routes expire
  after five idle minutes.
- `list` returns saved takes. `retrieve` takes a `captureId` and optional
  zero-based `start` and `length` in seconds, e.g. `0.5s` and `1s`. The entire
  excerpt must fit. `pin` protects a take from eviction (`pin: false` removes
  protection). `delete` removes it even if pinned. All require the owning
  `sessionId`. Unknown or expired IDs fail.
- The default `quality` is `standard` (24 kHz PCM16). `high` gives 48 kHz PCM16.
  A clipped preview carries `previewWarning`. Use `original` for the native
  float32 WAV. `output: "metadata"` skips attachments.
- Audio blocks follow the text in result order. If the WAVs exceed 10,000,000
  bytes together before base64 or attachment takes four seconds, only metadata
  returns with a reason. Retrieve shorter excerpts by ID.
