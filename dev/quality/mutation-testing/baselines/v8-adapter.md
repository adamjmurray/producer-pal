# Mutation baseline — 2026-07-16, `v8Adapter` — `src/live-api-adapter/`

The Max V8 runtime side: the `LiveAPI` wrapper interface, the path helpers, and
the V8 half of the two RPC protocols to Node. The counterpart to `mcpServer`.
Small: 4 mutated files / ~750 source LOC. Stryker 9.6.1, Node 24,
`coverageAnalysis: "perTest"`:

| Metric      | Baseline | Triaged    | Re-triaged 2026-12-08 | Real kills 2026-12-11 | Gate (`break`) |
| ----------- | -------- | ---------- | --------------------- | --------------------- | -------------- |
| `v8Adapter` | 78.17%   | **97.97%** | **98.30%**            | **98.00%**            | 97             |

The 2026-12-08 row is after code added since July (project-context sync, build
stats, stale-object check, colour snapping, the plug-in host protocol) had
dropped the scope to 93.29% with 79 uncaught mutants out of 1178. 20 are
uncaught now.

Per file:

| File (mutants)                     | Baseline | Triaged    | Survivors (from)  |
| ---------------------------------- | -------- | ---------- | ----------------- |
| `live-api-extensions.ts` (279)     | 81.72%   | **98.92%** | 3 (from 51)       |
| `code-exec-v8-protocol.ts` (43)    | 23.26%   | **95.35%** | 2 (from 33)       |
| `node-request-v8-protocol.ts` (35) | 97.14%   | **100%**   | 0 (from 1)        |
| `live-api-id-or-path.ts` (37)      | 97.30%   | **91.89%** | 3 (all one cause) |

All test-only. `live-api-adapter.ts` is excluded as the V8 bundle entry point
(it emits `outlet(0, "started")` and registers Max message handlers at import),
the same rationale `mcpServer` uses for `mcp-server.ts`.

`live-api-id-or-path.ts` _drops_ against its baseline without a test being
removed: two of its three survivors were `Timeout` (counts as killed) in the
first run and `Survived` in the second. The second reading is the honest one.

## Why this scope is timeout-noisy

`live-api-extensions.ts` patches the global `LiveAPI` prototype, and
`src/test/test-setup.ts` imports it at **setup** time, so the module body runs
once per test file, outside any test. Nearly all of its mutants are therefore
**static**: Stryker can't attribute them per-test and runs the whole suite for
each ("Ran all tests for this mutant"). A mutant that breaks the patch breaks
setup for _every_ test file, so the full run blows the time budget and lands as
`Timeout` rather than `Killed`. Both count as killed, but which mutants tip over
shifts with machine load. Three runs of identical code:

| Run | Score  | Timeouts | Wall clock |
| --- | ------ | -------- | ---------- |
| 1   | 98.22% | 21       | 19m        |
| 2   | 97.97% | 10       | 14m        |
| 3   | 97.97% | 1        | 1m35s      |
| 4   | 98.30% | 107      | 36m        |

Run 4 is the 2026-12-08 re-triage run below, on a loaded machine with 17
workers.

The gate is set from the low end. The runtime swing has the same cause (each
timeout burns a full budget): an unloaded machine finishes in ~90 seconds, a
busy one in twenty minutes. Don't read a slow run as a hang. A `Timeout` here is
not a weak kill: the adapter suite fails the `clipSlotIndex` guard mutant in 1.5
seconds, so it can only flip between `Timeout` and `Killed`.

Three levers did most of the work:

- **Test how a module installs itself, not just what it installs.** The eight
  index getters are defined behind
  `if (!Object.prototype.hasOwnProperty.call(LiveAPI.prototype, "…"))` guards.
  On the single load a test run performs, the guard is _always_ false, so
  `if (true)` is indistinguishable — ~15 guard mutants survived as a block. They
  die to one new file (`live-api-extensions-install.test.ts`) asserting the two
  contracts the guards exist for: re-importing after `vi.resetModules()` must
  not throw (`Object.defineProperty` defaults to `configurable: false`, so an
  unguarded redefine throws `Cannot redefine property`), and importing with
  `LiveAPI` absent must be inert (the module is pulled into Node-side bundles
  where the Max global doesn't exist).
- **A mock that reimplements the thing under test hides it.** `readTrack` and
  `readClip` consume `returnTrackIndex` / `takeLaneIndex`, but every caller's
  test registers a mock object carrying those as _properties_ — which
  `MockLiveAPI`'s constructor copies onto the instance, shadowing the prototype
  getter. Both getters had **zero** real coverage despite looking well-covered;
  the path regexes are only reachable from an unregistered `LiveAPI.from(path)`.
- **Reach for the round-trip harness that already exists.** `code-exec` sat at
  23.26% because its Node round-trip was untested — but the sibling
  `node-request` protocol tests it at 97.14% with ~50 lines of Task stand-ins.
  Extracting those into `v8-protocol-test-helpers.ts` (shared by both, so no
  jscpd clone) and mirroring the suite took `code-exec` to 95.35%.

## Documented equivalents (`v8Adapter`)

Six of the eight residuals are equivalent — each verified by applying the mutant
and running the suite, then confirming the root cause in isolation:

- **`live-api-id-or-path.ts`, the `typeof idOrPath === "number"` branch (×3).**
  Emptying or skipping it falls through to `/^\d+$/.test(idOrPath)`, which
  coerces the number and returns the identical `id N`. Only unreachable inputs
  (negatives, floats) differ.
- **`startsWith` → `endsWith` on the `"id "` prefix** in
  `live-api-extensions.ts`: the branch only runs when `/^\d+$/.test(val)`, and
  an all-digit string can contain neither prefix nor suffix.
- **`<` → `<=` in `getChildIds`**: it steps `i += 2` and reads
  `idArray[i] === "id"`; the extra iteration reads index `length`, which is
  `undefined`.
- **`matches.length === 0`** on `path.match(/devices (\d+)/g)`: `match` returns
  `null`, never `[]`, so the length arm is unreachable behind `!matches`.

The other two are bucket 3, both in the coverage-threshold-excluded
`code-exec-v8-protocol.ts`: the `console.error` text for a result with no
pending request (a diagnostic log — `error` is not relayed to the LLM, unlike
`warn`), and `executeNoteCode`'s body (`NoCoverage`) — a three-line delegation
to `extractNotesFromClip` + `buildCodeExecutionContext` +
`executeNoteCodeWithData`, each independently tested, whose only untested part
is the clip-mock scaffolding the vitest exclusion already calls out as not worth
reconstructing.

What changed (test-only): the 8 `hasOwnProperty` install guards and the
`typeof LiveAPI` module guard (`live-api-extensions-install.test.ts`, new); the
`returnTrackIndex` / `takeLaneIndex` getters (regex, index 0, multi-digit) and
the `sceneIndex` fallback on a double-digit track index; `exists()` for `"id 0"`
and numeric `0`; routing `getProperty` warning on parse failure and staying
silent when unset; `setColor` error messages and per-channel NaN rejection;
`setProperty` passing a number through unformatted; request IDs counting _up_
from their prefix (not merely unique); and the code-exec round trip (resolve,
parse error, timeout, cancel, late/duplicate reply).

## Re-triage 2026-12-08

Test-only. Killed 59 mutants:

- **Warning text the model relays** (`project-context-sync.ts`, the protocol
  timeout and too-large errors) is now asserted whole, and so is the
  stale-object message, which only reaches the Max console. Each message is
  built from several string pieces, and a test that checked only the opening
  words let every later piece go empty.
- **Memo and start-up state of `project-context-sync.ts`**: forgetting the path
  when a set goes unsaved, whitespace-only counted as empty, and a fresh device
  load (re-imported module) starting with its restore unspent and its wipe
  question open. Every other test resets the memo first, so none saw the start.
- **Hooks in `live-api-build.ts`**: a pooled object stays in circulation for the
  requests after it, the host device's build is counted, and a first
  `prepareHostDevice()` hands nothing to release.
- **Per-clip memo keys** for the step-sequencer and envelope-clip getters (two
  clips in one request must answer separately), `returnClipSlotIndex` with
  two-digit numbers, the CC Control list being trusted when Live gives one.
- **Colour snapping**: three real colours that only differ if the sRGB curve or
  the OKLab maths is altered (found by mutating the maths and searching).
- **Probe request ids and clean-up** in `request-channel.ts`.

New files sit in `tests/project-context/` with a shared helper, since that
feature now has four test files.

### Documented equivalents (re-triage)

Beyond the earlier six:

- **`snap-to-palette.ts` boundaries (×4)**: `<` / `<=` and `>=` / `>` on the
  gray chroma, `<=` on a tied distance, and `<=` on `0.04045`. They differ only
  on an exact float tie. No palette entry ties, and no 8-bit channel equals
  0.04045.
- **`live-api-extensions.ts`**: dropping the `^` or `$` from the hex check (the
  `#` and length 7 are checked first, so the anchors are implied);
  `typeof value === "string"` on `file_path` (a non-string passes through
  `liveFilePath` unchanged); `?? []` in `liveFilePath` (an empty match reads the
  same as a failed one).
- **`live-api-release.ts` `memoizedValues.clear()` in begin and in end (×2)**:
  either clear alone does the job. Values are only stored while one request is
  open, and every begin and end of a nested one passes the other clear.
- **`live-api-stale-check.ts`**: `+ 1` to `- 1` (a released object differs from
  its issue either way) and `staleCheckEnabled()` guarding the bump (the count
  is only read when the check is on, and a build fixes it).
- **`project-context-sync.ts`**: `"stuck"` to `""` (only `"ruledOut"` is ever
  compared against, and `"open"` for the rule-out); `typeof raw === "string"`
  and the `catch` block in `readLiveSetFilePath` (a non-string or missing path
  reads as no path through `== null` either way);
  `{ ok: false, restored: null }` on the skipped-write path (only `ok` is read
  there, and `undefined` is as falsy).
- **`code-exec-v8-protocol.ts` `executeNoteCode` (NoCoverage)**: unchanged, see
  above.

### Timeouts checked 2026-12-11

The 98.30% above counted 107 timeouts as kills, and 42 of them had not been
shown to be real kills. To check them, the scope was run with a 20-minute mutant
timeout, long enough for a static mutant to finish the whole suite on a loaded
machine.

That run showed 13 of the old timeouts survive the whole suite. All 13 are now
killed, with tests only:

- **The stable targets `live_app`, `live_app view` and `live_set view`** are
  memoized: the same object comes back twice in one request.
- **A CC Control trusts a value Live does give** over the one it knows.
- **The share-path regex**: a macOS path with a colon after a longer name stays
  as it is, and a line break after a share keeps the rest.
- **A new object whose id write Live ignored** stays pointing at nothing.
- **A fresh device load** releases and reports nothing on its first request.
- **`clearLiveApiMemo()`** forgets memoized values, and a reset forgets memoized
  objects.
- **A successful link check** logs nothing. The old test checked before the log
  could fire.
- **The first palette entry `#FF94A6`**: light pink (`#FFB6C1`) snaps to it. It
  had passed the whole suite and counted as killed only because it timed out.

The final run with the long timeout scored 1177 Killed, 2 Timeout, 21 Survived
and 1 NoCoverage of 1201: **98.00% from real kills**, 98.17% counting the two
timeouts. Those two are real kills, since each makes a loop run forever
(`i -= 2` in `getChildIds`, `i--` over a parent's children). The 21 survivors
are the equivalents listed above, and the NoCoverage is `executeNoteCode`. The
floor of 97 now stands on real kills alone.

A normal run (default timeout) still scores higher, because a loaded machine
times out slow kills. Read its margin with that in mind.

## Split in two, 2026-12-11

As one scope it no longer finished in CI: the full run on 2026-12-11 hit the
job's 5h50m cap at 1131 of 1201 mutants. 252 mutants (21%) are static and each
runs the whole suite, about 90% of the time.

`ignoreStatic` doesn't fix it. Only 2 of the 252 are purely static; the rest are
also covered by a test, so with it on, Stryker runs each against that test
alone. That run scored 87.27% with 157 false survivors, including all 71 palette
entries.

So the scope splits by folder, halving the static work for each job:

| Scope                     | Files                     | Mutants | Static | Score (local) | Floor |
| ------------------------- | ------------------------- | ------- | ------ | ------------- | ----- |
| `v8Adapter`               | the root files            | 897     | 135    | 98.33%        | 97    |
| `v8AdapterColorProtocols` | `color/` and `protocols/` | 346     | 117    | 97.11%        | 96    |

Each took ~20 minutes locally. The survivors are the ones documented above.
