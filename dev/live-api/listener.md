# Listener Device

The Live API can't hear audio. The listener is a Max for Live audio effect that
measures what passes through it, bar by bar, so a model can give mixing advice
from numbers: levels, stereo width, phase, and energy per frequency band.

It installs into the User Library with the other companion devices
(`PLUGIN_HOST_WRAPPERS`). Producer Pal never adds one on its own: each listener
costs CPU, so the user picks the tracks, and the listeners come off afterwards
with `ppal-delete`. The `mix-listening` Skill and the read's own replies teach
models that.

## Trying it

Put a `PPal Listener` on each track to measure, play the bars, then
`ppal-read-track` with `include: ["audio"]`.

## How it measures

`PPal Listener.amxd` is generated from `listener.genexpr` and `listener.js`
beside it (`npm run listener:build`, part of `plugin-host:build`) and is not
committed.

- **gen~** (`listener.genexpr`) passes audio through and adds each sample into
  running sums: power per channel, L/R correlation, the same below 150 Hz, peak,
  clipped samples, mid power in 7 bands (sub 20-60 Hz up to air 6-20 kHz), and
  mid/side power in 3 bands. When its `snap` param changes it copies the sums
  into a buffer and restarts, in the same sample.
- **v8** (`listener.js`) watches the song time and snaps at the first update
  after each bar line, so each bar gets its own sums. Bars are counted in the
  Set's current time signature, so a signature change shifts the numbering.
  Audio before the transport starts is dropped, and so is a bar heard for under
  a quarter of its length. Replaying a bar replaces it, unless the replay is
  that short.
- **Reads** go over the plug-in host bus (op `listener_read`, see
  [plugin-hosting.md](plugin-hosting.md)): Producer Pal asks every Max audio
  effect on the track, and only a listener answers. It sums the asked bars and
  returns dB figures.

Bands far below the loudest read high: with 4th-order filters, a band 30+ dB
down picks up leakage from its neighbours (7-17 dB high in tests).

## What a read returns

One line per range: which of its bars were measured and how many seconds they
hold, then peak, RMS, crest, correlation (all and low end), side vs mid per band
(`mono` when there's no side, `all-side` when left and right cancel), dBFS per
band, spectral tilt, and flags (`silent`, `clipping`, `low_end_out_of_phase`,
`low_end_wide`, `overcompressed`). A range with nothing measured names the bars
that were, and the latest run of them to read: bars count song time, which runs
on while Session clips loop, so models asked for a clip's own bars. Every reply
from a track with a listener ends by asking for the listeners to be deleted when
the user is done. A range param that doesn't parse is refused, and nothing is
read.

- `audioCompare` adds a second range and the changes worth naming. A before and
  after pair told models which track changed every time in evals; a single
  snapshot didn't.
- `audioReference` compares the track (normally the main track) with a reference
  track's listener, such as a muted track holding a reference song. It names
  each band that differs by 1.5 dB or more and the tracks behind most of it.
  With `audioCompare` too, both are added.

### Level-matching

A reference is usually louder, so bands are compared after removing the
**median** band shift. Matching on total level lets a loud band drag every other
band with it; K- and A-weighting each hid one kind of buildup in evals. The
median leaves the one band that's off standing out.

### Contributors

For a band that differs, each other unmuted track and return with a listener
gets a share of that band's power. A listener sits before the fader, so the
fader's gain is added.

Known gaps:

- **Pan and sends** aren't accounted for.
- **Groups double count**: a group and its children both have shares when both
  have listeners.
- **CPU**: about 2% of a core per listener while playing, ~0 when stopped.

## gen~ traps

- A `History` inside a gen function is shared by every call to it, so filter
  state lives in `Data` rows, one per biquad.
- gen~ drops a statement whose result goes unused, `poke` included. The filter
  setup only runs because its result feeds `inited`.
