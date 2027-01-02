# Testing

## What counts as a test file

A file is a test file if its name ends with `*.test.ts`, `*.test.tsx`,
`*.spec.ts`, `*.spec.tsx`, `*-test-cases.ts`, `*-test-helpers.ts`, or
`*-test-helpers.tsx`, or if it lives under a `test/`, `tests/`, `test-cases/`,
or `test-utils/` directory.

`*.test.*` is a vitest suite; `*.spec.*` is a Playwright suite (`e2e/` only).
The split matters because vitest's lint rules misfire on a Playwright spec.

**That list is the whole vocabulary — don't invent another category.** A
fixture, mock, or case table has to use one of those names. A suffix that only
one config recognizes reads as a test there and as source everywhere else, which
is exactly how these definitions came apart before. `*-test-fixtures.ts`,
`*-mock-helpers.ts`, and the singular `*-test-case.ts` are retired and rejected
by a meta test.

The definition lives in `src/test/helpers/test-file-classification.ts`.
`.oxlintrc.json`, `config/.jscpd*.json`, `vitest.config.ts`, and this section
are held in step with it by `src/test/meta/test-file-classification.test.ts`.
Change the module first, then let that test tell you which configs fell out of
step.

### What the classification controls

- **Line limits**: whole test suites (`*.test.*`, `*.spec.*`, `*-test-cases.ts`)
  get 650 lines per file and 630 per function. Test helpers and fixtures use the
  standard 375 / 115.
- **Duplication**: `src/`, `webui/`, `scripts/`, and `evals/` scan tests
  separately at a looser threshold (`config/.jscpd-tests.json`). `e2e/` doesn't
  split — most of its files are tests, so `config/.jscpd-e2e.json` covers the
  whole tree at one threshold. Markdown is out of scope for all of them:
  `config/.jscpd-docs.json` scans the repo's prose in one pass, so a doc is
  measured once and never against a code threshold.
- **Coverage**: test files are excluded.
- **Suppression budgets**: counted against the `…Tests` tree in
  `src/test/lint-suppression-limits.test.ts`, so no test file goes unbudgeted.
- **Layering**: test files are exempt from the `src/` layering contract, which
  only governs the shipped dependency graph.

## Node version

**Run tests on Node 24**, the version in `.nvmrc` and CI. `package.json` allows
newer versions, but on Node 26 tests can fail at random through no fault of the
code.

V8 in Node 26.10 (14.6.202.34) sometimes miscompiles a hot loop and gives a
wrong number, with no error. It was found in `hitsAt()`
(`evals/scenarios/defs/workflow/mixing/within-bar/within-bar-takes.ts`), where
`loud ? 10 ** (LOUD_DB / 20) : 1` acted as if `loud` were false. Running the
same math in fresh processes on Windows, 11% came out wrong on Node 26.10, and
none of 1,764 on Node 24.22. It stops with any one of `--no-maglev`,
`--no-turbofan`, `--no-concurrent-recompilation` or `--no-use-osr`, so if a math
test fails only now and then on a newer Node, try one of those before changing
the test.

## Assertions

Assert the whole result with `toStrictEqual`. Both `toEqual` and `toMatchObject`
are lint errors: the first treats a missing key as `undefined`, the second
ignores every field the expectation leaves out, so a result that grows a field
keeps passing.

Where a partial match is genuinely what you mean — a hook's whole return when
the test is about two of its keys, a big nested tree with its own tests — say so
with `expect.objectContaining()`. For a value that can't be a literal (a
generated uuid, wall-clock time, an encrypted blob) use a matcher for that field
and keep the rest exact. When the defaults get repetitive, build the expected
shape in a helper.

## Live API tests

Vitest, with tests colocated with source. The mock `LiveAPI` class is
`src/test/mocks/mock-live-api.ts`; use the mock registry
(`src/test/mocks/mock-registry.ts`):

- `registerMockObject(id, { path, type, properties, methods })` returns a mock
  with instance-level `get`/`set`/`call` spies. Assert on it directly:
  `expect(track.set).toHaveBeenCalledWith(...)`.
- Registering the same id twice re-describes that object **in place**, so
  anything already holding it reads the new state — the way a held LiveAPI does
  in Live. Registering a _different_ id at the same path is a different object
  arriving there, and holders of the old one keep the old one.
- `mockNonExistentObjects()` makes unregistered IDs non-existent, for invalid-ID
  tests. `simulateMockDeletes()` makes `delete_*` calls really remove the
  target, leaving holders half-stale: cleared path, but the id still lying.
  `deleteMockObject(id)` does the same for a fixture whose own `call`
  implementation destroys something — an arrangement create clears the range it
  writes to, and that never reaches a `delete_*`.
- Creating, duplicating and deleting shift later siblings' paths, and each
  created object gets its own id. To make a created object _be_ a particular
  mock, register it with `registerPendingMockObject()` instead of
  `registerMockObject()`: a registered object is already there, so the insert
  moves it. `simulateMockMoves()` makes `move_device` move its device, as
  `simulateMockDeletes()` does for deletes. See `dev/live-api/object-reuse.md`.
- `getMockWrites()` / `clearMockWrites()` (`mocks/registry/mock-write-log.ts`)
  read the ordered log of every `set` and `call` on any LiveAPI object,
  registered or not, with its id, path, name and args. Use it for "this wrote
  nothing" assertions. It includes read-only calls like `get_version_string`.
- Domain helpers like `setupTrackMock()` wrap `registerMockObject()` for common
  object graphs.

What the mock does and doesn't model about a held object going stale is in
`dev/live-api/object-reuse.md`.

## Write-tool conformance

`src/tools/shared/tests/write-conformance/` runs every write tool through the
same cases from `dev/PRINCIPLES.md` (entries in order, a target named twice, a
bad entry among good ones, a failure partway, a refusal that writes nothing,
...). Each tool has a small adapter that builds its targets. A case that can't
apply to a tool is listed under `na` in its adapter, with why.

## MCP server tests

`test-setup.ts` installs the `max-api` mock from `src/test/mocks/mock-max.ts`,
which answers every tool call with a bare success. Don't build your own
`Max.outlet` — use:

- `setMcpResponse(payload)` to answer with a specific MCP response body.
- `neverRespondToMcp()` to accept the request and never reply, so the adapter's
  timeout path fires.
- `mcpRequests` / `lastMcpContext()` to read what reached V8 — the seam
  per-request overrides (notation, `compactOutput`, `timeoutMs`) travel through.

`beforeEach` resets all of it, including `Max.outlet` itself, so a test that
does need to replace the outlet outright doesn't leak into the next one.

## Webui tests

Colocated with the source, using vitest + @testing-library/preact
(`ChatHeader.tsx` → `ChatHeader.test.tsx`).

**Mock the transport in any test that mounts a component which fetches.** Under
happy-dom the page origin is `http://localhost:3000`, so an unmocked same-origin
`fetch` hits the real network and fails with `ECONNREFUSED`. These leaks are
invisible in plain `npm test` — the process exits before slow polls fire — and
only show up under `npm run check`.

The helpers are in
`webui/src/hooks/context/tests/doc-transport-test-helpers.ts`:
`installJsonFetchMock(body)` when the test doesn't care about the traffic,
`installFetchMock()` when it does.

**A stub that answers a save must echo back what the save wrote.** The autosave
baseline adopts the server's echo, so a stub returning fixed content leaves the
draft dirty and the editor flushes it on unmount — after the test ended and the
real `fetch` is back.

Tests rendering the real `<App>` must mock `use-system-prompt` and
`ContextTabs`, because the `use-doc.ts` hooks fetch on mount and again on a 5s
poll. Reuse the shared payloads in
`webui/src/components/tests/App-context-mocks.tsx`.

**Import order is load-bearing wherever a `vi.mock` factory closes over an
imported helper.** `vi.mock` hoists above the imports, so the component under
test has to be imported _after_ the helper its factory calls. Sorting the
imports alphabetically moves it ahead and the factory runs against an
uninitialized binding. Eight suites depend on this — it's why oxfmt's
`sortImports` is off and `source.organizeImports` is `"never"` in
`.vscode/settings.json`.

That failure reads as success: the suite dies while collecting, so vitest
reports `0 failed` and a total quietly short by the tests that never registered.

The stubbed Playwright suite is `npm run ui:test` (no Ableton or API keys
needed; it also builds a gen-UI variant of the UI for the `gen/` specs);
`npm run check` doesn't include it, so run it yourself after touching
`webui/**`.

## Coverage

Function coverage is enforced at 100%. `npm run check` prints totals only — the
per-file breakdown is in `coverage/coverage-summary.txt`.

For a genuinely untestable function (IDB error callbacks, exhaustive `never`
branches, no-op stubs, inline JSX callbacks in root components), use
`/* v8 ignore start -- reason */` … `/* v8 ignore stop */`. Use `start`/`stop`
rather than `next`, which only excludes line and branch coverage, not function
coverage. The `-- reason` is required on `start` and `next` (a test enforces
it), not on `stop`. Per-tree counts are ratcheted in
`src/test/lint-suppression-limits.test.ts` — raising a limit needs user
approval, and a new exclusion needs human and AI agreement that the function
can't reasonably be tested.

## Comment volume

`npm run comment:stats` counts comment lines, code lines, and the longest
comment block per tree, and names the worst files (`--all` lists every file).
The license header and lint directives don't count.

`src/test/comment-limits.test.ts` caps two numbers, neither of which moves when
files are split, merged or renamed:

- **Comment density** per tree — comment lines per code line. Each cap is a
  fixed ceiling with some headroom, not a ratchet: don't lower it when density
  falls. Raising one needs user approval. Comment quality is judged in review
  (the `comment-cleanup` skill), not by this number.
- **Block length** — no comment block over `MAX_BLOCK_LINES` (25), repo-wide.
  Files that were already over it are listed in `LONG_BLOCK_ALLOWANCES`, each at
  its exact longest block. That list only shrinks: shortening or moving a block
  means updating its entry in the same commit, and new long blocks don't get an
  entry.

The caps live in `src/test/helpers/comment-limits.ts`, and `--markdown` prints
them beside the current numbers.

## Module names

`src/test/meta/naming/module-name-limits.test.ts` ratchets how many non-test
modules per tree end in a nothing word (`helpers`, `utils`, `misc`, `common`,
`support`). The caps live in `src/test/helpers/naming/module-name-limits.ts` and
must match the current count exactly, so renaming a file means lowering the cap
in the same commit. Test support files (`-test-helpers.ts`) don't count.

`src/test/meta/naming/main-export-limits.test.ts` ratchets the same way over
modules whose exported functions and classes share no word with the filename;
its caps live in `src/test/helpers/naming/main-export-limits.ts`. A module that
exports neither (a constants table, a `.def.ts`, scenario data) has no main
export and isn't counted.

That rule is weaker than "the first exported function is the main one, named
after the file": any export sharing any word counts, matched by prefix so
`parse`/`parser` counts too. Checked literally, the convention flags most of the
repo — modules named for a subject with several peer exports, and noun/verb
pairs — so a strict ratchet would push renames onto correctly named files.

## Auditing coverage

Don't audit by grepping for a name: a table-driven test registers its cases
through `it.each`, so the name never appears as a literal and the grep reports a
gap that isn't there. Read the suite, or grep for the helper that builds the
table.

Green after a mock-semantics change doesn't prove a test still means what its
author intended. Read the affected tests instead of keeping whatever stayed
green.

## Remote script (Python) tests

`remote-script/tests/` holds `unittest` tests for the Python routes, run by
`npm run remote-script:test` (part of `npm run check`). They need neither Live
nor the Live API: the tests use fake Live objects. A new route gets a test
there; a route that changes the Set also gets an entry in
`src/mcp-server/rpc/remote-script/tests/forwarded/remote-script-write-expiry.test.ts`.

## Plug-in wrapper tests

`scripts/live-api/plugin-host/tests/` runs `wrapper.js` as text in a `vm`
context against stand-in Max objects (`loadWrapper`). Its Tasks never fire and
its `Date` is its own, so vitest's fake timers don't reach it: a test calls a
Task's `fn` and moves the clock by hand. `baked/` covers a generated device
(`BAKED` set), with a fake `XMLHttpRequest` and Live API (`baked-rig.ts`).

`wrapper.js` is outside the coverage gate. `npm run test:wrapper-coverage`
reports it (text, and HTML in `coverage/wrapper/`); it works because the rig
runs the script under its real file name.

## E2E

`e2e/mcp/` drives a real Ableton Live; see `e2e/mcp/README.md`. Always ask
before running these, and always run a single file — the full suite takes well
over an hour. `ABLETON_APP` picks the Live bundle to open Sets with, for testing
a version installed side-by-side.

Under `once`, `setupMcpTestContext` resets the config in its `beforeAll` as well
as the per-test `beforeEach`, so a `beforeAll` of your own can call tools and
still get JSON. Don't add a `resetConfig()` of your own for that.

`e2e/portal/` drives the built portal binary against a stub device, so it needs
neither Live nor a network — just `npm run build` first. See
`e2e/portal/README.md`.
