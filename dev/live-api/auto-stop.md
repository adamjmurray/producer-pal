# Stopping the transport at a song position

How `ppal-playback` `play-arrangement` stops at `endTime`, and why it is a
polling watch. Code: `src/tools/session/helpers/playback/auto-stop.ts`. What the
tool answers: `dev/specs/tool-behavior/clips-playback-and-sends/`.

## What Live does (probed on Live 12.4.17)

- Live has no scheduled or quantized transport stop that we know of, so the stop
  can't be handed to Live the way a synced launch is.
- `start_playing` and `stop_playing` log no undo step.
- For up to about 75 ms after `start_playing`, `is_playing` and
  `current_song_time` still answer the state from before it: "not playing" from
  a stopped transport, and the old playhead from a playing one.
- `current_song_time` moves in steps of about 60 ms.
- Stopping a transport that is already stopped sends the start position to the
  top.

## What follows

- A watch polls the playhead every 20 ms and calls `stop_playing` once it passes
  the end. It lands 10 to 40 ms late; a faster poll wouldn't help, since the
  playhead reading is the coarser clock.
- The watch reads nothing for its first 200 ms, or a play from a transport that
  was already playing past the end would stop at once. After that a transport
  that never reads as playing is given 1 s before the watch gives up.
- The watch outlives the request, so a section longer than one call can hold
  still stops on time. It is a detached task: it holds numbers only, builds its
  Live objects in a scope of its own on each tick, and its warnings go to the
  Max console.
- A held call and `wait-for-stop` only wait on the watch. They never stop the
  transport themselves.
- The stop reads the start position, stops, and writes it back only if it moved.
  A write there with no request running would leave an undo step nothing closes.
- V8 runs one thing at a time, so a slow request delays a tick by its own length
  (140 ms seen beside ordinary reads).

## Not done

- **Stopping when the arrangement loop wraps.** The playhead has already wrapped
  when a poll sees it, so the loop's first few ms would play twice. A caller
  plays a section with the loop off instead, and the tool refuses an `endTime`
  the loop would wrap before.
