# Mutation baseline — 2026-07-15, `src/tools/device/`

`create` / `read` / `update` device tools, the last spanning `update-device-*`
parsers, setters, and helpers. Full pass — Stryker 9.6.1, Node 24,
`coverageAnalysis: "perTest"`:

| Metric                     | Value      |
| -------------------------- | ---------- |
| **Mutation score**         | **91.68%** |
| Mutants killed             | 1093       |
| Survived                   | 93         |
| Timeout (counts as killed) | 9          |
| No coverage                | 7          |
| Total mutants              | 1202       |
| Wall-clock                 | 1m 6s      |

Gate: `break: 90` (`TOOL_DOMAIN_BREAKS.device`), ~1.7 points below the score for
timeout-classification variance. Triage lifted the score from an **82.20%**
baseline (214 survivors) by killing 114 mutants with test-only changes. The
biggest lever was `wrap-devices-in-rack.ts` at **57.32%** (69 survivors): its
wrap tests asserted the return value but not the emitted warnings, the Live-API
method/property-name arguments, or the chain-creation arithmetic.

Per-file scores after triage:

| File                                       | Score   | Survived | Notes                             |
| ------------------------------------------ | ------- | -------- | --------------------------------- |
| `update-target-types.ts`                   | 100.00% | 0        | noteIfSet null-guard pinned       |
| `update-device-properties.ts`              | 96.63%  | 3        | cross-type not-applicable params  |
| `move-device.ts` + `rack-macro-updates.ts` | 95.31%  | 10       | macro variation/count, drum chain |
| `update-device.ts`                         | 93.52%  | 7        | focus `.at(-1)`, move/type warns  |
| `read-device.ts`                           | 92.31%  | 12       | return-chains + nested bounds     |
| `update-device-param-parser.ts`            | 92.31%  | 2        | pan/unit equivalents (bucket 2)   |
| `create-device.ts`                         | 91.75%  | 8        | name-set guard                    |
| `device-params-schema.ts`                  | 88.24%  | 2        | JSON preprocess (bucket 2/3)      |
| `update-device-param-setters.ts`           | 87.76%  | 28       | binary-search tolerance           |
| `wrap-devices-in-rack.ts`                  | 86.59%  | 21       | instrument reverse-loop internals |

`update-device-param-setters.ts` is the low outlier, mostly bucket 2:
`findRawValueForDisplay`'s linear-vs-binary-search detection. For a
nearly-linear param the linear shortcut and the binary search converge on the
same written value, so the `< tolerance` / `true &&` boundary mutants only show
with contrived non-physical `str_for_value` mappings (over-fitting). The
testable branches (division-label OR, min-label-unparseable fallback, pan max
from display labels) were closed. `wrap-devices-in-rack.ts`'s remaining
survivors are the instrument-rack reverse loop's internal
`LiveAPI.from(...)`/`move_device` string args and its best-effort cleanup loop:
defensive paths left for an integration pass.

What changed (test-only): chain-creation loop bounds and arithmetic; wrapInRack
warnings, name-set and `insert_chain` failure detection; macro variation
load/delete index-set and count boundary; drum-chain move (single chain vs whole
pad); nested drum-pad path boundaries; device `focus` selecting `.at(-1)` (3
devices, not a 2-element tie); cross-type "not applicable" params; return-chains
include and malformed-path warning; malformed-JSON `params` rejected, not
swallowed.

Lesson: **`expect.anything()` does not match `undefined`.** A guard like
`if (name != null) device.set("name", name)` mutated to `if (true)` writes
`set("name", undefined)`, and
`not.toHaveBeenCalledWith("name", expect.anything())` passes anyway, so the
mutant survives. Count calls instead:
`mock.calls.filter((c) => c[0] === "name")`.

## Re-triage 2026-12-08

Code added since July (hosted plug-ins, presets, pad moves, `copyParamsFrom`,
macro counts) dropped the scope to **88.27%** (5689 mutants, 667 uncaught).
Test-only changes brought it to **90.93%**, 0.9 above the floor of 90; 516
mutants are still uncaught. This is not a full triage: it stopped once the score
was clear of the floor.

Killed: `copy-type-refusal.ts` (26 of 35, via the wrapper and slot cases),
`param-display-search.ts` (16, the 1% shortcut, label decimals, `-inf` on a
falling param), `rack-macro-updates.ts` and the macro-count limits (about 20),
`hosted-params.ts` (about 20, called directly), `update-device-properties.ts`
(15, the pad and chain "ignored" names and landed phrases), pairing mismatches
in `update-device` and its wrap, the `{ success: true }` answer with no result
at the three lookup sites, `copyDeviceParams` tolerance and pairing, and
`move-drum-chain.ts`.

Still uncaught, by file (largest first):

| File                                       | Left | Why                                                                     |
| ------------------------------------------ | ---- | ----------------------------------------------------------------------- |
| `call/check-device-update.ts`              | 37   | label strings on a pairing the list-length check seems to refuse first  |
| `update-device.ts`                         | 24   | not examined                                                            |
| `create/helpers/index-in-new-chain.ts`     | 23   | guard clauses a drum-pad path rarely reaches; not shown equivalent      |
| `call/hosted-params.ts`                    | 19   | `linkReplacer`, deadline edge, slot-dial wording                        |
| `update-device-properties.ts`              | 18   | `actions` landed phrase; the rest not examined                          |
| `params/param-display-search.ts`           | 18   | equivalents below                                                       |
| `update-drum-pad-group.ts`                 | 16   | not examined                                                            |
| `create/helpers/call/parse-create-call.ts` | 16   | not examined                                                            |
| `params/copy-device-params.ts`             | 15   | pseudo-setting copy, automation-override detail                         |
| `read/helpers/drum-pad-reading.ts`         | 14   | note 0 pad, `includeChains \|\| includeDrumPads`; the rest not examined |

The rest are one to thirteen per file.

### Documented equivalents (re-triage)

Each is reasoned from the code, and was uncaught after a test aimed at it.

- **`param-display-search.ts`**: `targetDisplay * sign` and `display * sign`
  become `/ sign` (`sign` is 1 or -1, so the same); `maxValue < minValue` to
  `<=` and the `rawMin === rawMax` guard (a single-point range searches to the
  same value); `below < targetDisplay` to `<=` and the `below != null` guards
  (`below` equal to the target means the step above is the target too); `i < 30`
  to `<= 30` (31 halvings, same value to 1e-9); `+ 1e-9` to `- 1e-9` (a
  float-noise guard); `.match(...)?.[1]` without `?.` (a label with a number
  always matches).
- **`copy-type-refusal.ts`**: every `from?.label` / `onto?.label` (both are
  non-null by then, since `unansweredRefusal` returned first);
  `typeof className === "string"` (a non-string class is not a wrapper class
  either way).
- **`device-params-schema.ts`**: the number and boolean arms of
  `coerceFieldToString` (`String(x)` and `JSON.stringify(x)` agree for JSON
  numbers and booleans).
- **`rack-macro-updates.ts`**: `target > before` to `>=` (equal counts run no
  step either way), `count > target` / `count < target` to `>=` / `<=` (landing
  on the target gives no jump note), `hidden != null` (an `undefined` note is
  dropped), `landed < before` to `<=` (nothing is hidden when equal).
- **`superseded-params.ts`**: `key.toLowerCase()` to `toUpperCase()`, the `id`
  and `name` claim prefixes, and the `params.length < 2` guard (one entry has
  nothing to override).
- **`hosted-params.ts`**: `deadline - Date.now() <= 0` to `< 0` (the instant the
  deadline is hit).
