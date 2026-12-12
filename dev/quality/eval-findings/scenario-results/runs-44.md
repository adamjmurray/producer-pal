# Run 44

Run numbers refer to [recorded-runs.md](../recorded-runs.md).

```bash
scripts/eval-report --failures 2026-12-10T03-16-57Z
```

| scenario                           | kind       | qwen4-35b-a3b, Unsloth (44) |
| ---------------------------------- | ---------- | --------------------------- |
| `automation-cc-control-pitch-bend` | capability | 1/3                         |
| `automation-per-note-bend`         | capability | 2/3                         |
| `automation-write-mixer`           | capability | 2/3                         |
| `bar-beat-melodic-legato-run`      | capability | 2/3                         |
| `context-write-layer-memory`       | regression | 2/3                         |
| `device-append-paths`              | capability | 2/3                         |
| `device-mapped-macros`             | capability | 1/3                         |
| `device-option-params`             | capability | 2/3                         |
| `drum-backbeat-stark`              | capability | 2/3                         |
| `drum-transforms`                  | capability | 1/3                         |
| `listener-thin-low-end`            | capability | 1/3                         |
| `melody-pitch-midi-json`           | capability | 0/3                         |
| `melody-pitch-stark`               | capability | 2/3                         |
| `melody-transforms`                | capability | 1/3                         |
| `middle-c-scale-barbeat`           | capability | 1/3                         |
| `middle-c-scale-midi-json`         | capability | 2/3                         |
| `middle-c-scale-stark`             | capability | 2/3                         |
| `note-ops-split-direct-notes`      | capability | 1/3                         |
| `reharmonize`                      | capability | 0/3                         |
| `reharmonize-recheck`              | capability | 0/3                         |
| `reharmonize-vague`                | capability | 2/3                         |
| `rhythm-grid-barbeat`              | capability | 2/3                         |
| `scene-copy-back-to-back`          | capability | 1/3                         |
| `track-and-device-workflow`        | regression | 2/3                         |
| **total**                          |            | 406/444 (148 scenarios)     |

**Same model as run 43, now on Unsloth Studio, and no worse.** On the 139
scenarios both runs share, it passed 389/417 to run 43's 385/417. The lower
total comes from the 9 scenarios added since: 10 of its 38 failures are in them,
mostly `reharmonize*`. Pitch is still the weak spot (8 failures in the melody
and scale scenarios), and `melody-pitch-midi-json` is 0/3 on both servers.

Two failure sources sit outside the model's choices:

- **Output cap.** Three reharmonize trials (`reharmonize` 2 and 3,
  `reharmonize-recheck` 1) thought for ~32K tokens in one turn and hit the
  output cap before acting.
- **Tool calls that lose keys.** 10 trials sent `params` entries holding only
  `value` (or garbled values like `"}, {"`), refused with "neither a name nor an
  id", though the model's reasoning shows it meant to send them. Run 43 on LM
  Studio did the same in 4 trials, so it isn't Unsloth's: both parse tool calls
  with llama.cpp. Only `device-option-params` trial 3 failed for it, retrying 19
  times before giving up.

- `automation-cc-control-pitch-bend`: drew 7 per-note bend lanes through the MPE
  adapter instead of one MIDI pitch-bend envelope (twice).
- `automation-per-note-bend`: ramped the E3 notes' pitch with a transform, which
  moves them in whole semitones, instead of bend automation.
- `automation-write-mixer`: wrote the volume start as `(0)`, which is 0 dB, not
  silence, so the volume never rises.
- `bar-beat-melodic-legato-run`: eighth notes on each beat, so not legato.
- `context-write-layer-memory`: told the user it saved the fact without calling
  `ppal-context`.
- `device-append-paths`: appended to the track's chain instead of inside the
  rack's chain.
- `device-mapped-macros`: set the mapped macros to `1` as if they ran 0-1, as in
  run 43 (twice).
- `device-option-params`: lost its param keys every retry (see above).
- `drum-backbeat-stark`: the known 1&3 kick copy of the stark drum example.
- `drum-transforms`: scoped the hat LFO to `1|1-2|2`, missing the hat at 2|2.5;
  once left the time range out.
- `listener-thin-low-end`: trusted an old memory note instead of measuring with
  a listener (twice).
- `melody-pitch-midi-json`: C3 as MIDI 48, an octave low, every trial.
- `melody-pitch-stark`: one note an octave high.
- `melody-transforms`: copied bars with `@` and wrote pitches by hand instead of
  `step()`; once left the transform out (twice).
- `middle-c-scale-barbeat`: C major instead of C minor; once an octave high.
- `middle-c-scale-midi-json`, `middle-c-scale-stark`: one or two wrong scale
  notes.
- `note-ops-split-direct-notes`: gave the pieces 2-3 and 4-5 instead of 2-4 and
  4-8 (twice).
- `reharmonize`: once changed the last chord's length; twice hit the output cap
  before converting most of the notes.
- `reharmonize-recheck`: left bar 7's bass downbeat on D2 under G7, every trial.
- `reharmonize-vague`: changed the last chord's length.
- `rhythm-grid-barbeat`: two notes at the wrong start and length.
- `scene-copy-back-to-back`: placed the scenes 4 bars apart without reading how
  long each is (twice).
- `track-and-device-workflow`: asked whether to reuse the existing reverb return
  instead of creating the one asked for.
