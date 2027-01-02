# PPal Analyzer

The Live API can't read audio. The PPal Analyzer is a Max for Live audio effect
that measures what passes through it, bar by bar, so a model can give mixing
advice from numbers: levels, stereo width, phase, and energy per frequency band.

It installs into the User Library with the other companion devices
(`PLUGIN_HOST_WRAPPERS`). Producer Pal never adds one on its own: each analyzer
costs CPU, so the user picks the tracks, and the analyzers come off afterwards
with `ppal-delete`. The `audio-analysis` Skill and the read's own replies teach
models that.

## Trying it

Put a `PPal Analyzer` on each track to measure (it keeps itself last: see
below), play the bars, then `ppal-read-track` with
`include: ["audio-analysis"]`.

## Names

2.7.0 called the device PPal Listener. The code says "analyzer", except the wire
protocol, which keeps the old word: `listener_read`, `listener_info`,
`listener_status`, the reply's `listener: true` and the `ppal-listener-ids`
`Global`. It can't change: a Live Set can still hold a 2.7.0 device, and a
renamed `Global` would stop an old and a new one in a chain from seeing each
other for Keep Last. The gen~ buffer names (`ppal-listener-unbound` and
`ppal-listener-<random>`) keep it too, though only the device itself uses them.

Producer Pal finds the device by class and protocol, so either one works. Only
two places match a name, and both take the old one too
(`analyzer-device-name.ts`): a browser load, which places the device before it
can answer, and the last-change time below.

An install leaves the old `PPal Listener.amxd` in the User Library, since a Set
can point at it. `OLD_DEVICE_FILES` lists it, so the Installation tab and
`npm run install:status` say what replaced it, and an uninstall removes it. It
never makes an install look unfinished.

## Who plays the bars

A reading's hints tell the caller to play the bars itself with `ppal-playback`
`play-arrangement` and `endTime`, or a Session clip or scene with `endAfter`,
which stop by themselves. They name the tool only when the caller has it: Node
sends `playbackAvailable` with each request, as it does `manageAvailable`.
Without it, the hints say to ask the user. The mixing Skill can't name the tool
(its gate is `ppal-read-track` alone), so it says "playback's `endTime`" and
leaves the spelling to the hints.

## How it measures

`PPal Analyzer.amxd` is generated from `analyzer.genexpr` and `analyzer.js`
beside it (`npm run analyzer:build`, part of `plugin-host:build`) and is not
committed.

The device face has the Producer Pal logo, the device's name, the Keep Last
toggle and a button that opens its section of the docs. The button is not a Live
parameter, so it adds no undo step. The logo is `producer-pal-logo.svg`, the
main device's. Installs copy one file, so the build stores the SVG inside the
`.amxd` the way Max's Freeze button does (`frozen` in `generated-device.ts`),
and the `fpic` finds it by name. The face is 190 wide because Live's title bar
is as wide as the device: at 100 it cut the name to "PPal…".

- **gen~** (`analyzer.genexpr`) passes audio through and adds each sample into
  running sums: power per channel, L/R correlation, the same below 150 Hz, peak,
  clipped samples, mid power in 7 bands (sub 20-60 Hz up to air 6-20 kHz), side
  power and mid x side in the same 7 (with mid, each band's left and right
  power), mid/side power in 3 bands, and K-weighted power per slice of about 100
  ms (the BS.1770 shelf and high-pass, computed for the sample rate), the peak
  of each of those slices (the louder channel), and eight counts of samples
  whose peak (the louder channel) is above -3, -6, ... -24 dBFS.
- **gen~ cuts the sums at the song's beats, in the audio itself.** Each piece (a
  quarter note, or less in x/8 and x/16 so that every bar ends on a cut) goes to
  a buffer with the song position it starts and ends at. So nothing depends on
  when Live reports a bar line, on the audio buffer size, or on how busy Live
  is. See [Where the song is](#where-the-song-is).
- **`analyzer-timing.test.ts`** runs the script on a made-up clock with Live's
  delays, over many tempos, meters, audio blocks and restarts. It runs the real
  `analyzer.genexpr`, turned into JavaScript (`analyzer-genexpr.ts`), fed by a
  model of Live's signals (`analyzer-audio-model.ts`). Only Live shows that gen~
  agrees: `ppal-read-track-audio-timing` checks that.
- **Live itself can skip the first hit of a play.** An audio clip played from
  disk sometimes starts silent for up to 150 ms, so the hit isn't in the audio
  and the reading is right to miss it. One-beat plays at 180 BPM: 7 of 96 from
  disk, 0 of 96 with the clip in RAM (`ram_mode`); none of 224 at 120 and 150
  BPM. Put clips in RAM before testing the analyzer's timing.
- **v8** (`analyzer.js`) adds the pieces up into bars and files a bar at its
  last line. A piece that doesn't carry on from the one before (a loop's end, a
  jump) files what there is and starts over, so a loop of one bar or less is
  readable while it plays. Bars are counted in the Set's current time signature,
  like every other tool's song bars, so a signature change in the arrangement
  shifts the numbering. Fixing it here alone would put the analyzer's bars out
  of step with the rest. When the signature changes during a play, what was
  measured up to then is filed by the old one, and the new one's first bar reads
  as partial. A stop can change it too, by moving the playhead back: the last
  bar still counts by the signature it played in. A bar measured for under half
  a beat, or an eighth of the bar if that is less, isn't either, and never one
  under 0.15 s. So one beat counts in any meter. Replaying a bar replaces it,
  unless the replay is that short. Each bar keeps its full length, at the pace
  of what was measured, so a read can say when it is partial, and when its audio
  ended, so a change made after it never makes it look new.
- **A stop can land up to 30 ms past the end of a play** with a 2048 audio
  buffer. So at a stop or a jump, a last piece under 0.1 s and under half its
  length is left out: it is the start of the next beat, not part of what was
  asked for.
- **Live's reports** still say which Session slot played and which chain the
  device was in, since the audio can't. They come a moment before or after
  gen~'s last piece of the bar, so the script keeps them until the bar is filed.
  A bar Live never reported (it was stuck) counts for no slot. On a move, all
  that isn't filed yet is dropped.
- **After a stop** the script looks every 8 ms for gen~ to have seen it, then
  files the last bar. If gen~'s sample counter stands still the device is off:
  after about 0.1 s it gives up, and leaves out the piece that spans the gap.
  Back on, gen~'s delays still hold the song of before, so it waits until they
  have run out. That counts as a new start of the transport, so after an off and
  on, a clip read gives only the bars since.
- **Filters ring on** for a moment after a loud bar, into a quiet one. A piece's
  bands can't hold more power than its samples do, nor a slice more than its
  peak allows, so the script cuts each down to that. Each on its own: scaling
  them together would pull down the bands that don't ring. A silent bar reads
  silent. A quiet one right after loud bass can still read some of it in its low
  bands, up to the level of the bar itself; peak and loudness are right.
- **The call that stopped the transport waits for that**
  (`analyzer-settling.ts`): a play with `endTime` or `endAfter`, `stop`,
  `wait-for-stop`, and a locator edit that stops playback. It asks every
  analyzer with `listener_status` until all are done, then answers. These calls
  hold the write queue, so a read, change or play sent along with them runs only
  once the bar is saved. A `stop` can end another call's play; both then wait.
  The read itself doesn't wait: by then a later call could have moved its track
  or started the next play. The wait is counted in polls, about a second of
  them, since a busy Max holds up the analyzer and the polls alike. If it runs
  out, the result says so in `analyzers`. An analyzer switched off gives up on
  its last bar, which keeps its older reading.
- **Not covered:** a read sent while Live still plays, or right after a stop
  made by hand with no call waiting for it.
- **Reads** go over the plug-in host bus (op `listener_read`, see
  [plugin-hosting.md](plugin-hosting.md)): Producer Pal asks every Max audio
  effect on the track, and only an analyzer answers. It sums the asked bars and
  returns dB figures. Op `listener_info` is the light ask: it answers
  `{listener: true, keepLast}` and nothing else. Op `listener_status` names no
  device, so every analyzer answers it: `playing` until it sees the transport
  stop, then `filing` until the last bar is saved. Every other op is ignored.

A band's level is its mid power plus its side power, which is the mean of its
left and right power. So a mono band reads its mid alone, and one whose left and
right cancel still reads its real level. Relative levels, tilt and the reference
compare use the same figures.

Bands far below the loudest read high: a band picks up its neighbours' audio
near its edges, so a band 20-50 dB down on a steep slope reads 5-15 dB high. A
read shows a band 25+ dB below the loudest as a ceiling (`≤-52`). Steeper
filters don't fix it (8th order gains 3 dB, since most of the leak sits just
past the band edge), and undoing the leak at read time made other bands worse.
An FFT would cut the typical error to 2-4 dB, at the cost of a gen~ rewrite.

### Where the song is

Max has two transport signals, and each does something its docs don't say
(measured in Live 12.4):

- **`plugphasor~`** ramps from 0 to 1 per quarter note in any meter, right to
  within one sample of the audio, loop wraps included. A start, jump or stop
  shows at the next 64-sample vector. It holds its value while stopped (the docs
  say it goes to zero). When a beat falls on the start of a vector it holds 0
  for that whole vector, which at 120 BPM and 48 kHz is every beat. With an
  audio buffer of 32 samples a vector is 32 too, and on a jump the ramp holds
  its value for one before it shows the new place. gen~ must take neither for a
  stop, so only a ramp that stands still for more than 64 samples has stopped.
  Those small vectors also run a sample ahead.
- **`plugsync~`** gives the song position once per vector, one vector late, also
  while Live's main thread is stuck (0.7 s tried). Wired straight to gen~ it
  says which beat the ramp is in. Going through the script would lose that. A
  loop that wraps on a beat looks like any other beat in the ramp, so only this
  tells its passes apart. Its tempo outlet is in BPM (the docs say samples per
  beat).

gen~ runs the audio 64 samples late, so it can start a piece where the audio
started, before the ramp shows it. The ramp and the audio can round a line to
samples one apart, so three are left out there. A jump to a place off the grid
could be anywhere in its vector, so that vector is left out. Both only from the
peak, the level counts and the power: a gap in what the filters hear is a click,
which put `air` 70 dB too high under a held bass note.

Not covered: a start or a loop's edge under 2 ms before or after a
sixteenth-note line, but not on it, is taken to be on it, so that much can count
toward the wrong side. The same goes for a jump that lands in another tempo,
either way across it.

Also not covered: a loop whole beats long with its edges between beats (4.5 to
6.5) wraps without a jump in the ramp, so the piece it wraps in holds both sides
and is left out. Each pass is filed from its other beats, so the bar reads as
partial. A bar with no whole beat inside the loop isn't filed again while it
loops, and keeps its older reading.

**Latency ahead of the analyzer.** A device that delays the audio by 4410
samples puts it 4410 samples behind both signals, and Live corrects for nothing.
So gen~ delays the signals by the latency of the devices before it
(`latency_in_samples`), in its chain and before each rack it is in. A rack
reports 0 whatever is in it, so the script looks inside and takes its slowest
chain. On a track that others feed, add the longest delay among them: a group
hears its own tracks' delays, a return or the main track every track's, even
while only an undelayed track plays. The script looks it up when a play starts
and stops, at a read while it plays, and when the chain's devices change. Each
device costs about 0.2 ms and 0.5 KB that Live never gives back, so for an
analyzer on main, big drum kits make it slow: ten with 64 pads take about half a
second. Live says nothing when latency changes on another track, so the script
can find out late. Then it files nothing that could be split wrong: found at the
start of a play, that play's first bar is left out (gen~ misses its first
moment, which can be the downbeat); found at a read, at the stop, or when the
analyzer's own chain changes, all bars of that play so far are dropped. Playing
again reads them. Latency that changes and changes back within a play goes
unseen. Behind more than 96000 samples nothing is filed. Not covered: a track
fed by "Audio From" or another track's "Audio To", track delays, and the return
chains inside a rack.

An earlier design cut the sums when the script saw Live's song time pass a bar
line. That is 10 to 40 ms late, so the audio was measured 60 ms late to be safe.
A bar's last 13 to 62 ms then counted toward the next, a quiet bar after a loud
one read the loud one's peak, and with a 2048 buffer 13 of 48 one-beat plays
read right.

## What a read returns

One line per range: which of its bars were measured and how many seconds they
hold (`partial: 0.9 of 2 s` under 95% of their length), then peak, loudness,
crest, loudness spread, time above each level, spike, correlation (all and low
end), side vs mid per band (`mono` when there's no side or it's over 100 dB
under the mid, since Live's Complex warp mode leaves a mono file's sides a hair
apart; `all-side` when left and right cancel; `silent` when the band itself is
under -100 dB), dBFS per band (`≤` marks a ceiling), left minus right per band
on the main track and groups (`L-R`, ceilings left out, `L only` past 40 dB),
spectral tilt, and flags (`silent`, `clipping`, `low_end_out_of_phase`,
`low_end_wide`, `low_crest`: crest under 6 dB, which a held tone or pad reads
without any compression). A plain track gets no `L-R`: its analyzer sits before
its own pan, so it would call a part balanced that the pan puts on one side. A
read of the main track or a group also names the tracks behind each band (see
[Contributors](#contributors)), unless it compares with a reference, which names
them for the bands that differ. A range with nothing measured names the bars
that were, and the latest run of them to read: bars count song time, which runs
on while Session clips loop, so models asked for a clip's own bars. The analyzer
names that run (`latestBars`): the bars of its latest launch, as below. On a
track that played Session clips it names the slots to read instead. A reply from
a track the mix doesn't hear (muted, in a muted group, or silenced by another
track's solo) starts by saying so: the analyzer sits before the mute, so models
took its numbers as part of the mix. Mute is read at read time, not when the
bars played. Every reply from a track with an analyzer ends by asking for the
analyzers to be deleted when the user is done. A range param that doesn't parse
is refused, and nothing is read.

### Loudness

RMS doesn't say how loud a track sounds: in a real session a model raised the
brightest track in the Set because its RMS was among the lowest. So a reading
gives `lufs`, K-weighted loudness, as its only level besides peak. RMS is still
measured, for crest.

It is gated as BS.1770 has it. gen~ keeps the K-weighted power of slices of
about 100 ms (each piece is cut into equal ones), and a read forms 400 ms
windows stepped by a slice over the range's bars, leaves out those under -70
LUFS, then those 10 LU under the average of the rest. So rests don't pull a
part's loudness down. With every window under the first gate, it is the loudness
of all of them.

A slice cut short by a stop counts when half of it was measured, and windows run
across the bars of a range as if they were played in a row. Left and right count
equally, so a mono track reads 3 dB over its RMS at 1 kHz.

### Level spread

A compressor's threshold or a limiter's ceiling needs to know how a part's level
is spread, not only how loud it is, so a reading also gives three fields (for
dynamics settings; the Skill says to put the analyzer right before the device):

- **`spread`**: the 10th, 50th and 95th percentile of the 400 ms loudness (the
  gating windows, stepped by a slice) in LUFS, linearly interpolated. Windows
  under the -70 LUFS absolute gate are left out so rests don't set the quiet
  end; the relative gate is not applied, since it would cut that end too. With
  under two windows over the gate there is no spread, and the field is absent.
  The analyzer sends `lufsSpread` for it. Windows run across the bars of a range
  as if played in a row, so `spread` inherits that for bars that aren't
  adjacent.
- **`above`**: gen~ counts, per bar, the samples whose larger channel peak is
  above -3, -6, ... -24 dBFS. Each count takes every sample above its level, so
  the counts nest, and they add across bars like the other sums. A read divides
  by the samples measured and sends percents. The line shows two significant
  digits and only levels at 0.01% or more; with none, it says `above none`, and
  with no valid field from the analyzer (older or malformed) it leaves the field
  out, so absent never reads as quiet. Eight bins: a ceiling or threshold rarely
  sits below -24 dBFS, and each count costs one compare per sample and one
  number per bar. It is sample peak, so a limiter's true-peak ceiling can sit a
  little higher than the figures show.
- **`spike`**: whether the highest peaks are brief spikes or sustained, for
  choosing a clipper or a limiter, and an attack time. It is the median crest of
  the slices whose peak is within 3 dB of the highest slice peak in the range
  (all its bars pooled). A slice's crest is its sample peak minus its K-weighted
  level, `20*log10(peak) - 10*log10(power / 2)`: the power is left plus right,
  so half of it is the mean of the two channels. That is each channel's level
  only when they match: audio hard-panned before the analyzer reads 3 dB higher.
  Over 241 loops, the highest slice crest and the median of all slices tracked
  peak length poorly, and the top-peak slices tracked it best. K-weighted power
  did as well as plain RMS, so gen~ keeps no second level per slice. 100 ms is
  coarse: it tells a spike from a sustained peak and nothing finer, and says
  nothing about release. The Skill's thresholds (about 16 and 13 dB) are rough
  and come from already-processed loops. One bar can read several dB off: slices
  restart at each beat, so every hit on one lands at the same place in its
  slice. Pooling 4 or more bars settles it. With no slices, or only digital
  silence, the field is absent.

The layout of a piece in the buffer is in the comment at the top of
`analyzer.genexpr`, and `analyzer.js` has the same numbers: change them
together. `BUFFER_MS` must hold all the pieces at 32 kHz. A device is one file
with its gen~ and script together, so an older device in a Set has the old
script and doesn't send the newer fields; a read leaves them out and the rest is
unchanged. They are not part of the `analysisCompare` differences, but the
second range's line of an `analysisCompare` shows its own.

### Session clips

The analyzer also tags each bar with the Session clip slot playing on its track
(`playing_slot_index`), so `analysisRange: "s2"` reads that clip: the latest run
of bars measured while it alone played. Each bar is tagged with the transport
start it was measured in. The latest run is the last run of consecutive bar
numbers among the bars from the most recent start that has any of them, with no
time threshold. A loop is one start, so its bars stay one run however often it
wraps. After a stop and restart from bar 1, a clip read gives the new bars 1-2,
not the old, higher-numbered 10-13. A bar where the slot changed mid-bar is left
out of clip reads; a change within a tenth of a bar of a bar line belongs to the
bar on its side, since a quantized launch lands on the line and the observer
fires a moment before or after the playhead does. A slot read names its bars
(`clip s2 (bars 12-15, 8.9 s)`), so a reference compares over them.

It looks up its track again at every bar line and when the transport starts.
`create-device` loads the analyzer onto a temp track and then moves it, so the
track it starts on is never its own; a user can move it too.

### Moved analyzers

Each bar is tagged with the id of the chain it was measured on (the track, or a
rack chain), and a read gives only the bars from the chain the analyzer is on
now. Bars from elsewhere read as unmeasured, so a moved analyzer never reports
its old track as its new one. With nothing measured since the move, the read
says "measured nothing since it moved here". The bar it moved in isn't filed at
all, since it is part one track and part another. Moved back, it reads its old
bars again, except those another track has since replaced.

Consequences of the run rule:

- Stopping and resuming from the same place starts a new run, so a slot read
  after a resume gives only the bars since the resume.
- Stopping a looping bar partway through a pass leaves that partial pass as the
  bar when it is over an eighth of the earlier one; the read shows its shorter
  length.
- A loop shorter than an eighth of a bar isn't measured: each pass is under the
  minimum share.

Limits, by choice: a clip whose loop isn't whole bars is averaged over whole
bars; a clip that doesn't loop stops, and the bars after it have no clip; a
relaunch of the same clip mid-bar isn't seen; only the latest launch is read;
and the main and return tracks have no slots, so a Session jam on them reads by
song bars.

### Before or after a change

The analyzer stamps each bar with when it was measured, and Producer Pal keeps
when it last changed the Set: any write tool call that may have changed
something, except `ppal-select`, `ppal-playback` and adding an analyzer. A range
measured before that change reads `before your last change` (or
`partly before`), and a lone read asks for the bars to be played again. A
compare names both sides (`before` / `after`), since a before/after pair is
meant to straddle a change. The reference's timing is left out: it isn't the
mix.

Limits, by choice: edits made by hand in Live aren't seen; the change time is
one for the whole Set, so a change on one track marks every reading older;
removing an analyzer counts as a change; and the time is lost when the Producer
Pal device reloads.

- `analysisCompare` adds a second range and the changes worth naming. A before
  and after pair told models which track changed every time in evals; a single
  snapshot didn't
  ([the numbers](../quality/eval-findings/listener-comparisons.md)).
- `analysisReference` compares the track (normally the main track) with a
  reference track's analyzer, such as a muted track holding a reference song. It
  names each band that differs by 1.5 dB or more and the tracks behind most of
  it. With `analysisCompare` too, both are added. A band that is a ceiling on
  both sides is left out, since its gap is mostly leakage. With one ceiling, a
  gap away from it reads "(or more)", and a gap toward it is left out.

A reference song file takes no tool of its own: a muted audio track, the file at
the section's first bar, analyzers there and on the main track. The Skills text
alone wasn't enough in evals: models said they couldn't read the file, or left
the reference unmuted and compared each track against it. So the
`analysisReference` description says how, and a read refuses a reference the
compared track hears (it's the main track or a group the reference is in, and
nothing on the way is muted or silenced by a solo), since those numbers are off.
Output routing isn't checked. A track is a reference only by being passed as
`analysisReference`, so comparing one track with another is never flagged; it
just names no contributors. A one-call shortcut was turned down: it would cost a
param description on every request and still need the same steering.

### Mixing before the analyzer

An analyzer sits before the track's fader, pan and mute, so a change made there
never shows in that track's reading. A model that reads again, sees the same
numbers and takes the change as failed makes it twice. So the Skill's workflow
has the model change the sound on devices just before the analyzer (a Utility,
EQ Eight, a compressor), read again to confirm, and keep those devices when the
analyzers come off. The fader, pan and mute stay the user's. Contributor shares
need no change: the analyzer measures the Utility, and the fader is still added.
In evals, models rarely read again after a change, though the workflow asks for
it; nothing checks for it.

Models that get the Skill follow it, but evals showed about half still set the
fader. Two notes cover it, the second where the model decides:

- A read with an analyzer ends, before the delete reminder, with: "To change an
  analyzer's readings, use a device before it (a Utility for level or pan): the
  track's fader, pan and mute come after it." It shows on every audio reading
  that has an analyzer, like the reminder, once per track read. An earlier
  wording on update-track alone came too late: the model had already set the
  fader.
- An update-track call that writes `gainDb`, `pan`, `leftPan`, `rightPan` or
  `mute` on a track holding an analyzer says so on that track's entry: "the PPal
  Analyzer at t6/d0 comes before the track's gainDb, so this change won't show
  in its readings". It states the fact and gives no instruction, because a model
  that read "put a Utility before it" added one on top of the fader move. The
  write still happens. Each device on the track is asked whether it is an
  analyzer (a renamed one counts), and only when the call writes one of those
  params.

A client that cuts the Skills out of the connect result doesn't get the workflow
at all: fix that at the client.

A read of a track whose analyzer isn't last in the chain says so, and to move it
to the end: it measures only what reaches it, unless the model is measuring the
input to the device after it (a compressor's threshold). The note doesn't depend
on Keep Last, so it also shows for an analyzer followed only by other analyzers.

### Keeping last

An analyzer measures only what reaches it, so it keeps itself last. Its **Keep
Last** toggle (a saved Live parameter on the device face, on by default) makes
it move itself to the end of its chain when a device is added after it. It
ignores other analyzers after it, so two of them stay put.

- **It moves only when the chain's device count rises.** The first `devices`
  report after the device loads, or after it starts watching another chain, only
  sets the count. This is load-bearing: undoing the automatic move **reloads the
  device**, so its script starts over. A device that moved on every report would
  move again straight after each undo, and undo would never get past it. With
  the baseline and the rise rule, undo and redo both work. Undoing or redoing
  any move of an analyzer, the user's own included, reloads it the same way and
  loses its measured bars.
- **The move is deferred** (`Task.schedule(0)`). Live refuses a change made
  inside an observer callback ("Changes cannot be triggered by notifications").
  The device keeps its id and script state across the move. The setting is read
  again when the move runs.
- **It follows its chain.** `create-device` loads the analyzer onto a temp track
  and moves it, and a user can move it. The chain's `devices` watch is replaced
  whenever the parent changes. The chain it left may never report again (a
  deleted temp track), so the parent is also checked on each report, after each
  move, at bar lines and transport starts, and on every request. Producer Pal
  sends `listener_info` to an analyzer it has just placed, so it re-watches
  right away. The parent is compared by id (a path changes when tracks shift)
  and the watch is on that id. A new watch sets its count as it starts, so only
  a later add moves the device.
- **Telling other analyzers** takes no name, since a name can be changed. Every
  analyzer keeps its device id in a Max `Global` shared by all analyzers, and an
  id counts only while it is still a Max audio effect. An analyzer also drops
  its id when Max frees it (`notifydeleted`). Without `Global`, an analyzer
  knows only itself, and the rise rule still keeps two of them from chasing each
  other.
- **Turning Keep Last on moves nothing**: it acts on the next device added.

**Producer Pal's writes agree with it.** Every tool that places a device puts it
just before an analyzer whose Keep Last is on, instead of after it: `d+` and any
index past the analyzer. The analyzer would only move itself back, and the
result would name a path that's gone. The exception is a MIDI effect or
instrument appended with `insert_device`: it takes no index, since Live refuses
one past the type's own section and already sorts it ahead of the analyzer.
Producer Pal asks each Max audio effect in the container for `listener_info`
over the plug-in host bus (`{listener: true, keepLast}`), only when the index
could land past one. An analyzer built before Keep Last doesn't answer, so it
reads as off. An analyzer being placed is not held back (analyzers ignore each
other), and moving an analyzer to `d+` puts it last. The rule is in
`keep-last-analyzer.ts`, shared by every placement route; see the object-paths
catalog in the tool-behavior specs.

### Level-matching

A reference below -70 LUFS reads as silent. The report names the bars and skips
level-matching and contributor shares. At -70 LUFS it still compares. A silent
mix is skipped the same way: against silence, the band differences are only the
other side's own shape.

A reference is usually louder, so bands are compared after removing the
**median** band shift. Matching on total level lets a loud band drag every other
band with it; K- and A-weighting each hid one kind of buildup in evals. The
median leaves the one band that's off standing out.

### Contributors

Each track with an analyzer that the mix hears gets a share of each band's
power: every track and return for the main track, the tracks inside it for a
group, and none for a plain track, whose reference read says to compare `mt` or
a group instead. An analyzer sits before the mixer, so each band's left and
right power goes through the track's pan and fader, then those of the groups
between the track and the mix. A track the mix doesn't hear is left out: muted
or silenced by another track's solo, itself or a group between it and the mix
(the same check as the "not in the mix" line). So is a track inside a group that
has an analyzer: the group's analyzer already measures it. A track that sends
out audio but has no reading is named as not counted; a MIDI track with no
instrument sends none. A group with no analyzer isn't named: its members are
counted or named on their own. Reference comparisons list unmeasured and frozen
tracks separately, once after all differing bands. Shares cover measured tracks
only.

Why it's on every read of `mt`: a part that plays where nothing else does stands
out by ear while adding little to the mix's level. Violins I sounded like a big
jump at their entrance, yet raised Main's loudness by 0.6 LU, and their own
track read 10 LU under the clarinet, so a model comparing tracks turned them up.
They were 60% of Main's 4-6 kHz (72% of the left side's), and the fix by ear was
-10 dB. A band whose sides differ by 3 dB or more also names the louder side's
top track, when it's another track or a share 10 points bigger.

**Live's pan law**, measured in Live 12 by soloing a track and reading Main per
side: constant power. Stereo mode is a balance: left × √2·cos θ and right ×
√2·sin θ, with θ = (pan + 1)·π/4, so unity at the centre and +3 dB on the near
side at full pan. Split mode pans each input channel on its own by cos θ and sin
θ, unity at full pan; both channels centred sums them in phase. A track's left x
right term (from each band's L/R correlation) carries the split case exactly.
The main track's own pan comes after its analyzer, so it isn't applied.

Known gaps:

- **Sends** aren't counted, by choice: a send's audio gets its share at the
  return's analyzer, not at the track that feeds it. A return with no analyzer
  is named as not counted.
- **Tracks add as power**, by choice: two tracks playing the same part in phase
  add more than their shares say.
- **Older analyzers** in a Set keep their own script and send mid-only band
  levels, which miss what cancels between left and right, until replaced. One
  from before per-side bands sends no sides either, and then every share is by
  mid after faders, with no pan and no side.
- **CPU**: about 4-5% of a core per analyzer while playing. Measured as Live's
  whole-process CPU on an M1 Max in Live 12.4, with eight looping audio tracks,
  with and without an analyzer on each; the process reading wanders by a few
  points, so it is rough. Stopped was ~0 when last measured, before the per-side
  bands.

## gen~ traps

- A `History` inside a gen function is shared by every call to it, so filter
  state lives in `Data` rows, one per biquad.
- gen~ drops a statement whose result goes unused, `poke` included. The filter
  setup only runs because its result feeds `inited`.
- gen~ takes a message only at its next audio block, so the script can't time
  anything inside one. Having it work out the bar line and tell gen~ how long to
  wait before splitting was tried: 0 of 24 silent bars read silent.
