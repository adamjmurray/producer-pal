# Mutation baseline — 2026-07-15, read-op / small tier: `advanced`, `core`, `scene`, `live-set`

The four read-op / small tool domains, triaged together in one PR (13 mutated
files). Full passes — Stryker 9.6.1, Node 24, `coverageAnalysis: "perTest"`:

| Domain     | Baseline | Triaged     | Gate (`break`) | Survivors (from) | Files |
| ---------- | -------- | ----------- | -------------- | ---------------- | ----- |
| `advanced` | 96.50%   | **98.60%**  | 97             | 2 (from 5)       | 1     |
| `core`     | 94.53%   | **100.00%** | 99             | 0 (from 7)       | 3     |
| `scene`    | 88.63%   | **97.66%**  | 96             | 7 (from 34)      | 5     |
| `live-set` | 87.38%   | **99.07%**  | 98             | 4 (from 54)      | 4     |

All test-only changes. Each floor sits ~1–1.6 points below its score for
timeout-classification variance.

Two levers did most of the work:

- **The warn-and-skip message gap** (same shape as `device`/`track`), seen in
  `scene` and `live-set`: update tools `console.warn` then return a
  `{operation:"skipped", reason}` object, but tests asserted only the returned
  object, never the warning text. Adding
  `expect(outlet).toHaveBeenCalledWith(1, expect.stringContaining(...))` to each
  skip test killed ~16 blanked-message survivors in `live-set` locators alone.
- **Direct unit tests of exported helpers** only exercised transitively:
  `stopPlaybackIfNeeded` and `waitForPlayheadPosition` (polling predicate,
  success/failure warn, epsilon boundary) took `locator-updates.ts` from 75.8%
  to 98.7%.

Remaining survivors are bucket 2/3:

- **`advanced`** — the `default:` throw in the non-exported `executeOperation`
  switch is unreachable (operation validation, now `validateOperations`, rejects
  unknown types first); the two `NoCoverage` mutants there can't be killed
  without exporting internal API.
- **`scene`** — always-≥1 length guards (`createdScenes.length > 0` after a
  `count ≥ 1` loop), a pad loop that self-guards on a non-positive count, the
  all-null capture-property no-op, `parseInt("")` vs `parseInt("Stryker…")`
  (both `NaN`), and the undefined-notation passthrough to `readClip`.
- **`live-set`** — `waitUntil({})` (its defaults _are_
  `{pollingInterval:10, maxRetries:10}`), the `locatorName != null` operand
  whose only differing input is caught by the earlier all-null guard, a
  return-track-names arrow only observable through mixer sends, and an
  unknown-include string ignored downstream.

What changed (test-only): `liveApi` `> MAX_OPERATIONS` boundary, wrapped-error
`cause` and no-args `call_method`; `connect` stopped-set `isPlaying` boundary,
`live_app` version path and return-track count; the memory-route `||` guard and
`"unknown error"` default (then `callNodeMemoryRoute`, now in
`project-context-operations.ts`); scene capture/create/read/update guards,
boundaries and a two-digit selected-scene regex; direct tests of the locator
helpers (`locator-updates.test.ts`, new); 16 blanked locator warn/skip messages
and the reverse-order delete sort; `updateLiveSet` scale-absent no-warn and
unknown-operation throw; `extendSong` boundary; multi-word scale join and
root/scale error lists; the `readLiveSet` mixer-include gate (needs full param
mocks to be observable).

## 2026-12-07 re-triage: `core`

Code added since July (`project-context-operations.ts` clobber guard,
`manage-*`, `memory-entry-operations.ts`) took the scope to 11 files and 91.4%
(595 mutants, 51 survivors). Test-only fixes plus two dead-code deletions
(`lines.length === 0` early return in `clobberRefusal`, the `typeof` check in
`canonicalManageAction`) brought it to **98.46%**, 9 survivors. All 9 are
equivalent, and they alone cost more than the old 99 floor allowed (5 of 585),
so the floor is now 97, a point under the new score. Removing them would mean
changing source only to please the metric.

New direct tests (`helpers/tests/clobber-refusal.test.ts`) pin the guard's exact
refusal message, the vouching floor (8 alphanumerics), heading handling, and
each normalization step. Tests that asserted a refusal with `toThrow("...")`
passed on substrings, so the message literals and `, not "<action>"` suffix
survived until exact matches were added.

Equivalents:

- **Force-guard keys** (`"project"`, `"global"` in `refuseUnlessForced`,
  `"context"` kind): the key only has to differ per scope, and `""` still does.
- **`part.ok == null`** in `unchanged` and `landed`: there for type narrowing; a
  failed part has no `status`, so the status test is false anyway.
- **`only == null`** in `loneUnwrapped`: type narrowing; the length check
  already ruled out an empty list.
- **`normalizeForContainment`**: `toLowerCase`/`toUpperCase` (both sides fold
  the same way for ordinary text; a character like "ß", which upper-cases to
  "SS", would tell them apart); the marker regex's `\s+` vs `\s` (the whitespace
  collapse and final trim erase the difference); and the first `.trim()` (only
  changes how a line with a doubled marker such as `- - x` reads, never ordinary
  lines).

Ways to reach the floor, each a source change to confirm first: pass the scope
once to a single `refuseClobber()` (drops the two key literals), merge
`unchanged` and `landed` into one status check, and index `entries[0]` with a
cast.

## 2026-12-07 re-triage: `live-set`

Locator targets, the pipeline keys and the transport restore were added after
July: 679 mutants, 93.67%, 43 survivors. Now **98.67%**, 9 survivors; floor 98
holds. Test-only.

What the survivors were: error messages asserted by substring (the "is required
for" list wording, the blank-param and length-mismatch labels), the pipeline's
key spellings (`locator:`, `name:`, `id:`, `time:`) and the lone-target skip,
`restoreTransport`'s epsilon boundaries, a delete that has to stop playback, the
`; ` join of two cleanup leftovers, a time read in the meter the same call sets,
and the main track's missing arrangement-clip count. New files:
`locator-targets.test.ts`, `locator-pipeline-targets.test.ts`,
`locator-transport-positions.test.ts` and two under `tests/locators/`.

Equivalents:

- `waitUntil({ pollingInterval: 10, maxRetries: 10 })` ×2: its defaults are the
  same.
- `!whole.includes(",")` in `deleteNames`: with no comma, `targetEntries`
  returns the same single trimmed entry.
- `clipCounts?.` ×3 and the `||` that builds `clipCounts`: the counts are only
  read when scenes or tracks are included, and a pass of one reads the same grid
  once either way.
- `buildTrackInclude`'s `[]`: an unknown include string is ignored downstream.
- `checked.operation != null` before `readMeter`: the meter is only used by a
  locator operation.

## 2026-12-08 re-triage: `scene`

Create-scene moved onto the write pipeline after July (the `helpers/call/` and
`helpers/create/` files): 736 mutants, 86.96%, 96 survivors. Test-only fixes
(plus deleting a redundant `toSorted` in `leftScenesAt`, whose input is already
in order) bring it to **95.36%**, 34 survivors. What is left cannot be killed
from outside, so the floor is now 94, a point under the new score (it was 96):

- **A target's spelled path in a capture** (`capturePlace`, 9 mutants): a
  capture always has one target, so a skip throws and the path never reaches an
  entry.
- **Capture short-cuts** (7): the capture branch in `checkCreateSceneCall` (2),
  `createSceneLists`'s capture early return (3), and the no-properties early
  return in `writeCapturedScene` (2). The code they skip does the same work for
  a capture, or nothing.
- **Nouns passed to `pairLabels`** (`"scene"`, 4 mutants, in `parseSceneCall`,
  `parseCreateSceneCall` and `checkCreateSceneCall`): the noun only shows in a
  warning a length check refuses first.
- **Settle** (`settle-created-scenes.ts`, 3): an entry that was not written
  never has an id, and the `delete scene.created` branch needs a plan that
  changes between the write and the settle.
- **Write-time fallbacks** (`insertScene`'s `padCount > 0` re-read, the
  `ids.length === 0` and `cause` branches, 4): the pipeline derives the "changed
  nothing" verdict and rebuilds the error itself.
- **`sceneToUpdateAtPath`** (1): a found id ignores the reason it is given.
- **The read path** (3): the `slotValidated` flag and the return track
  `notation`; objects are cached per request, so the extra validation is
  invisible, and the return-track mock does not hand back notes.
- **Singles** (3): `Math.max(-1, ...)` in `validateSceneIndexCap`, the
  `"time signature"` phrase for a disabled signature (nothing can throw after
  it), and `parseInt("")` vs `parseInt("Stryker...")` (both `NaN`).

That is 34 in all (9 + 7 + 4 + 3 + 4 + 1 + 3 + 3).

New tests: exact messages for the list and target refusals, what already landed
before a later property threw (scene and capture), the padding and fallback
entries when the last step can't read the Set, focus when no scene was made,
direct tests of the scene path resolvers and `padScenes`.

## 2026-12-11 re-triage: `advanced`

The plug-in host, the hosted-device guard and the object memo were added after
July: 372 mutants, 95.43%, 17 survivors. Now **99.73%** (371 killed, 1
survived); floor 97 holds. Test-only.

New tests: the `Valid types` list, the refusal kept as the error's `cause`, and
what `call-method goto` and `call goto` may take as args
(`live-api-operation-validation.test.ts`); which types `changesSet` counts as
reads (`live-api-changes-set.test.ts`); that an ordinary method call leaves the
object reusable, and that the memo is empty at the start and before an
operation's own path (`live-api-request-objects.test.ts`); `set` with no
`params` at all.

Equivalent:

- `default: return {}` in `buildRequest` (plug-in host): the only actions that
  reach it are `info` and `slots`, which send no fields, and `requestPluginHost`
  defaults its `args` to `{}`, so the payload is the same.
