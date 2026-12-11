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
killed, 18 timeout, 358 survived, 1 no coverage; clean full run). The floor was
then lowered to 94 on the guess that what was left was equivalent; the third
pass below checked.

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

## Third pass 2026-12-11

The 94 floor was set without triaging what was left. This pass gave every one of
the 360 uncaught mutants a verdict, test-only: **97.37%** (7951 killed, 11
timeout, 215 survived, 8177 mutants; clean full run). The floor is back to
**96**, a point under the score.

Each kill was confirmed by applying the mutant by hand and watching the new test
fail. Each equivalent was applied by hand and the clip and shared suites passed
with it.

Killed (about 145):

- **Update call**: what the call says about a clip a later landing cleared when
  that clip has no landing record (by start, length or destination); a note edit
  that a clip about to be cut can't read refuses the whole call; a one-piece cut
  keeps its entry and id; a clip named twice is measured once; what a refused or
  shortened take-lane move covers.
- **Arrangement**: the neighbour a lengthening trims, also when it throws; no
  clearing ahead of a take-lane clip; what a partial landing cleared and logged;
  move order's `vacates`; the 0.001 boundaries, using values that are exact in
  floating point; return-slot moves.
- **Create**: the take-lane cap given as the reason ahead of "start past the
  end"; lanes made once per call; the ledger forgotten after code runs or a lane
  read fails; plans shared by positions with the same timing.
- **Envelopes**: which hosted slot is mapped or taken over; a range of exactly
  10 counts as wide; the exact "about N fit" count; a failed display lookup.
- **Others**: clip path lookup, the region checks before a write, loop toggles,
  same-pitch boundaries, note-edit parsing, convert's wait for the new track,
  and the envelope read requests.

Probes that only counted Live reads were left out on purpose, so a few mutants
that only change how often Live is read stay uncaught.

### What is left (215)

| File                                          | Left |
| --------------------------------------------- | ---- |
| `call/resolve-clip-targets.ts`                | 20   |
| `create/helpers/create-clip-destinations.ts`  | 11   |
| `call/write-clip.ts`                          | 11   |
| `create/helpers/call/settle-created-clips.ts` | 8    |
| `read/read-clip.ts`                           | 7    |
| `notes/note-updates.ts`                       | 7    |
| `update-clip-refusals.ts`                     | 7    |

The rest are six or fewer per file. All but eight are equivalent:

- **Redundant guards**: a later check gives the same answer.
  - `note-updates.ts` repeats `applyTransforms`' own guard.
  - In `settle-created-clips.ts`, skipped, superseded and cleared entries have
    no id, so any one of its three guards keeps the rest out.
  - `check-region-up-front.ts`'s `wasLooping`.
  - `update-clip-refusals.ts`: one destination for one clip, or nothing named.
  - `take-lane-lengthening.ts`'s self-filter.
  - `position-operations.ts`: a slot destination returns first.
- **Values nothing reads**: `undefined`, `null` and absent read alike.
  - `write-clip.ts`'s motion flags and journal chain. Its `coverLanded` after a
    shortening is equivalent too: a shortened clip covers only a span it already
    holds.
  - The `shortfall` labels in `clip-value-lists.ts`, which are dead data.
  - `{ cause }` on envelope refusals, and the result of a "nothing to clear"
    write.
- **Labels only an unreachable path reads**:
  - The `trackIndex` and `slot` counts in `create-clip-destinations.ts`.
  - The `"clip"` nouns in the name pairing, which the list-length check refuses
    first.
- **Never-null optional chains**, and **`^` anchors on Live paths** (a path
  always starts at `live_set`).
- **A clip sent to its own slot** covers only itself, and any other clip aimed
  there is refused first (`resolve-clip-targets.ts`).

Corrections to the 2026-12-08 notes:

- `display-point-values.ts`: the two operands don't imply each other, since a
  rack chain's mixer has both a device and a string parameter. The mutant is
  still equivalent, because a Live chain reports no `class_display_name`.
- Hosted `h` targets can carry a type segment (`t0/inst/h5` parses). The answer
  is still the same, because a missing device fails `exists()`.
- `clip-resolution.ts`: the `L368` guard is live, since a return-slot path
  reaches it with no id, and is now tested. `L344` is the redundant one.
- `read-clip.ts`: a skip spelled by id keeps its id, so the `"ok" in entry` half
  of the guard is live. Only `entry.id == null` is dead.
- Some epsilon boundaries listed as equivalent are now killed by exact values
  (`same-pitch-overlap.ts`, `find-converted-track.ts`, the lengthening helpers).

The eight left, not equivalent:

- `resolve-clip-targets.ts`:
  - The return-track check needs a third envelope clip.
  - `lane != null` only differs on a frozen track, where Live refuses the
    resize.
  - `startBeats` (×2) only differs for an in-place resize of a step-sequencer
    clip, where a test would pin an odd outcome.
- `create-clip-destinations.ts`: an extra "takeLane ignored" warning on a call
  that is refused anyway.
- `create-run.ts` (the lane view not shared with the ledger) and
  `settle-created-clips.ts` (×2, a path lookup for session clips): the output is
  the same, and only the Live read count changes.
