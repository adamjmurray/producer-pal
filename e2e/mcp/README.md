# MCP Protocol E2E Tests

End-to-end tests that verify Producer Pal tools via the MCP protocol.

## Prerequisites

1. **Build the project**: `npm run build:debug`
2. **Ableton Live installed** (the tests will open it automatically)
3. **macOS: Accessibility permission** (System Settings → Privacy & Security →
   Accessibility) for the app responsible for the process — the terminal or
   editor you run the tests from, plus AEServer when macOS cannot pin one down.
   An entry already switched on can go stale; toggle it off and back on to
   re-record it. Without the grant the harness cannot click the dialogs that
   block a Set swap, and every open fails. Windows needs no setup: the harness
   uses UI Automation.

## Running Tests

```bash
# Run MCP e2e tests
npm run e2e:mcp

# Run in watch mode
npm run e2e:mcp:watch
```

### Install check

Before any test runs, the suite checks what Live will load, and stops with the
command to fix anything that's off:

- the device is a debug build (`npm run build:debug`); it doesn't check the
  build is current
- the User Library's remote script is the plain copy from this checkout
  (`npm run install:remote-script`), and a running Live loaded that copy (else
  restart Live). The dev copy with `/probe` and `/reload` is refused: a model
  that runs `install-producer-pal` overwrites it with the plain copy, and every
  later connect then says to restart Live. A Live that is running but doesn't
  answer fails too: select Producer Pal as a control surface, or quit Live
- the companion devices (plug-in wrappers, MPE adapter) match
  (`npm run install:plugin-host`)

A version number can't catch this: two branches can share one. To test a
different build on purpose, set `E2E_INSTALL_CHECK=false`. It's skipped when
`MCP_URL` names another machine.

### Before a full run: restart Live

Quit Live completely and reopen it (or leave it closed — the tests open it)
before running the whole suite. Every Set load leaves about 0.8 MB on Live's V8
heap that is never freed, and a full run loads a Set about 2,000 times. On a
Live that has already been through a run, that ends in a V8 out-of-memory crash
part-way through. See
[performance.md](../../dev/live-api/performance.md#v8-heap-grows-per-set-load).

On Windows an Analog in the test Set made Live grow about 10 MB per load, and a
full run crashed Live even from a fresh start. It was swapped for a Drift, which
leaves about 3 MB per load. A full run still crashes Live about once; the
harness relaunches it and carries on, with a retry on the test it hit. See
[performance.md](../../dev/live-api/performance.md#lives-own-memory-per-set-load-windows).

Quit every other Live too. A second Live (another version, say) holds the MCP
port, so the tests talk to the wrong one and every test times out.

A single file doesn't need a restart.

### Measuring the leak

```bash
E2E_MEASURE_HEAP=true npm run e2e:mcp
```

Records Live's V8 heap after each test, then prints how much it grew per Set
load and which files grew it more than that. Every reading is kept in
`test-reports/live-heap/`, one file per run. macOS only.

Go by files, not single tests: garbage V8 hasn't collected yet moves the heap by
about 5 MB either way. Run a suspicious file by itself to confirm it.

### Code execution tests

The `clip/ppal-code-exec.test.ts` suite exercises the sandboxed `code`
parameter, which only works against a build made with `ENABLE_CODE_EXEC=true`.
Plain `build:debug` does NOT set it — the param has no runtime gate, so leaving
it on would put a param no release build ships in front of every model in every
eval and e2e run. Build and test with it explicitly:

```bash
ENABLE_CODE_EXEC=true npm run build:debug
ENABLE_CODE_EXEC=true npm run e2e:mcp
```

The suite skips itself when the variable is absent from the test environment.

### Remote script tests

Suites that use the Producer Pal remote script (browser loads, presets,
envelopes, undo, `ppal-manage`) need it installed and selected as a control
surface — see [remote-script/README.md](../../remote-script/README.md). They run
by default, and a script that doesn't answer `/ping` fails them rather than
skipping them. On a machine without the script, skip them explicitly:

```bash
E2E_REMOTE_SCRIPT=false npm run e2e:mcp
```

`POST /config { "remoteScriptEnabled": false }` makes a running script look
uninstalled (a test switch, on any build; `resetConfig()` turns it back on).
`control/ppal-remote-script-switch` covers it.

`POST /config { "remoteScriptMinVersion": "99.0.0" }` makes a running script
look out of date (`null` clears it, and so does `resetConfig()`).
`control/ppal-remote-script-min-version` covers it.
`device/create/ppal-create-device-manage-wording` uses both with small-model
mode to check a refusal names `ppal-manage` only for a caller that has it.

### The direct Live API tool is off during e2e

`ppal-live-api` is **not** available to an e2e test unless the test asks for it.
`resetConfig()` posts `tools: [...TOOL_NAMES]`, which is the standard tools only
— so every `beforeEach` drops it, on a debug build too. A test that needs it
re-enables it per test:

```ts
beforeEach(async () => {
  await setConfig({ liveApiEnabled: true });
});
```

That one flag is enough: turning it on also puts the name back in the `tools`
whitelist. See `control/ppal-live-api.test.ts`.

Two of the three e2e Sets also have the device's own Setup-tab toggle saved off,
which is why the flag is needed and not just assumed. A debug build
(`ENABLE_LIVE_API=true`) forces it on and ignores the device's `false`, but
`POST /config` stays authoritative in both directions even then — that asymmetry
is what lets a test exercise the disabled state.

The flip side: after any e2e run the server is left with the tool whitelisted
out, so a later `ppal-client` call gets "Tool ppal-live-api not found" until you
POST `liveApiEnabled: true` back (or rebuild).

## How It Works

Tests automatically:

1. Open a Live Set from `e2e/live-sets/` in Ableton Live
2. Click away the dialogs that block the swap — "Save changes before closing?"
   and, after a crash, "recover your work?" (AppleScript on macOS, UI Automation
   on Windows)
3. Wait for the running MCP server to go away and the new Set's to answer
4. Run the test suite

Step 3 is why the wait is a restart rather than a ping. Live keeps the outgoing
Set serving until the swap really happens, so a server answering proves nothing
on its own — a test would run against the Set it was replacing.

## Test Live Sets

The Sets live in `e2e/live-sets/`, each with a spec in `e2e/live-sets/specs/`
listing everything in it. Those specs are the reference for writing assertions.
The table lists the ones the MCP suites open; `arrangement-sections` is used by
the evals.

| Set                      | Covers                                                    |
| ------------------------ | --------------------------------------------------------- |
| `e2e-test-set`           | everything else; the default                              |
| `racks-test`             | nested racks, macro-mapped params, rack return chains     |
| `arrangement-clip-tests` | arrangement clip edits                                    |
| `tracks-test`            | frozen tracks, nested groups                              |
| `tracks-test-twin`       | a second Set sharing `tracks-test`'s project folder       |
| `ppal-drum-pad`          | the Producer Pal device inside a drum pad                 |
| `live-13-test`           | Live 13 only: step sequencer, envelope clips, fixed racks |

`e2e/live-sets/presets/` holds a rack preset with the Producer Pal device in it.
See `specs/ppal-drum-pad-spec.md` for how a test loads it.

`e2e-test-set` has 12 tracks (t0-t11) and 2 return tracks: 4 MIDI music tracks,
2 audio, an FX bus, a Racks track, an empty track, a group parent and its child,
and the track holding the Producer Pal device. 8 scenes, 108 BPM, A minor.

`setupMcpTestContext()` opens `e2e-test-set`. Pass `liveSetPath` for another,
using the constant `e2e/mcp/e2e-test-set.ts` exports for it:

```ts
const ctx = setupMcpTestContext({ once: true, liveSetPath: RACKS_TEST_PATH });
```

## Custom MCP URL

Set the `MCP_URL` environment variable to use a different server:

```bash
MCP_URL=http://192.168.1.100:3350/mcp npm run e2e:mcp
```

That machine's device needs **Remote Control** on.

A server on another machine refuses the remote script switches, so
`resetConfig()` skips them there.

## Testing another Live version

`ABLETON_APP` names the app bundle the tests open Sets with, so a Live installed
side-by-side can be tested without changing anything else. It defaults to
`Ableton Live 12 Suite`. On Windows it finds that name's .exe under
`C:\ProgramData\Ableton\`, or takes a full .exe path. The harness launches the
.exe directly, because `.als` files may open in another installed Live.

Pass the **full bundle path**. `open -a` resolves the default install by name,
but has been seen to reject a side-by-side one — `"Ableton Live 12 Suite 12.3"`
fails with "Unable to find application named" even though the app is there:

```bash
ABLETON_APP="/Applications/Ableton Live 12 Suite 12.3.app" \
  npm run e2e:mcp -- track/take-lanes/ppal-take-lanes
```

A suite that opens a Live 13 Set skips itself on Live 12:
`describe.skipIf(!LIVE_13_OR_NEWER)` from `e2e/mcp/e2e-test-set.ts`, with
`setupMcpTestContext` called inside the `describe` so no hook opens the Set. It
reads the version from the app bundle `ABLETON_APP` names.

Tests of what Live 12.3 lacks skip on it with `it.skipIf(LIVE_12_3)` from the
same file. Live renamed some device params after 12.3, so a test that sends or
expects one gets its name from `paramName()` in
`device/helpers/param-name-test-helpers.ts`.

A Set opens only in the Live that saved it or a newer one. Point an older Live
at a Set a newer one saved and Live puts up a modal instead of opening it — the
harness dismisses that and fails with Live's own message, naming the version the
Set needs. Rebuild the Set in the oldest supported Live to fix it; Live cannot
save a Set back to an older version.

## Directory Structure

Tests are organized by resource type, mirroring `src/tools/`:

```
e2e/mcp/
├── mcp-test-helpers.ts    # Shared test utilities
├── clip/                  # Clip tools (create, read, update, transform)
├── control/               # Playback, select, and the Direct Live API tool
├── device/                # Device tools (create, read, update)
├── live-set/              # Live Set tools (read, update)
├── operations/            # delete, duplicate, and the result shape every write tool shares
├── scene/                 # Scene tools (create, read, update)
├── track/                 # Track tools (create, read, update)
└── workflow/              # Workflow tools (connect, context, library, request handling)
```

## Adding New Tests

1. Create a new file in the appropriate subdirectory (e.g.,
   `track/ppal-delete-track.test.ts`)
2. Import helpers from `../mcp-test-helpers`
3. Use `setupMcpTestContext()` for tests that modify state
4. Use `setupMcpTestContext({ once: true })` for read-only tests (faster)

## Adding a warning to a tool breaks tests that never mention it

`parseToolResult()` throws on any unexpected `WARNING:` block, so a suite fails
in its own setup — before its first assertion — if a helper call starts warning.
That is how one new warning took out 73 tests across six suites at once.

When you add or broaden a warning, grep e2e for calls that would now trigger it.
Either stop triggering it (use the replacement param) or switch that call to
`parseToolResultWithWarnings()` and assert the warning.

Deprecated and alias params warn on every call, so setup code should always use
the current param.

`operations/warning-inventory.test.ts` lists every warning that survives, and
the calls that must raise none — add or remove one there too.
