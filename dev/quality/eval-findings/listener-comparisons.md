# Listener: why its readings are for comparing

The evidence behind the listener's rule that a reading is for comparing with
another, not for judging a mix alone
([listener.md](../../live-api/listener.md)). The index is
[README.md](README.md).

An offline eval from the listener spike (Dec 2026): readings taken from four
Ableton demo Sets with a fault injected, given to the model as text.

| Task                                              | Luna | Haiku 5.5 |
| ------------------------------------------------- | ---- | --------- |
| One snapshot names the faulty track (of 40)       | 22   | 24        |
| Before/after diff names the changed track (of 40) | 40   | 40        |
| Masking pair named, fault injected (of 24)        | 11   | 15        |
| Same masking check on the clean mix (of 24)       | 10   | 16        |
| Neutral A/B picks the clean mix (of 120)          | 74   | 94        |
| Mix vs reference finds the fault (of 60)          | 53   | 58        |
| Reference control, no made-up fix (of 12)         | 11   | 12        |

- **One snapshot finds only what a flag points at** (phase, wide lows,
  clipping). The model invents the rest, masking included: it named a masking
  pair as often on the clean mix as on the faulty one.
- **Picking the better of two versions** works for one-sided faults (phase,
  clipping) and is a toss-up for two-sided ones (more or less presence). Luna
  prefers the louder version, even when it clips.
- **Report absolute band levels.** Relative-only levels hid a boost in a track's
  loudest band.
- **A computed diff beats two full readings**, at about an eighth of the size.
- **Label the diff's direction.** A bare "B vs A" made Luna read it backwards.
- **Caveats**: the faults are synthetic, and the reference was the same song
  mastered, so the reference rows are optimistic.
