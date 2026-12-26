# PPal Capture

One Max audio effect on Main lets
[ppal-listen](../specs/tool-behavior/clips-playback-and-sends/listen.md) hear a
passage through Live's devices. [PPal Listener](listener.md) measures levels and
balance separately. Capture doesn't need a Listener, change its measurement
history settings or create tracks or clips.

`npm run capture:build` builds `max-for-live-device/capture/PPal Capture.amxd`
from the adjacent scripts and `scripts/live-api/devices/capture/`. The companion
installer puts it in the User Library under
`Presets/Audio Effects/Max Audio Effect`. Put one directly on Main where you
want to hear the signal.

## One transport, one owner

1. Node generates a private temporary WAV path and serializes a take with Live
   edits. Producer Pal resolves each source and probes top-level Max audio
   effects on Main over the plug-in host bus.
2. The device resolves paths again in its own Live API context. Track IDs belong
   to the device that read them. It checks track names, selects one matching
   input and channel per sidechain, then reads the routes back. A separate owner
   token prevents another session from borrowing those routes.
3. The device seeks against Live's meter map and arms the buffer before starting
   playback. It temporarily disables looping. A user seek, recording, engine
   stop or lost clock interrupts the take. Cleanup only stops playback the
   device still owns and restores markers it can account for. Check Live if
   cleanup reports a failure.
4. On release the device restores each input that still matches its last write.
   A user change wins. The device also releases idle routes on its own timer,
   even if the client disappears.

## Timing

Main passes straight through. The recorder writes Main, three stereo sidechains
and `plugphasor~` into nine float channels together. Node checks the host PPQ
readings from `plugsync~` and follows the recorded phase to find both edges.
Every stereo pair gets the same cut. A discontinuity invalidates the take. Retry
all sources in shorter overlapping windows and report the interruption.

The clock can be right while the whole mix arrives late. The default correction
is zero. For a measured common delay, pass
`calibration: {setId, sampleRate, offsetFrames}` from the same setup. A positive
offset moves both edges later by that many frames. Corrections must fit the
recorded guard audio and stay within 200 ms. Recheck after a routing, plug-in
latency or sample rate change. No automatic latency estimate is applied.

## Storage

Node reads the recording and removes its temporary directory. It caches native
stereo WAVs in memory across MCP requests, keyed by session and capture IDs.
Unpinned takes expire after 24 hours or sooner under the 512 MiB shared limit.
The cache evicts oldest unpinned takes first, protecting the saved side of a
comparison. If a new batch won't fit it fails as a unit. Pins survive until
unpinned, deleted or the server restarts.
