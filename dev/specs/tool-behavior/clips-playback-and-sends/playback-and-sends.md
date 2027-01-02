# Playback and sends

Part of [Clips, Playback and Sends](README.md).

## Playback and the arrangement timeline

Live updates `is_playing` and `current_song_time` asynchronously, so a read in
the same request as a transport call answers the state from before it. **Don't
add a `sleep()` to `ppal-playback` to fix that**: it costs every call the delay,
and the playhead is moving anyway once playback runs.

- **`ppal-playback` does not report the playhead.** Nothing does; if it is ever
  wanted, it belongs in a pure read like `ppal-read-live-set`, where no
  transport call makes the value stale. On an action that starts the transport
  `playing` is predicted rather than read, since Live answers late.
- **`startTime` is the arrangement start marker**, read back off the Live Set.
  It reads back synchronously and exactly, and answers the question a caller
  has: `start_playing` always jumps to it. It is reported on `play-arrangement`,
  which it governs, and when the call set it to something other than the
  bar|beat written (a `loc:` name, or a position Live moved). Writing it while
  playing doesn't move the playhead.
- **`play-arrangement` plays from the start position wherever it is**, like
  Live's Play button, and reports where that was. It never resets it.
- **`stop` keeps the start position** and takes a `startTime` of its own to park
  where the next play begins. Live moves the position by itself (stopping an
  already-stopped transport sends both the playhead and the start position to
  the top), so `stop` reads the position, stops, and writes it back. A caller
  who stops and plays again resumes from the same place; playing from the top is
  `startTime: "1|1"`, said out loud.
- **The loop is `loop`, `loopStart` and `loopEnd`**, the names the schema
  publishes. It is reported only where the caller didn't say it: a
  `play-arrangement` that sets no loop reports the whole loop (bounds only when
  it is on); a call that sets the loop reports only the bounds the caller didn't
  name (the end that slid, or both after a bare `loop: true` on
  `play-arrangement`). A call that only moved the start position says nothing
  about the loop. Echoing back what the call set was dropped: `live_set loop`
  doesn't read back inside the request that wrote it, so the echo was one call
  behind.
- **Naming either end turns the loop on**, since bounds with the loop off do
  nothing audible. An explicit `loop: false` wins, to set bounds for later. One
  end alone slides the whole loop and keeps its length, like dragging the brace
  in Live; both ends set the span outright.
- **A loop that can't be had is refused whole**, leaving the on/off state alone.
  Writing the start and then refusing the length would leave a loop nobody asked
  for.

## Stop at `endTime`

`play-arrangement` with `endTime` plays one section and stops the transport
there, so a caller can play bars for an analyzer without the user. How:
`dev/live-api/auto-stop.md`.

- **The stop is armed, and lands whether or not a call is waiting for it.** A
  watch that outlives the request stops the transport up to about 40 ms before
  `endTime`, so nothing that starts there is heard. While recording into the
  Arrangement it stops just after instead, so a take is never cut short. A play
  under about 0.2 s can run past its end.
- **The call holds for the stop**, up to the request deadline less 5 s and never
  more than 30 s, then answers `autoStop`: `"stopped at 9|1"`, or
  `"playing, about 12s left; wait-for-stop holds until it stops"`. The time left
  is beats left at the current tempo, so a tempo change makes it wrong.
- **A call that stopped the transport waits for the PPal Analyzers to save their
  last bar**, so a read sent after it, or along with it, finds this play. It
  takes a moment (a buffer of audio, plus any latency ahead of the analyzer),
  and nothing in a Set with no analyzer. After about a second it answers anyway,
  with `analyzers` saying the last bar can read as an earlier play. `stop` waits
  the same way. The wait ends at once when Live plays again.
- **`wait-for-stop` holds the same way on a stop already armed** and gives the
  same answer. With none armed it answers at once: `"no stop armed"`, with
  `playing` read off the transport. Once a stop has ended it repeats how, until
  another playback action runs.
- **`playing` is read, not predicted, on these calls**, `stop` included, once
  any wait is over: when the user has pressed play again it is `true`, even
  beside `"stopped at 9|1"`. Live can still answer "playing" just after a stop,
  so for 200 ms that counts only once it has read as stopped.
- **A transport stopped before the end** (by the user, or anything else) ends
  the watch: `"stopped early at 5|3"`, to the beat.
- **A playhead moved back cancels the stop and leaves the transport playing**:
  `"cancelled: the playhead was moved back to 2|1"`. Waiting on would stop the
  transport at some later pass nobody asked for.
- **`play-arrangement` and `stop` drop an armed stop**; a `play-arrangement`
  with `endTime` arms a new one. Every other action leaves it armed, since it
  leaves the arrangement playing. A call still holding when that happens,
  `wait-for-stop` included, answers `"cancelled by another playback call"`.
- **A watch that fails** (Live throws when it is read or stopped) answers
  `"cancelled by an error in Producer Pal"`, and the error goes to the Max
  console. `playing` says how the transport was left.
- **Refused up front**: an `endTime` not after the start position, and one at or
  past the end of a loop that is on (or that the call turns on) with playback
  starting inside it, since the playhead would wrap first. The refusal says to
  send `loop:false`.
- **The stop keeps the start position**, like `stop`. It writes it back only
  when Live moved it, which takes a stop racing the user's own.
- **No undo step.** Playing and stopping log none, and the watch writes nothing
  else unless it has to put the start position back.
- **The hold goes through the write queue**, like a synced launch's wait: reads
  and writes that arrive meanwhile wait behind it. Between calls the watch runs
  beside other requests; a slow one can delay the stop by its own length.
- **`stop` doesn't wait for a hold**, from any client: it stops the transport at
  once, and the held call answers `"cancelled by another playback call"` with
  the start position and loop it played with, not any the `stop` wrote. So a
  `stop` sent along with a timed play cuts that play right after it starts. A
  `stop` still waits for writes and plays sent before it that haven't started,
  and for a `play-session-clips-synced` with `endAfter`, whose clips may not
  have fired yet. `stop-all-session-clips` waits for the hold. Why:
  [write-queue.md](../../../architecture/write-queue.md).
- **Reloading the device drops an armed stop** without a word, and playback runs
  on.

## Stop after `endAfter`

`endAfter` (a duration, like clip `length`, read in the song meter at the call)
stops the transport once that much has played: on `play-arrangement`,
`play-scene`, `play-session-clips` and `play-session-clips-synced`. It plays a
loop a set number of times, and gives Session playback a stop of its own. It is
the `endTime` stop in every way not listed here.

- **It counts time played, not the playhead's position.** A wrap of the
  arrangement loop counts the time on both sides of it; any other jump of the
  playhead counts nothing and doesn't cancel the stop. A loop that is on is
  fine. A later call's restart (a multi-slot `play-session-clips` without
  `endAfter`, and no arrangement take running) doesn't cancel it either, and its
  jump back counts nothing.
- **The length stays in beats as read**: a scene that changes the time signature
  changes what a bar is after the fire, not the length.
- **The count starts when playback does.** From a call that starts the transport
  (any `play-arrangement`, or a fire from a stopped one), at the start position.
  From a fire over a playing transport, once Live has launched every fired slot
  (its track's `fired_slot_index` no longer names it), so launch quantization
  isn't counted; a launch with no quantization counts from just after the call.
  A synced launch counts from when its clips come in. A group track's slot isn't
  waited on, so its wait is counted.
- **It answers like `endTime`**: `"stopped after 2bar"`, the same playing line,
  and `"stopped early after 1bar+n/2"` (to the beat, in the meter the length was
  read in) when the transport stopped first.
- **A call that fires nothing arms nothing**: `"no stop armed: nothing fired"`,
  even with an earlier call's stop still armed.
- **A call with `endAfter` replaces any armed stop.** A Session fire without it
  leaves one armed, as before.
- **A recording slot's entry makes no claim the stop could break.** With
  `endAfter` shorter than its `slotRecordLength`, the stop surely cuts the take:
  `recording 4bar, cut short by endAfter 2bar`. Otherwise it says just
  `recording 4bar`: Live rounds the record length up to the global launch
  quantization, which the call doesn't work out, so the stop may still cut it,
  and an equal one stops just after recording ends.
- **Refused up front**: `endTime` with `endAfter`, `endAfter` on any other
  action, and one that can't be read or spans nothing.

## Recording into the arrangement

`play-arrangement` with `record: true` records the armed tracks from the start
position, so `startTime` and `endTime` record an exact range.

- **Check the switch independently of playback.** `ppal-read-live-set` with
  `include: ["recording"]` reports `recordMode` even during Count-In. Only
  `false` confirms Arrangement Record is off.
- **It turns on Live's arrangement record (`record_mode`)**, which Live turns
  off when the transport stops, by a `stop`, the `endTime` stop or the user. The
  only thing here that turns it off is a `play-arrangement` without `record`.
  `ppal-update-live-set` cannot change it.
- **It turns recording on and calls `start_playing` in the same request**,
  stopped or playing, so the take starts at the start position. Recording on
  alone starts nothing when Live's "Start Transport with Record" is off, and
  punches in at the playhead when playing. A start in a later request leaves a
  stray take where the first began. Stopping first is wrong: it leaves the
  transport stopped with recording stuck on.
- **Refused up front with Live's Count-In on**: the transport counts in with
  `is_playing` 0 and the playhead still, so the `endTime` stop would give up and
  the recording run on. The API can't turn Count-In off, so the refusal asks the
  user to. `ppal-read-live-set` with `include: ["recording"]` reports the
  setting as `countIn`: `"none"`, `"1bar"`, `"2bar"` or `"4bar"`, left out when
  it can't be read.
- **It starts at the `startTime` asked for or refuses.** Live ignores a start
  position past the end of the song, and the take would go over what is at the
  old one. So past the end, a temp clip on the first armed track gets Live there
  and is removed again. If the start still doesn't land, the call says
  `nothing recorded` and why, and changes nothing: a running take and an armed
  stop carry on. With no audio or MIDI track armed there is nowhere to put the
  clip, so that is refused too. So is a start past the end while that track is
  recording MIDI: Live adds no clip to it then. A clip that can't be removed is
  a warning. A play that doesn't record isn't refused: its `startTime` says
  where it began.
- **The result says `record: true` and lists `armed`** (`{id, path}` per track):
  every regular and return track that can be armed and is, read before anything
  is written. With none armed the call still runs (unless the start is refused,
  above), and `armed` is empty.
- **It stops the Session clips that are playing** (`back_to_arranger`), so their
  sound isn't in the take. On purpose: left playing, Live would write them into
  the arrangement over what the user has on their tracks. To record one's sound,
  copy it into the arrangement and record that range. A clip launched from
  another call can't join a take that has an `endTime` or `endAfter` while its
  call holds the queue: the launch waits until it answers.
- **The result names them in `stoppedSessionClips`** (`{id, path}` per clip),
  read before anything is written, and has no such field when none was playing.
  Only a clip that is playing counts: not one Live would resume while the
  transport is stopped. A queued launch is cancelled and isn't listed. A clip
  recording into its slot counts, since its take ends there. A group track's
  slot isn't listed, the clips inside are, and on Live 13 so are return tracks'
  clips. A track that can't be read doesn't fail the recording: its entry is
  `{path, detail}` with the track's path.
- **A take is a new arrangement clip.** An audio take's file is its sample
  (`sampleFile` with read-clip's `sample` include), which may be outside the
  project folder. Every take also leaves a copy on a take lane, which the API
  can't delete. With the loop on, each pass is its own take lane, all in one
  file, and the main lane shows the latest pass over the earlier ones. Session
  clips launched while recording (a take with no set end, or one whose call has
  answered) are written into the arrangement too.
- **Launching Session clips doesn't end a running take.** Several slots in one
  `play-session-clips` normally restart a playing transport so the clips start
  together, but the stop would turn recording off. So while the transport plays
  with arrangement record on, the call skips the restart, and the clips start on
  launch quantization like a single one. The result doesn't say so.
- **A take replaces what was in its range** on an armed track: an existing
  arrangement clip there is cut.
- **The `endTime` stop lands about 20 to 80 ms late**, so a take runs that much
  past the range. On purpose: a plain play stops just before its end instead.
- **After the action lands, an error names it**: `session clips stopped` when it
  stopped any, `arrangement record on`, then `recording started` once the
  transport is started.
- **Without `record: true`, `play-arrangement` plays without recording.** With
  arrangement record on, whether the transport plays or not and whoever turned
  it on, it turns it off first, in the same request, and answers
  `record: false`: a running take ends where it was and stays. With it off, the
  result has no `record`. An armed stop from the recording call is dropped or
  replaced as on any `play-arrangement`. An error after it names
  `arrangement record off`.
- **Exclusive arm.** The API can arm several tracks even with Live's exclusive
  arm on, but arming one can disarm a track the user had armed.
- **Not probed**: Live's punch-in with a start before the punch point.

## Recording into Session slots

`play-session-clips` with `record: true` records into each empty slot it names
on an armed track. Without `record`, an empty slot is `no clip to play` as
always, so nothing records by accident.

- **It fires the empty slot, which records**: `fire(<beats>)` with
  `slotRecordLength`, plain `fire` without. With a length, Live records that
  long, stops recording and plays the new clip; the transport runs on. Without
  one it records until something stops it: a transport `stop` ends the take and
  keeps the clip, and a `play-arrangement` cuts it at that call. Not
  `Song.session_record`: that records every armed track into the selected scene,
  tracks the caller didn't name included.
- **`slotRecordLength` is a duration** like clip `length` (`4bar`, `n/4`,
  `1bar+n/4`), read in the song meter: one value for every slot, or one per slot
  named (ids then paths, as entries are). It needs `record: true`.
- **Live rounds a record length up to the Set's global launch quantization**: at
  the default 1 Bar, `n/4` records a whole bar; with None it is exact. The call
  doesn't work this out, so the entry echoes the length as sent.
- **A recording slot's entry is `{path, detail}`**:
  `recording 1bar, then plays it`, or `recording until stopped`. No `id`: the
  new clip can't be read in the request that started it. Read it later with
  read-clip (an audio take's file is its `sampleFile`).
- **A slot that has a clip plays as without `record`.** Its own entry in a
  per-slot `slotRecordLength` list says
  `slotRecordLength ignored: the slot has a clip, which plays`; a lone value,
  meant for the empty slots, says nothing. A slot named by clip `id` always has
  one.
- **An empty slot on a track that isn't armed is skipped, not fired**:
  `{path, ok: false, detail: "empty slot not recorded: its track isn't armed"}`.
  Firing it would record nothing and stop the clip the track plays. `arm` is
  read only on a track that can be armed; an empty slot on one that can't be (a
  group track with nothing inside to launch there) is `no clip to play`, as
  without `record`. Producer Pal never arms a track.
- **Several slots start together.** From a stopped transport, the usual restart
  after more than one fire (stop, then `start_playing`) runs and doesn't cut the
  takes. Over a playing transport it is skipped: its stop would end takes an
  earlier call started, and launch quantization already lines the new fires up.
- **No `record` or `armed` in the result**: the entries say what records.
- **Refused up front**: `record` on any action but `play-arrangement` and
  `play-session-clips` (so `play-scene` can't record: Live's scene launch skips
  empty armed slots with "Start Recording on Scene Launch" off, the default; not
  probed with it on), a `slotRecordLength` without `record: true` or on another
  action, a list of lengths whose count isn't the number of slots named, a
  length that can't be read or spans nothing, and `record` with Live's Count-In
  on, which Session recording counts in too.
- **A recording call counts as changing the Set**, so an undo step closes after
  it. Probed: after a take, a stop and a track rename, one undo reverts only the
  rename; the take stays.
- **Not covered**: a group track's slot that launches tracks inside it fires as
  without `record` (its entry in a per-slot list says
  `slotRecordLength ignored: a group track's slot doesn't record`), and a return
  track's empty slot is `no clip to play`.

## Synced launch

`play-session-clips-synced` and `ppal-create-clip` `auto: "play-clip-synced"`
start session clips at the next loop start of the clips already playing,
restarting nothing. How: `dev/live-api/launch-quantization.md`.

- **The reference is the playing, looping session clips on regular tracks other
  than the ones being fired**; with none, the fired tracks' own playing loops. A
  clip whose playhead is past its loop end isn't looping. The sync point is the
  next loop start of the longest.
- **Nothing to sync to fires plainly.** A stopped transport or no playing loop
  fires like `play-session-clips` (a stopped transport is restarted for two or
  more clips; see below), and playback says
  `sync: "no loop playing to sync to"`.
- **Loops that don't all restart together at the longest loop's start are
  refused up front**
  (`... loop out of step ...; use play-session-clips to fire without sync`),
  before anything fires. That includes a loop whose length doesn't divide the
  longest's (3 beats against 8). create-clip still makes its clips and warns
  `auto ignored: …`, with the same text.
- **A loop start further off than the call can wait for is refused the same
  way**, but only when a wait is needed: the limit is the request deadline less
  5 s, or 30 s with no deadline. A fire that lands now goes ahead even with a
  deadline inside that margin. The wait checked is the time until a grid fits;
  with the arrangement loop on and song time due to wrap before the loop start
  (a wrap changes which grids fit), it is the whole time to the loop start, so
  some calls that would have synced sooner are refused.
- **A loop start on no usable launch grid fires plainly and says so**: `sync:`
  text in playback, a warning in create-clip. Grids no longer than the 0.15 s
  guard are not usable. A grid fits when song time plus the beats to the loop
  start is on it, as of the fire. With the arrangement loop on a wrap changes
  that sum, so the wait re-checks at every poll; no grid fitting on two polls in
  a row (one can be a skewed read) ends the wait and fires plainly.
- **A call that has to wait answers late, once the clips are fired.** The wait
  ends as soon as a grid fits, when the transport stops, when the reference clip
  stops, or at the limit above. Time to the loop start is the reference clip's
  own, so an arrangement loop wrapping song time doesn't change it.
- **A call with no clip on a regular track to sync plans nothing.** All targets
  skipped: no `sync`, no wait, no refusal. Only group or return slots: they fire
  plainly with no wait, no per-slot `detail`, and
  `sync: "a group or return slot has no clip to sync"`. Beside a clip, such a
  slot's entry gets `detail: "fired without sync"`. A return slot always fires
  plainly.
- **One loop start per call.** The first clip fired, after any wait, fixes the
  loop start and its grid; every later clip aims at that same start, never at a
  later one. A first clip with no grid makes the whole call plain.
- **A slot that can't reach it fires plainly**: `detail: "fired without sync"`
  on its entry, and, when none synced, `sync: "nothing fired in sync"`.
  create-clip warns `auto: the loop start was missed; fired without sync`. That
  is a stopped transport, a reference that stopped playing or looping, a wait
  that ran out, or, for a later clip, a start less than 30 ms ahead, already
  passed (the reference loop restarted) or off its grid as of that clip's own
  fire (a wrap or a locate since the first). The 0.15 s guard applies to the
  first clip only.
- **Success says when**: `sync: "starts in 2.2s, when t7/s1 loops"`, the time to
  the one loop start as of the first fire.
- **`play-session-clips-synced` restarts the transport for two or more clips
  only when it was stopped before the call**, as `play-session-clips` always
  does. It never restarts a transport that was playing. `ppal-create-clip` never
  restarts it: its new clips start together from a stopped transport as they are
  (probed on Live 12.4.17).
- **The clip's `launch_quantization` is back as it was** when the call ends,
  even when the fire threw.
- **A synced launch that fired a clip in sync is a write call that changed the
  Set: one undo step for the call, however many clips.** Live logs the
  `launch_quantization` writes even though they are put back, and an undo right
  after the call would otherwise seem to do nothing. It goes through the write
  queue, so the wait for the loop start holds the queue: reads and writes that
  arrive meanwhile wait behind it, and answer "Not run" if their own budget ends
  first. A call that fired every clip plainly (nothing to sync to, a stopped
  transport, a missed start, only group or return slots) wrote nothing: it makes
  no step. So does a refused call. A fire that threw after the write still
  counts.

## Sends

`sends[].return` (and the deprecated `sendReturn`) take a return's id, name,
path (`rt0`, return tracks only) or letter prefix. The first hit wins, in that
order, and all but ids are case-insensitive:

1. An id is exact and can't be shared. Only the ids of the returns being
   addressed count.
2. An exact name beats a path, because the name is what the user called it.
3. A path beats a prefix.
4. A prefix matches only before `-` or a space (`A` finds `A-Reverb`), and an
   exact name beats it: `Delay` finds `Delay`, not `Delay 2`.

When the value also fits another return, the winner is used and the send's own
entry says so in `detail` (`matched by id; "12" is also the name of "Delay"`),
even when the level landed. It never raises a `WARNING:`. A clash needs a return
whose name is another's id (digits) or an `rt<n>` path, which can only happen
past Z, where Live stops prefixing names with a send letter. The check guards
the order; a clash is not refused, because the order is deterministic.

Return tracks and rack return chains share one resolver. Chains have no path
form.

A rack return chain can have no name. A read calls it `Return <n>`, so a write
takes that label too, matched whole and only when nothing above matched: a chain
really named `Return 1` wins.

`sends` is the one published way to set a send, on a track (update-track) and on
a chain or pad (update-device). `sendGainDb` + `sendReturn` is deprecated: still
honored, not published, and a call using it carries the deprecation warning,
which gives the `sends` call it means (built from the call's own values). A
comma list in `sendReturn` pairs one return per target, which `sends` can't do,
so that warning says to make one call per return. A call sending `sends` with
either of the pair is refused up front, whatever the values, before anything is
written. Half the pair is refused too.
