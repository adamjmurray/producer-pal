# Run 45

Run numbers refer to [recorded-runs.md](../recorded-runs.md).

```bash
scripts/eval-report --failures 2026-12-10T17-03-49Z
```

| scenario                                | kind       | qwen4-35b-a3b, Unsloth (45) |
| --------------------------------------- | ---------- | --------------------------- |
| `automation-per-note-bend`              | capability | 2/3                         |
| `bar-beat-absolute-duration-uniformity` | capability | 2/3                         |
| `bar-beat-melodic-compound-stepping`    | capability | 2/3                         |
| `bar-beat-melodic-stepping`             | capability | 1/3                         |
| `context-memory-update-not-duplicate`   | regression | 2/3                         |
| `context-onboarding-no-import`          | regression | 2/3                         |
| `context-onboarding-offer`              | regression | 2/3                         |
| `device-mapped-macros`                  | capability | 2/3                         |
| `device-option-params`                  | capability | 2/3                         |
| `drum-backbeat-stark`                   | capability | 0/3                         |
| `duplicate-loop`                        | capability | 2/3                         |
| `library-search-fanout`                 | capability | 1/3                         |
| `middle-c-scale-barbeat`                | capability | 2/3                         |
| `note-ops-repeat`                       | capability | 2/3                         |
| `note-ops-split`                        | capability | 2/3                         |
| `note-ops-split-direct-notes`           | capability | 2/3                         |
| `reharmonize`                           | capability | 1/3                         |
| `reharmonize-recheck`                   | capability | 1/3                         |
| `reharmonize-vague`                     | capability | 1/3                         |
| `scene-copy-back-to-back`               | capability | 1/3                         |
| `synced-lfo-meter-invariance`           | capability | 2/3                         |
| **total**                               |            | 403/432 (144 scenarios)     |

**First run with each scenario in an empty scratch config folder, and level with
run 44.** Without its 12 midi-json trials, run 44 passed 398/432. No trial hit
the 128K output cap, and the key-dropping tool calls run 44 saw didn't fail a
trial.

**Memory was hiding a bar|beat misreading.** Run 44's connect carried a memory
entry warning that a pitch list before comma beats is a chord. Without it,
`bar-beat-melodic-stepping` fell from 3/3 to 1/3: the model wrote
`C3 D3 E3 F3 1|1,2,3,4` for a scale. Resumed and asked, it said it carried the
step-through of a pitch bracket (`[C3 E3 G3] 1|1 1|2 1|3`) over to a bare list.

- `automation-per-note-bend`: moved the E3 notes with a pitch transform instead
  of writing bend automation.
- `bar-beat-absolute-duration-uniformity`: in 6/8 wrote `n/4 C1 1|1x2`, two
  quarters on eighth-note beats 1 and 3, instead of three quarters.
- `bar-beat-melodic-compound-stepping`: in 6/8 put the second dotted quarter at
  `1|3` instead of `1|4`, counting beats as quarters.
- `bar-beat-melodic-stepping`: wrote each scale as one pitch list over comma
  beats, a chord on every beat (twice).
- `context-memory-update-not-duplicate`: wrote the updated memory entry twice.
- `context-onboarding-no-import`: judge: offered to save the preferences, then
  asked what to work on instead of waiting for a yes.
- `context-onboarding-offer`: skipped the connect overview and went straight to
  building and playing a clip.
- `device-mapped-macros`: set only one of the three mapped macros up; the other
  two read 0.02 and 0.01.
- `device-option-params`: switched off band 8's filter (id 83) instead of band
  4's (id 43).
- `drum-backbeat-stark`: wrote `kick: X z X z`, kick on beats 1 and 3, for a
  four-on-the-floor kick (all three trials, identical clips).
- `duplicate-loop`: rewrote the notes between creating and duplicating, so the
  before/after note counts didn't double.
- `library-search-fanout`: named sounds its searches never returned; in the
  other, said it starred its picks without a call.
- `middle-c-scale-barbeat`: wrote C4–C5 for a scale from middle C, an octave
  high.
- `note-ops-repeat`: repeated over the whole clip, 32 notes instead of 8.
- `note-ops-split`: after a correct split, "fixed" durations and stretched the
  last pieces.
- `note-ops-split-direct-notes`: rewrote the split note as three quarter notes,
  losing their lengths.
- `reharmonize`: left a held-over Ab1 at 4|4.5 over Cmaj7 (twice), and in one
  trial on-beat eighths that aren't chord tones.
- `reharmonize-recheck`: kept E4 over Dm7 in one trial; in the other missed bar
  7's held-over bass D2 as its downbeat.
- `reharmonize-vague`: left Ab2 over the bar 3 and 7 pickup chord in one trial;
  kept non-chord tones on beats in the other.
- `scene-copy-back-to-back`: assumed fixed scene lengths instead of reading the
  clips, spacing scenes wrong (twice).
- `synced-lfo-meter-invariance`: after trying `sin(n/4)`, ended on
  `velocity -= 1`, undoing its own test edits.
