# Mutation baseline — 2026-07-15, `src/tools/clip/`

`create` / `read` / `update` clip tools plus arrangement operations, in-clip
code execution, and the shared clip helpers (28 mutated files, the biggest
domain). Full pass — Stryker 9.6.1, Node 24, `coverageAnalysis: "perTest"`:

| Metric                     | Value      |
| -------------------------- | ---------- |
| **Mutation score**         | **97.48%** |
| Mutants killed             | 1741       |
| Survived                   | 45         |
| Timeout (counts as killed) | 1          |
| No coverage                | 0          |
| Total mutants              | 1787       |
| Wall-clock                 | 2m 0s      |

Gate then: `break: 96` (`TOOL_DOMAIN_BREAKS.clip`), ~1.5 points below the score
for timeout-classification variance. Triage lifted the score from an **80.23%**
baseline (338 survivors) by killing ~297 mutants with test-only changes. It
finished with the highest score of the write-op domains because the clip helpers
are mostly pure functions with tight, directly testable contracts.

Scope change: `toolDomain()` in `config/mutation-scopes.mjs` excludes
`*-disabled.ts`, the build-time stubs rolldown swaps in when a feature flag is
off (e.g. `ENABLE_CODE_EXEC`). Tests run with the feature on, so the stubs are
never imported: 14 all-`NoCoverage` mutants that can never be killed.
`vitest.config.ts` already coverage-excludes them.

Per-file scores after triage (files with remaining survivors; 12 more hit 100%):

| File                                     | Score  | Survived | Notes                                   |
| ---------------------------------------- | ------ | -------- | --------------------------------------- |
| `update-clip-arrangement-overwrite-plan` | 90.32% | 6        | merge-group length boundary (bkt 2)     |
| `note-updates`                           | 91.82% | 9        | redundant fast-path guards (bkt 2)      |
| `clip-data-preparation`                  | 93.02% | 6        | loop-region default equivalents         |
| `update-clip.ts`                         | 93.75% | 6        | toSlot dual-return + split integ.       |
| `audio-clip-creation`                    | 95.45% | 1        | arrangementStart null-guard (bkt 2)     |
| `clip-properties-to-set`                 | 96.47% | 3        | setEndFirst redundant operands          |
| `clip-resolution`                        | 97.30% | 2        | dead `=== ""` clause (bkt 2)            |
| `code-execution-context`                 | 97.75% | 2        | view-branch guards (weak, need LiveAPI) |
| `read-clip.ts`                           | 98.31% | 3        | `?? "barbeat"` fallthrough (bkt 2)      |
| 7 more (`create-clip.ts`, timing, …)     | 98–99% | 1 each   | isolated equivalents (bkt 2)            |

(`update-clip-arrangement-overwrite-plan` was removed when update-clip moved to
the shared write pipeline.)

The remaining survivors are overwhelmingly bucket 2 (equivalent):

- **Redundant fast-path guards** in `note-updates`: an early
  `existingNotes.length === 0` / `preTransformString == null` short-circuit
  duplicating a guard `applyTransforms` already performs.
- **Merge-group length boundaries**: `>= 1` / `< 1` on group lengths the merge
  loop can only enter with at least one element.
- **Dual null-returns** (the `toSlot` parser, now `resolveMoveDestination` in
  `move-destinations.ts`): the `toSlot == null` return and the
  `slots.length === 0` return converge on the same `null`.
- **Never-nullish fallbacks / never-equal bounds**: `?? "barbeat"` (both
  branches fall through `resolveNotation`), the `"arrangement" → ""` view string
  never surfaced in a result, and `color` / `arrangementStart` null-guards
  behind a `setAll` that already skips null.

The only weak-but-not-equivalent leftovers are the arrangement-splitting branch
in `update-clip.ts` and the `code-execution-context` view guards: reachable, low
value, left for an integration pass.

What changed (test-only): loop/unlooped arrangement property math
(`unlooped-lengthening.test.ts`, 43 mutants, 0 → 100%); the
`buildClipPropertiesToSet` boundary/loop-flag matrix; loop-region defaults and
transform normalization on create; note transform, timing and audio helper
conditionals and warnings; read-clip warp-marker and notation branches; in-clip
code-exec guards, deadline and scale-mask; create-clip name/color distribution
and take-lane resolution.

Lesson: the `undefined`-valued-property gotcha from `device.md` applies here
too. A `buildClipProperties` `if (clipName)` guard forced to `true` writes
`name: undefined`, which a `.name` → `toBeUndefined()` assertion can't tell from
an absent property. Use `not.toHaveProperty("name")`.

## Re-triage 2026-12-08

Code added since July (the write pipeline, lane covers, envelopes, convert, move
order) dropped the scope to **89.92%** (8166 mutants, 823 uncaught), under the
floor of 96. Test-only changes in two passes brought it to **95.60%** (7789
killed, 18 timeout, 358 survived, 1 no coverage; clean full run). What is left
is mostly equivalents and partial landings no honest test reaches, so the floor
is now 94, a point under the score.

Killed in the first pass (378): the envelope target, line and rand parsers and
the envelope read helpers (about 100, mostly called directly);
`parse-clip-call.ts`, `clip-value-lists.ts` and `update-clip-refusals.ts` (58:
every refusal message and list label); `clip-reasons.ts`,
`same-pitch-overlap.ts`, `muted-note-effects.ts`, `notes-outside-region.ts` and
`warped-file-end.ts` (called directly); `find-converted-track.ts` (the waits and
the lookup); `move-destinations.ts`, `clip-resolution.ts`,
`note-edit-refusal.ts`, `plan-clip-moves.ts`, `audio-clip-timing.ts`,
`audio-clip-properties.ts`, the length changes in
`arrangement-length-changes.ts`, convert's wait for the new track, the
destination wording in `create-clip-destinations.ts`, and the covers of two
envelope clips sent to one return slot, a move turned down, and an audio clip on
an audio track.

Killed in the second pass (86):

- **Covers**: two clips sent to one slot, a toPath that names only a lane, clips
  with no track of their own, and a clip named twice that is moved.
- **A clip named by path that then fails** still answers with its id: after
  properties, the meter, notes (cleared, then the rewrite failed), and audio
  params landed.
- **Move order**, called directly: a session clip, a clip with no track, a clip
  sent to a slot, a longer clip from a later start, and a clip on another track
  never make a move wait.
- **Direct calls**: the track a held destination is rebuilt for, the pre-
  transform check by clip kind, the region read-back asked for nothing, and the
  envelope read an arrangement clip's slot move skips.
- **Reads and shortening**: an envelope clip shows no scale, and a shorten waits
  when its move can't be re-created.
- **Create**: the clip picked for `focus`, only session clips launched by
  `auto`, `play-clip` not borrowing the synced launch grid, the warp state named
  after a later failure, and the MIDI temp clip that trims a host clip.
- **Session slots**: the cause kept on a failed create, and no leftover said
  when the scratch slot cleared.
- **Others**: the blank `path` note, the warp params of an operation that can't
  run, the order a looping region is written in, the unwarped audio region read
  back in seconds, a split piece's number and failure, convert's progress, the
  mixer-only copy check, the unit a device's name gives a display value, the
  neighbor an audio re-create doesn't stop at, and `parking-spot.ts`.

Also tightened four first-pass tests: a loose `not.toThrow(/regex/)`, a test
that branched, the poll-interval pin on the convert wait, and the collector
internals in `clip-reasons-bookkeeping.test.ts` (now read through the reporter,
keeping only the checks no report shows).

Still uncaught, by file (largest first):

| File                                           | Left | Why                                                   |
| ---------------------------------------------- | ---- | ----------------------------------------------------- |
| `call/resolve-clip-targets.ts`                 | 25   | equivalents below, and the lane covers reasoned below |
| `arrangement/arrangement-move.ts`              | 18   | partial re-create and the reach handed to the ledger  |
| `call/settle-clip-update.ts`                   | 13   | a clip cleared with no landing record; not examined   |
| `create/helpers/create-clip-destinations.ts`   | 12   | equivalents below                                     |
| `batch/check-region-up-front.ts`               | 11   | equivalents below                                     |
| `call/write-clip.ts`                           | 11   | reasoned below, not tested                            |
| `read/read-clip.ts`                            | 10   | equivalents below                                     |
| `arrangement/arrangement-operations.ts`        | 9    | the reach handed to the lane ledger                   |
| `arrangement/helpers/take-lane-lengthening.ts` | 8    | epsilon bounds and a lane view refresh                |
| `create/helpers/call/create-clip-targets.ts`   | 8    | reasoned below, not tested                            |
| `create/helpers/call/settle-created-clips.ts`  | 8    | equivalents below                                     |

The rest are one to seven per file; the ones not listed in the equivalents below
were not examined.

### Documented equivalents (re-triage)

Each is reasoned from the code, not proven. A test aimed at it left it uncaught,
which is weak evidence on its own.

- **Labels only a warning reads**: the `shortfall` strings in
  `clip-value-lists.ts` (read by `warnPairingMismatch`, which `clipValuesAt`
  never calls); the `"clip"` noun in `parse-clip-call.ts`' name pairing (the
  list-length check refuses first, and one clip never splits a name list).
- **Redundant guards**: `check-region-up-front.ts` (an audio clip's warp toggle
  only refuses through `isLooping && loopEndKnown`, so `wasLooping`, the branch
  a toggle takes, and the early return for a call with only `firstStart` change
  nothing); `update-clip-refusals.ts` (`targetCount <= 1` and the blank `toSlot`
  guard give the same answer); `envelope-lines.ts` (an empty notation checks
  clean, a missing index reads `undefined`); `note-updates.ts` (a preTransform
  on no notes, or deferring a report, says the same); `resolve-clip-targets.ts`
  (a clip sent to its own slot covers nothing, and any other clip aimed there is
  refused first; `atStart` for an id target, which the moved-path note never
  reads); `settle-created-clips.ts` (a skip, a clip named again and a cleared
  clip each fail another of the three guards on the made entries, and a session
  entry has no landed span to report); `check-lane-written.ts` (a refused or
  throwing list lands in the same `catch`, and `trackText` reads the same for a
  kind it doesn't know).
- **Written to a place nothing reads**: `display-point-values.ts` (a missing
  device and a non-number parameter each imply the other);
  `apply-clip-convert.ts` (the arrangement kind string, which only `"session"`
  is compared against); `arrangement-move.ts` (the span handed to the ledger
  after a landing: the lane view re-reads what the copy cleared without it).
- **Unreachable**: `hosted-envelope-target.ts` and `envelope-name-target.ts`
  name targets (a name path holds only `dN` and `cN`, never a type segment); the
  `trackIndex` count wording in `create-clip-destinations.ts` (it needs a name
  list on one clip, which stays whole); the slot checks in
  `position-operations.ts` (a slot destination returns before them).
- **Never-null optional chains and fallbacks**: `envelope-targets.ts`,
  `envelope-name-target.ts`, `muted-note-effects.ts`, `clip-resolution.ts` (a
  `null` id names no object), `read-clip.ts` (skip entries have no id).
- **Epsilon boundaries**: `same-pitch-overlap.ts`, `find-converted-track.ts`,
  `arrangement-operations.ts` (`<` against `<=` on 0.001); the same on the 0.001
  lengths in `take-lane-lengthening.ts`, `unlooped-lengthening.ts` and
  `arrangement-length-changes.ts`.
- **`^` on Live paths**: the anchors on the `live_set …` regexes in
  `envelope-targets.ts` (a Live path always starts there).

Reasoned from the code, with no test aimed at them yet, so not settled: the
blockers in `resolve-clip-targets.ts`' `laneCovers` that a resize skips (a
resize covers only its own span, and move order refuses a landing on a clip that
stays, so two clips seldom reach one lane); `write-clip.ts`'s `coverLanded`
after a shortening; `settle-clip-update.ts`' span of a clip with no landing
record; `create-clip-targets.ts` (a destination skipped for another reason keeps
that reason ahead of the lane cap); the `write-envelope-lines.ts` counts behind
"about N fit".
