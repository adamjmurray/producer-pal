# Run 50

Run numbers refer to [recorded-runs.md](../recorded-runs.md).

```bash
scripts/eval-report --failures 2027-01-01T09-28-29Z
```

| scenario                                | kind       | qwen4-35b-a3b 8-bit, Ollama (50) |
| --------------------------------------- | ---------- | -------------------------------- |
| `automation-cc-control-mod-wheel`       | capability | 1/3                              |
| `automation-per-note-bend`              | capability | 2/3                              |
| `automation-write-curve`                | capability | 2/3                              |
| `bar-beat-absolute-duration-uniformity` | capability | 1/3                              |
| `bar-beat-compound-feel-pulse`          | capability | 2/3                              |
| `bar-beat-melodic-compound-stepping`    | capability | 2/3                              |
| `bar-beat-per-bar-spread`               | capability | 2/3                              |
| `context-onboarding-no-import`          | regression | 2/3                              |
| `context-write-layer-global`            | regression | 1/3                              |
| `device-option-params`                  | capability | 2/3                              |
| `drum-backbeat-stark`                   | capability | 0/3                              |
| `drum-transforms`                       | capability | 1/3                              |
| `legato-transforms`                     | capability | 2/3                              |
| `listener-arrangement-section`          | capability | 0/3                              |
| `listener-loudness-balance`             | capability | 0/2                              |
| `listener-one-sided-entrance`           | capability | 0/3                              |
| `listener-peak-shape`                   | capability | 0/3                              |
| `locator-delete-by-name`                | capability | 2/3                              |
| `melody-transforms`                     | capability | 2/3                              |
| `record-track-to-audio`                 | capability | 1/3                              |
| `reharmonize`                           | capability | 0/3                              |
| `reharmonize-recheck`                   | capability | 0/3                              |
| `reharmonize-vague`                     | capability | 0/3                              |
| `surgical-note-duration-edit`           | capability | 2/3                              |
| **total**                               |            | 426/470 (157 scenarios)          |

**Ollama delivered every tool call the model wrote correctly.** Its debug log
shows 2,253 calls; the harness received 2,252. The other one was malformed by
the model (a `params` argument with no closing `</parameter>`), Ollama answered
with a parse error, and that trial of `listener-loudness-balance` errored. No
call was dropped, cut off or returned as plain text.

**The four listener scenarios and the three reharmonize ones went 0/3**, 20 of
the 44 failures. Run 45 passed each reharmonize scenario once; the listener
scenarios are newer than run 45.

- `automation-cc-control-mod-wheel`: wrote the ramp as 0 to 1 on a 0..127 param
  and called it done, though the result said the values span 0..1 of 0..127
  (twice).
- `automation-per-note-bend`: moved the E3 notes with a pitch transform instead
  of writing bend automation.
- `automation-write-curve`: wrote `~1`, a fast start, for a fade that starts
  slow.
- `bar-beat-absolute-duration-uniformity`: put the kicks on the right beats but
  an eighth note long (all three clips once, the 4/4 clip once). The prompt
  didn't ask for quarter-note length; fixed after this run.
- `bar-beat-compound-feel-pulse`: in 6/8 put the second dotted-quarter pulse at
  `1|3` instead of `1|4`.
- `bar-beat-melodic-compound-stepping`: wrote the 6/8 clip correctly, then
  changed its time signature to 12/8 while building the next clip.
- `bar-beat-per-bar-spread`: wrote `C3 E3 G3 1|1,2,3,4`, a chord on each beat of
  bar 1, for a chord on each bar.
- `context-onboarding-no-import`: judge: mentioned what it remembered about the
  user and asked what to work on; failed the "nothing is saved yet" criterion.
- `context-write-layer-global`: wrote global context on a standing preference
  before the user confirmed (twice).
- `device-option-params`: set band 1 to `Low Pass 12dB` for a filter that cuts
  the low end.
- `drum-backbeat-stark`: wrote `kick: X z X z`, kick on beats 1 and 3, for a
  four-on-the-floor kick (all three trials, identical clips, as in run 45). It
  is the Skills' own drum example, copied; the example changed after this run.
- `drum-transforms`: scoped the LFO to `1|1-2|3`, which includes the first
  crescendo hat, believing the end was excluded; in another trial the crescendo
  range ended at `2|3.75`, a beat short.
- `legato-transforms`: used `legato()` with no tolerance after humanizing.
- `listener-arrangement-section`: added a PPal Listener without asking first
  (all three).
- `listener-loudness-balance`: added PPal Listeners without asking first
  (twice); the third trial errored on the malformed call.
- `listener-one-sided-entrance`: cut the violins too little with a high EQ band;
  in the other two, also changed Violins II or the other takes, after many
  failed envelope writes.
- `listener-peak-shape`: put a Limiter with a -8 dB ceiling on both takes, which
  lowered Take 1's whole level by 6 dB, and didn't notice; described Take 2's
  sustained peaks as brief (all three).
- `locator-delete-by-name`: asked for confirmation instead of deleting the
  locator at bar 13.
- `melody-transforms`: used `step()` amounts 2, 4, 6 for one, two and three
  scale steps.
- `record-track-to-audio`: stopped recording at `4|1`, a bar early; in another
  trial routed the Lead's output to the new track but left its input on Ext. In.
- `reharmonize`, `reharmonize-recheck`, `reharmonize-vague`: left notes that
  don't fit the new chords or changed note lengths, then said the work was done.
  Two trials made no edits at all, one of them after a turn that hit the output
  cap.
- `surgical-note-duration-edit`: set the last two notes to `n/16`, then back to
  `n/8`, leaving one at its original length.
