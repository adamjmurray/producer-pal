# Mutation baseline — 2026-07-16, `shared` — `src/tools/shared/`

This baseline is from when `src/tools/shared/` was one scope. It now runs as
four, `sharedDevice`, `sharedDeviceSpecialized`, `sharedArrangementValidation`
and `shared` (the rest), all at the old floor of 94.

The largest tool domain: 50 mutated files / ~9,400 source LOC of cross-cutting
infrastructure (the tool framework, validation, arrangement helpers, the device
reader, and the specialized-device specs). It was triaged in four independent
test-only PRs by subarea, each iterating against a temporarily narrowed
(uncommitted) `mutate` glob: a ~2-minute inner loop vs ~5 for the whole domain.
The gate comes from a final whole-domain pass — Stryker 9.6.1, Node 24,
`coverageAnalysis: "perTest"`:

| Metric   | Triaged (whole domain) | Gate (`break`) |
| -------- | ---------------------- | -------------- |
| `shared` | **95.25%**             | 94             |

Per subarea, as measured in its own PR against the narrowed glob (there is no
single pre-triage whole-domain number — each subarea was baselined separately):

| Subarea (files)              | Baseline | Triaged    | Survivors (from) |
| ---------------------------- | -------- | ---------- | ---------------- |
| Utilities & framework (14)   | 87.28%   | **92.78%** | — (~52 killed)   |
| Arrangement (8)              | 81.30%   | **95.98%** | 20 (from 97)     |
| Device reader & helpers (12) | 87.10%   | **95.14%** | 80 (from 213)    |
| Specialized devices (16)     | 90.19%   | **97.08%** | 33 (from 111)    |

The specialized-device subarea scored highest (97.08%): every device spec
already had a colocated test, so survivors sat in declarative tables rather than
untested logic.

Three levers did most of the work there:

- **The discovery catalogs are data, and data needs a table test.** `actions`
  (name / signature / description) and `paramOptions` are pure LLM-facing tables
  the model reads to learn how to drive a device. The device tests asserted
  behavior and at most `actions.map((a) => a.name)`, so every `signature` and
  `description` string was unasserted. One `toStrictEqual` per catalog plus an
  `it.each` over the display-name routing table killed ~25 string/array mutants
  in one new file (`specialized-device-catalog.test.ts`). The same file pins
  `class_display_name` → spec routing for all 12 devices.
- **Warn text is the model's only error channel.** The `Options: …` /
  `Available: …` / `must be one of …` lists are built with `join(", ")`, and
  several tests asserted only a fragment (`stringContaining("Pre FX")`) — which
  still matches when `join(", ")` decays to `join("")`. Asserting the whole
  joined list (and the `paramName` the warning names) killed every one.
- **Index 0 is a value, not a "not found".** `list.indexOf(...) < 0` guards
  paired with tests that only ever selected a middle entry left the `< 0` →
  `<= 0` mutants alive across Wavetable categories/wavetables, Hybrid Reverb IR
  files, the mod-matrix source `"Amp"` (column 0) and target slot 0. Each needed
  a test that selects the _first_ entry. The same shape appears in Hybrid
  Reverb's `list.length === 1 && list[0] === <sentinel>` empty-category guard: a
  category holding exactly one real IR must still be settable.

Remaining survivors are bucket 2/3. Each of the 111 original specialized
survivors was verified individually by applying the mutant and running the
covering suite (see "Verifying a survivor" in the
[mutation-testing README](../README.md)); the 20 that survive that check are:

- **Guards subsumed by a downstream check.** The action parser's
  `if (quote) return null` (unterminated quote) is unreachable-by-effect: a
  token whose quote never closed can never _end_ with its own quote character,
  so `parseArgToken`'s `token.at(-1) !== first` rejects it anyway. Its
  `token.length < 2` guard is likewise dead — a token starting with a quote that
  reached `parseArgToken` at all has ≥2 characters (the split only happens once
  the quote closes). Similarly `readIrFile`'s `value == null` returns
  `undefined` either way, and `coerceInt`'s
  `typeof value === "number" ? value : Number(value)` is `Number(number)`
  identity.
- **Discriminated-union shadows.** Simpler's `probe.kind === "single"` operands
  can't be distinguished because `probe.path` / `probe.gain` only _exist_ on the
  `single` variant — relaxing the check reads `undefined` and yields the same
  result. `resolveSourceIndex`'s `n >= 0` is shadowed too: a negative index
  falls through and returns a negative, which the caller already treats as
  invalid.
- **Defensive caps and type guards.** `MAX_TARGETS` (512) bounds a loop that
  really terminates on the LOM's numeric sentinel; `typeof name === "string"` at
  a point where the sentinel was already handled; `typeof v === "number"` on a
  value Live always returns as a number. Killing these would mean forging LOM
  responses Live cannot produce.
- **A vestigial parameter.** A param-entry reader's `predicate` had one caller,
  passing `() => true`, so its `if (!predicate(param)) continue` was dead (and
  the domain's only `NoCoverage` mutant). That function has since been removed.
- **Ambiguity we deliberately resolve one way.** Compressor's
  `routingType.display_name === NO_INPUT_LABEL` only differs if a user names a
  track literally `"No Input"`; the sentinel wins by design, and asserting that
  would over-fit an ambiguity Live itself doesn't disambiguate.

Note the gap between the harness verdict (20 uncatchable) and Stryker's 33
survivors: the other ~13 are **`perTest` false survivors** — a killing test
exists and passes, but Stryker never attributes it because the killing input
short-circuits the mutated guard during the coverage dry-run. Almost all are
`ObjectLiteral → {}` mutants on the spec objects themselves. This rate (13/111)
is far higher than the arrangement and device subareas (0 and 2), which is why
the whole-domain score lands below what the triage alone would suggest.

Also pinned (specialized subarea): the action grammar (`$` anchor, `""` arg,
whitespace-only args, double-quoted commas, multi-digit floats, digit-led
words); mod-matrix source `"Amp"` at index 0, slot-0 target, ±1 amount boundary,
name trimming and the exactly-13-source scan; `inactiveWhen` rules; first-entry
selection (index 0) in Wavetable and Hybrid Reverb; Compressor whitespace-only
sidechain id; `coerceBool` trimming; and enum/int-set/boolean warnings naming
their param.

## 2026-12-12 re-run: the three scopes slipped under 94

Since the baseline above, the folder grew and each scope fell under the floor.
New tests brought each one back. Floors stay at 94. Survivors in the files
worked on were checked by hand (apply the mutant, run the tests). Files with
fewer survivors were left untriaged, so some real gaps may remain there.

### `sharedDevice` (`device/`): 93.08% → 95.78%

Measured before `specialized/` became its own scope. A 2026-12-16 CI run, also
95.78%, splits into 96.92% for `specialized/` and 95.34% for the rest.

174 kills, mostly in the insertion-order refusals, drum-pad navigation, what a
pad sample write reports, hosted plug-in replies, enum param matching, chain
auto-creation, drum-pad options, recorded param units and the chain mixer. Of
the 110 survivors left in those ten files, 109 are equivalent: guards the caller
or Live already makes redundant, `assertDefined` labels, flags nothing reads,
and `<` vs `<=` at a boundary no input reaches. Dead code found, not removed:

- `insertion-order.ts`: `makesContainer`'s `parent != null` and
  `container.at(-1)?.kind` can't fail; `leaving()` sets five flags no earlier
  entry reads; the rack half of the pad exemption (`padRack`) can only match the
  same pad.
- `device-drumpad-navigation.ts`: `getChildAtIndex`'s NaN/negative guard repeats
  `getChildAt`'s.
- `drum-pads-from-chains.ts`: `shownDrumChainInfo`'s option defaults and its
  repeated `includeDrumPads && includeChains` are unreachable.

### `shared` (the rest): 92.59% → 96.35%

144 kills, across the audio recreate path, inside-create cuts, arrangement spans
and landing reports, locator and send matching, and the exact model-facing text
of schema descriptions and warnings (pinned whole, as the catalog lesson above
says). 57 checked survivors are equivalent: `gain-conversion`'s early returns
give what the table walk gives anyway (its lowest real dB is -69.7, its last
entry 24 dB at gain 1), and many values are never used or never differ. Dead
code found, not removed:

- `gain-conversion.ts`: the comment in the `v8 ignore` block is wrong. A gain in
  (0, 0.00011) does land on the null-dB entry; only the both-null case is dead.
  `dbToLiveGain`'s `-Infinity` / `< -70` return is redundant.
- `define-tool.ts`: the excluded-enum filter can't run; the schema already
  refuses those values.
- `plans/covers.ts`: `touches`' slot checks are shadowed, since slot and lane
  covers never share a field.
- `recreate-clip.ts`: `target.room?.clearAhead` never needs the `?.`.

### `sharedArrangementValidation` (`arrangement/`, `validation/`): 92.37% → 96.67%

193 kills, across the arrangement lane view and ledger, splitting and its
warnings, crossed notes, clip remainders, the inside-create guard, take lanes,
list-length text, insertion planning, path helpers and the no-write refusal. Of
the checked survivors, 71 are equivalent and 7 weak (an exact-epsilon edge that
needs negative beats or float luck). Dead code found, not removed:

- `arrangement-splitting.ts`: the `> SAME_TIME_EPSILON` trim guards can't be
  false; `splitOffsetsInside` already keeps every cut further inside the clip.
- `arrangement-crossed-notes.ts`: the step-sequencer early return repeats the
  guard in `readClipNotes`.
- `arrangement-splitting-params.ts`: `splitPoints.length === 0` never holds;
  parsing throws on an empty list first.
- `list-lengths.ts`: the `value.trim() === ""` guards give the same 0 as the
  code after them.
- `insertion-plan.ts`: `other !== "end"` in `reachFor` is redundant.
- `follows-arrangement.ts`: the `trackIndex` / `returnTrackIndex` null checks
  can't fail once the category matched.

A wrong warning turned up too, since fixed: when Live refused the copy a split
works from, and every other clip in the call missed all split points, the call
warned that no split point fell inside any clip. It now warns only about the
positions that landed nowhere.
