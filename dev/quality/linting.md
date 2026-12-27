# Linting

`npm run lint` runs [oxlint](https://oxc.rs) with `--type-aware`. Config is
`.oxlintrc.json` (JSONC — it carries comments). Formatting is oxfmt
(`.oxfmtrc.json`).

oxlint is used for speed (roughly 5x faster than eslint on the same rules),
which matters because `npm run check` runs before every push.

## How the config is organized

Blocks are grouped by which trees share a rule. Each rule appears exactly once,
in a block whose `files` is the union of the trees that carry it — read a
block's `files` as "these trees agree about these rules."

**To change one tree's rules, move the rule into a block matching only that
tree.** Never edit a shared block's `files` — that silently changes every other
tree in it.

This works because oxlint's overrides **merge** (top-level first, then each
matching override in array order, later winning per rule), so a block lists only
its own rules.

Two more kinds of block follow the groups: keys-only blocks carrying `env` per
tree, then narrow per-path exceptions, each with its reason.

### The category opt-out section

`correctness` and `suspicious` are enabled as whole categories at the top level;
`pedantic` and `style` are not (they encode preferences this codebase doesn't
share). The last section of the overrides array turns back off the category
rules this codebase doesn't satisfy yet, one commented entry per rule with its
violation count. Deleting an entry is the unit of work: fix the violations, drop
the line, and the rule stays on.

Every entry is marked **PERMANENT** (the rule is wrong for this codebase — don't
re-litigate it) or **DEFERRED** (worth doing, too big for one sitting). The
deferred ones are the backlog.

Two structural rules keep that section working, and both are easy to get wrong:

1. **It has to go last.** Naming a plugin in an override re-seeds that plugin's
   category rules over the override's paths, so an opt-out placed earlier is
   silently undone by any later block mentioning the same plugin. The later-wins
   merge governs explicitly-named rules; categories don't follow it.
2. **Its `files` and `plugins` lists are copies, not new surface.** Naming a
   plugin over a path that didn't already have it turns the plugin **on** there
   — and with categories enabled, that means every rule it owns. When a block
   above changes its trees, the matching opt-out block moves with it.

One block breaks rule 2 deliberately: the test-scoped `unicorn` opt-out uses the
canonical test globs (which `test-file-classification.test.ts` requires) rather
than a hand-rolled list, so it widens unicorn onto the e2e and docs suites. That
only surfaced rules already deferred, and the rest of the plugin is new coverage
there.

## Every file must resolve to a non-empty rule map

Nothing is hoisted: the top-level `rules` is empty, so a tree that appears in no
`files` list is linted with **zero rules** and reports clean — indistinguishable
from passing. Trees nobody added to the config (`e2e/ui/**`,
`docs/.vitepress/**`, `evals/**/*.mjs`) went unlinted this way.

When you add a tree, check it:

```bash
oxlint --debug=files   # every file oxlint lints
```

Resolve each path against the override `files` globs and assert at least one
rule is left enabled. Add a new tree to the blocks whose rules it already agrees
with — don't hoist a shared set to the top level, and don't write a new block
repeating rules that live elsewhere. This is deliberately not a meta test: the
answer for a new tree is a judgment about which rules it agrees with, not a
default.

`.vue` files are linted through their `<script>` block only.

## The JS-plugin bridge

The type-aware `@typescript-eslint` rules are native, via `oxlint-tsgolint`.
Four plugins run through oxlint's ESLint-compatible bridge, so their packages
stay devDependencies: `eslint-plugin-sonarjs`, `@stylistic/eslint-plugin`,
`@eslint-community/eslint-plugin-eslint-comments`, and `eslint-plugin-unicorn`.

It also loads one plugin of our own, `config/license-header-lint-plugin.ts`. Its
rule, `producer-pal/license-header`, checks the license header, and `--fix` adds
a missing one. It won't replace another license notice, since that may be
someone else's. `license-headers.test.ts` checks the files as well, since oxlint
skips `.d.ts` files.

The bridge is why `typescript` resolves to the TypeScript 6 API even though
`npm run typecheck` runs TypeScript 7 — see "Why the bridge pins TypeScript 6"
below.

`unicorn` is a reserved native plugin name, so the bridged copy is aliased and
its rules carry a distinct prefix:

```json
"jsPlugins": [{ "name": "unicorn-js", "specifier": "eslint-plugin-unicorn" }],
"rules": { "unicorn-js/no-duplicate-logical-operands": "error" }
```

oxlint's native unicorn covers most of the unicorn rules we use; the rest run
through the bridge as `unicorn-js/*`, every one a bug detector rather than a
style preference. Drop each as oxlint implements it natively — the native name
wins.

**Gotchas:**

- An override that names a rule must also list that rule's plugin in its own
  `plugins`/`jsPlugins`, even when it only turns the rule off. Nothing
  accumulates across overrides, and declaring the plugin elsewhere fails
  silently.
- **Write suppression directives with the `eslint-` prefix.** The bridge only
  sees that spelling, so `eslint-comments/require-description` never fires on an
  `oxlint-disable`.
- **Never put a lint directive on line 1 of a file.** The bridge's line/column
  translation is off by one, so a line-1 directive computes a negative offset
  and `require-description` dies with a `RangeError`. The run fails loudly, but
  the stack trace replaces every other JS-plugin finding in that file. The SPDX
  header keeps line 1 occupied everywhere except `examples/**`.
- Bridged rules get no type information, so a rule that needs types
  under-reports silently rather than erroring.

## Where oxlint's defaults differ from eslint's

A bare rule name adopts oxlint's defaults, which don't always match eslint's.
These are spelled out explicitly in `.oxlintrc.json` because the default is
weaker:

- `no-eval` — oxlint defaults `allowIndirect` to true, permitting
  `(0, eval)(x)`, which is the bypass the rule exists to catch.
- `no-irregular-whitespace` — oxlint skips comments, templates, regexes, and
  JSX; eslint skips only strings.
- `jsdoc/require-param` — oxlint skips constructors and checks getters/setters;
  eslint-plugin-jsdoc does the reverse.

`unicorn/prefer-number-properties` is stricter in oxlint (it reports a bare
`NaN`) and is left alone.

`vitest/no-conditional-expect` is stricter too: it follows helpers in the same
file. It misses an `if` in an imported helper and a loop over an empty list, so
don't hide a skipped `expect` in either. Split the cases into separate tests,
use `it.skipIf` or `skip()` when the machine or Live version decides, or put the
message in `expect(value, message)`.

An unknown option key is mostly caught: oxlint hard-fails on one, and the bridge
validates against the real plugin's schema. The exception is
`import/extensions`, whose options are a free-form map, so unknown keys are
dropped silently.

One trap: `restrict-template-expressions`' `{ from: "file" }` entry resolves its
path against the **TypeScript project root**, which is `src/` here — not the
repo root.

## Rules enforced by meta tests

oxlint has no equivalent for arbitrary AST selectors (`no-restricted-syntax`),
the import zone graph (`import-x/no-restricted-paths`), or
`no-restricted-imports`' regex form, so vitest meta tests enforce them. They
honor `eslint-disable` directives, so they're no stricter than the rules they
stand in for:

| Rule                                    | Enforced by                                              |
| --------------------------------------- | -------------------------------------------------------- |
| `no-restricted-syntax` (webui, LiveAPI) | `src/test/meta/architecture/import-restrictions.test.ts` |
| `import-x/no-restricted-paths`          | `src/test/meta/architecture/import-restrictions.test.ts` |
| `no-restricted-imports` regex form      | `src/test/meta/architecture/import-restrictions.test.ts` |
| `jsdoc/require-jsdoc`                   | `src/test/meta/jsdoc-requirements.test.ts`               |

**The Max console.** Warnings and logs reach the tool response or the Max
console only through `v8-max-console.ts` (V8) and `node-for-max-logger.ts`
(Node); a native `console` would swallow them silently. Three layers keep that
from happening: the global `console` is banned in `src/`
(`no-restricted-globals`), a namespace import of either module is banned outside
tests (`no-restricted-imports`), and a meta test in
`import-restrictions.test.ts` (not a stand-in for a lint rule, so it has no row
above) bans `import * as console` anywhere in `src/`.

**Relative imports.** A relative import must stay inside its own top-level
`src/` module. `src/` holds hundreds of parent-relative specifiers, nearly all
of them files in `helpers/` or `tests/` reaching back up to their own module
root, so a src-wide `..` ban would be a different rule. The only exceptions
reach the repo-root `package.json`, which leaves `src/` entirely. webui bans
every `..` specifier outright.

**Suppression directives.** `eslint-comments/no-unlimited-disable` can't work
through the bridge: a file-wide disable turns off every rule including the one
that would report it. `src/test/lint-suppression-limits.test.ts` is the sole
backstop, and it also matches oxlint's bare `// oxlint-disable` line comment,
which oxlint (unlike eslint) treats as file-wide.

Test every new meta check by injecting a known violation, not just by passing on
a clean tree. They stay in the main vitest run: they are a small share of the
test step, and test volume is what makes it slow.

## Rules not enforced

**Settled, don't re-open:**

- `sonarjs/assertions-in-tests` — needs type information the bridge doesn't
  provide, so every helper-based assertion read as absent (100 false positives).
  `vitest/expect-expect` with `assertFunctionNames: ["expect*"]` covers the same
  ground natively and is enabled.
- `unicorn/no-array-push-push` — a no-op deprecated alias. No enforcement to
  lose.
- `eslint-comments/no-unused-disable` — inert through the bridge. oxlint's
  native `--report-unused-disable-directives` does the same job, but what it
  reports today are directives that carry meaning, so it's left off.

**Accepted losses, deliberately not rebuilt:**

- `require-atomic-updates` — needs dataflow analysis, so there's no honest meta
  test. Tolerable because the rule's shape is baked into how the code is
  written; a few sites name it or explain the arrangement that avoids it.
- `import-x/no-extraneous-dependencies` — a package missing from `package.json`
  already fails the build, since node-resolve can't find it. What's genuinely
  unguarded is a _phantom_ dependency: something installed as a transitive,
  imported directly, never declared. A meta test would have to model `#`
  subpaths, `node:` builtins, type-only imports, and a deps/devDeps split across
  four bundles plus four other trees — real permanent surface against a failure
  that's loud and one line to fix. A one-off `npx depcheck` is the cheaper
  answer if it ever comes up.
- `import-x/no-useless-path-segments`, `import-x/no-relative-packages`,
  `import-x/order` — no oxlint counterpart. Import ordering stays unenforced:
  oxfmt's `sortImports` would cover it, but it breaks `vi.mock` hoisting in the
  webui suites. See `dev/quality/testing.md`.

## Why the bridge pins TypeScript 6

TypeScript 7 is the Go port and ships **no programmatic API** — its `typescript`
package root export is `lib/version.cjs`, just the version string. Upstream
expects to ship a new API in 7.1.

Every bridged plugin reaches the compiler API transitively (sonarjs through
`ts-api-utils`, which reads `ts.TypeFlags` at module load), so under a plain TS
7 install oxlint dies before linting anything:

```
x Failed to load JS plugin: eslint-plugin-sonarjs
|   TypeError: Cannot read properties of undefined (reading 'Intrinsic')
```

There is nothing to upgrade to. `typescript-eslint` closed its TypeScript 7
support request as `not_planned` — "there is no TS 7 API at this time" — and
SonarSource then capped `eslint-plugin-sonarjs` to `typescript >=5 <6.1.0` to
stay inside that window. Dropping sonarjs would cost 27 configured rules,
including `sonarjs/no-identical-functions`, this repo's DRY enforcement.

So `package.json` installs both side by side (see "Type Checking" in
`AGENTS.md`): `typescript` is the 6.0.2 API for the bridge, and `tsc` is
TypeScript 7. Nothing needs the two to agree — `oxlint-tsgolint` carries its own
typescript-go checker, so type-aware linting is already on a TS-7-era engine.

Revisit when `typescript-eslint` supports the 7.1 API and sonarjs lifts its cap;
at that point both aliases collapse back to a plain `typescript` pin.

## Rules disabled where oxlint disagrees

Each has an override in `.oxlintrc.json` with its reason. Re-enable as oxlint
fixes them upstream:

- `jsdoc/require-param` / `require-returns`, in test files — oxlint applies the
  JSDoc above a const array to the arrows inside it. Most test helpers also skip
  the tags, so turning these on means writing them.
- `typescript/no-unnecessary-type-assertion`, in `focus-if-requested.ts` —
  oxlint calls a cast from `object` redundant, but `tsc` requires it. It's also
  off in `vitest.config.ts`, which isn't an oxlint bug: with no root
  `tsconfig.json`, oxlint doesn't see `noUncheckedIndexedAccess` there. The
  rule's fixer also fights `no-unsafe-enum-comparison`: the `as number` one
  wants is the assertion the other deletes, so a fix at the comparison site
  doesn't survive `npm run fix`. Widen through a typed module constant instead.
- `typescript/no-unnecessary-type-conversion`, in `create-express-app.ts` — the
  `Boolean()` calls are a runtime guard on an unvalidated request body,
  redundant against the declared types and load-bearing against the wire.

`typescript/prefer-optional-chain` is left out because of oxlint bugs. It wants
`x == null || x.y` rewritten as `x?.y`, which lets a missing `x` through. Its
autofix is also unsafe, and `npm run fix` would apply it:
`a.p !== p || a.p.length === 0` becomes `a.p?.length === 0`. An inline disable
only protects the spots we already know about.
