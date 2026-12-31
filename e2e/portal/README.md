# Portal E2E Tests (stubbed device, CI)

End-to-end tests for the **portal binary** — the npx/Claude-Desktop bridge that
turns stdio MCP into HTTP calls to the Max device. Each test spawns
`npm/producer-pal-portal.js` as a real subprocess and speaks MCP to it over
stdio, the way a client does.

No Ableton Live and no network: the device end is a stub HTTP server the test
switches on and off.

## Running Tests

```bash
npm run build     # produces npm/producer-pal-portal.js
npm run e2e:portal
```

The suite fails with a clear message if the bundle isn't built. In CI it runs in
the chat-ui-and-portal e2e job after `npm run build:bundles`, so its results
join the other end-to-end suites in the CI summary.

## Test Files

- `tests/portal-toolset.test.ts` — `--tools` / `--disable-tools` /
  `--list-tools`: the header every request carries to the device, and the
  offline list the portal serves on its own.
- `tests/portal-settings.test.ts` — the setting env vars the Claude Desktop
  extension hands the portal, and the headers they become on the wire.
- `tests/portal-reconnect.test.ts` — a portal that came up before the device:
  the fallback list, then the `tools/list_changed` nudge once the device answers
  (and no nudge when it was there all along).
- `tests/portal-offline-manage.test.ts` — what the portal answers itself while
  the device is down: the setup guidance (by whether the remote script answers,
  and what is installed in the User Library) and `ppal-manage`
  `install-producer-pal` (the retired `install-remote-script` name too). The
  portal's HOME points at a temp folder so its User Library lookup is
  repeatable; finding one there works on macOS and Windows only.
- `tests/portal-add-producer-pal.test.ts` — `ppal-manage` `add-producer-pal`
  against the stub remote script, which starts the stub device on `/load`. It
  runs a copy of the portal with a stand-in `Producer_Pal.amxd` beside it.

- `tests/portal-update-producer-pal.test.ts` — `ppal-manage`
  `update-producer-pal` with the device up. The stub remote script plays Live:
  on `/replace-producer-pal` it makes the stub device report the portal's
  version. Covers the swap, already current, a device newer than the portal, a
  refused swap, a remote script without the route, a device that isn't running,
  and an update that comes while a tool call still waits on its connect. A
  second group covers a device older than the portal: the pre-2.5 connect hint,
  `install-producer-pal` and the retired `install-remote-script` answered by the
  portal (and forwarded for a same-version device). Those give the stub device
  `ppal-connect` and `ppal-manage`.

Unit tests in `src/portal/tests/` already cover how tool names and group aliases
resolve. These cover what only a real process can show: argv parsed by the
shipped bundle, and the result on the wire.

## The stub remote script

`stub-remote-script.ts` stands in for the Producer Pal remote script inside
Live. The portal finds it through `PPAL_REMOTE_SCRIPT_PORT` (`script.env`). It
answers `/ping` and any route a test gives it, and records what it was sent.
With `online: false` the port is reserved but nothing answers, like a Live with
no script.

## The stub device

`stub-device.ts` serves POST `/mcp` on a reserved port, so a test can decide
when the device becomes reachable — the offline→online transition is the point,
and no real Live can be switched on mid-test.

It records the requests it receives instead of acting on them, and answers
`tools/list` with a single marker tool. Narrowing a tool list by the
disabled-tools header is the device's job, tested on that side; what the portal
owes is the header itself.

Assertions stay at the level of tool **names**, so a debug build (which adds
parameters to some tool schemas) passes the same as a release build.
