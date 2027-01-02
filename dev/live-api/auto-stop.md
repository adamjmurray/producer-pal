# Stopping the transport by itself

How `ppal-playback` stops at `endTime`, or once `endAfter` has played, and why
it is a polling watch. Code:
`src/tools/session/helpers/playback/auto-stop/auto-stop.ts`. What the tool
answers: `dev/specs/tool-behavior/clips-playback-and-sends/`.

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

- A watch polls the playhead every 20 ms. A stop sent once the playhead reads
  past the end lands 20 to 43 ms late, enough for a PPal Analyzer to measure the
  attack of the next hit and name the wrong beat.
- So an `endTime` stop is sent 55 ms early, with the playhead between two steps
  worked out from the tempo. Measured with a sample whose level changes at the
  end, it lands from right on the end to about 40 ms before it.
- A recording's stop and an `endAfter` stop still wait for the end to pass: a
  take that runs over is better than one cut short.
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

## Counting time played (`endAfter`)

- With the transport playing, a fired slot's track keeps `fired_slot_index` at
  that slot until launch quantization launches it, then reads -1. From a stopped
  transport, the fire starts the transport and the clip at once, and the song
  time starts at `start_time`.
- `fired_slot_index` read in the request that fired still reads -1, so a launch
  is never judged there. The watch takes a slot as launched once it has been
  seen fired and reads -1 again, or once 200 ms pass without it ever showing
  fired: a launch with no quantization lands at once and may never show. That
  one counts from the watch's first reading.
- The watch adds up how far the playhead moves between readings. With the loop
  on and the playhead inside it, each wrap moves the playhead back one loop
  length, so the count adds back as many loop lengths as the wall-clock time
  between the readings played. That also counts the whole passes a reading
  delayed by a busy V8 missed. The loop is read only for a step back or a late
  reading, since it can change while playing.
- Any other step back, or one forward further than the time since the last
  reading allows (1.25 times it plus 250 ms, at the current tempo), is a jump
  and counts nothing.
- A call that starts the transport counts from the start position, so the first
  200 ms the watch doesn't read still count. A fire over a playing transport
  skips that wait before reading: nothing called `start_playing`.

## Not done

- **Plays under about 0.2 s.** The watch reads nothing for its first 200 ms, so
  such a play runs up to about 75 ms past its end. One beat is longer than that
  except for eighth notes above about 140 BPM.
- **Knowing that a Session slot is recording.** Only Arrangement record is
  checked, so a take running in a slot during an `endTime` play can lose its
  last 20 to 40 ms. Reasoned from the code, not seen in Live.

- **Stopping when the arrangement loop wraps.** The playhead has already wrapped
  when a poll sees it, so the loop's first few ms would play twice. A caller
  plays a section with the loop off instead, and the tool refuses an `endTime`
  the loop would wrap before.
