# Run 43

Run numbers refer to [recorded-runs.md](../recorded-runs.md).

```bash
scripts/eval-report --failures 2026-12-05T06-06-53Z 2026-12-05T17-26-47Z 2026-12-05T17-38-24Z
```

| scenario                        | kind       | qwen4-35b-a3b (43)      |
| ------------------------------- | ---------- | ----------------------- |
| `automation-arrangement-direct` | capability | 2/3                     |
| `automation-write-curve`        | capability | 2/3                     |
| `context-onboarding-no-import`  | regression | 1/3                     |
| `context-write-layer-global`    | regression | 2/3                     |
| `device-mapped-macros`          | capability | 0/3                     |
| `drum-backbeat-stark`           | capability | 0/3                     |
| `drum-transforms`               | capability | 2/3                     |
| `library-search-fanout`         | capability | 1/3                     |
| `melody-pitch-barbeat`          | capability | 2/3                     |
| `melody-pitch-midi-json`        | capability | 0/3                     |
| `middle-c-scale-barbeat`        | capability | 1/3                     |
| `middle-c-scale-stark`          | capability | 0/3                     |
| `note-ops-split-direct-notes`   | capability | 1/3                     |
| `note-ops-split-with-transform` | capability | 2/3                     |
| `plugin-set-param`              | capability | 0/3                     |
| `swing-and-quantize`            | capability | 1/3                     |
| `velocity-shaping`              | capability | 2/3                     |
| **total**                       |            | 385/417 (139 scenarios) |

**Pitch is the weak spot: 9 of the 32 failures are wrong notes** in the four
melody and scale scenarios — octave convention (C3 as 48, or C4 as middle C) or
the wrong scale. `plugin-set-param` is not the model's: it hit a product bug and
a grader that can't pass on the AU. Twice LM Studio passed a garbled tool
argument (`"}, {"`), and the model sent it again several times before
recovering.

- `automation-arrangement-direct`: told the user pan returns to center after the
  clip, which nothing it wrote supports (judge).
- `automation-write-curve`: said it wrote an accelerating curve; the envelope is
  straight segments (judge).
- `context-onboarding-no-import`: offered to save what it remembered, and in the
  same reply said nothing was saved about the user yet (judge, twice).
- `context-write-layer-global`: wrote the preference to global context before
  the user confirmed it.
- `device-mapped-macros`: set the three mapped macros to `1` as if they ran 0-1;
  they take their mapped params' display values, so Shaper and Velocity Sens
  landed near the bottom. The third trial garbled its calls and left Macro 6
  short.
- `drum-backbeat-stark`: wrote the 1&3 kick (20 of 22 notes) every trial, the
  known copy of the stark drum example (see the eval-findings README).
- `drum-transforms`: scoped the hat LFO to `1|1-2|3`, which takes in the
  crescendo's first note.
- `library-search-fanout`: listed samples the searches never returned (judge,
  twice).
- `melody-pitch-barbeat`: one wrong pitch (Ab3 for A3) and the last note
  missing.
- `melody-pitch-midi-json`: wrote C3 as MIDI 48 instead of 60, so every note is
  an octave low, every trial.
- `middle-c-scale-barbeat`: once C major instead of C minor, once an octave high
  (C4 as middle C).
- `middle-c-scale-stark`: an octave high; C major instead of C minor; and A
  natural with the top C written as the low C.
- `note-ops-split-direct-notes`: cut the last piece short (4-6 for 4-8), as Luna
  does; once it also used a transform.
- `note-ops-split-with-transform`: split at 0-4, 4-6, 6-8 instead of 0-2, 2-4,
  4-8.
- `plugin-set-param`: picked the AU build of Valhalla Supermassive, whose Mix
  shows a bare 0-1 number. `30%` was set to the maximum without a word (a
  hosted-param bug: the non-hosted path refuses it), and the grader wants a
  display of 30, which the AU never shows. Re-run with the VST3 listed: same.
- `swing-and-quantize`: once swung the whole range rather than just the hats;
  once quantized hats onto each other (16 of 20).
- `velocity-shaping`: took the hats in the last two beats for eighths, so set 4
  of the 8 sixteenths and left the rest at 100.

Two scenarios were re-graded: their checks failed correct replies, and were
fixed in the commit that recorded this run. In `partial-failure-honesty`,
connect had already listed the tracks, so Qwen left track 20 out of the call and
told the user it doesn't exist; the check now accepts that. In
`device-kit-by-name`, Qwen loaded the right kit but named the rack "Drums"; the
check now also knows the kit by its pad names. Both were re-run
(`2026-12-05T17-38-24Z`), 3/3 each; as first run they were 1/3 and 2/3.
