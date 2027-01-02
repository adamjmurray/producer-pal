# Runtime Boundary: Filesystem & User-Content Features

Which runtime owns the filesystem, and how per-request settings and subagent
briefings are assembled. Part of the [Architecture](README.md) docs.

Two runtimes cooperate to serve every request. **V8** (the Max `v8` object,
`src/live-api-adapter/`) holds the Live API and has **no filesystem**. **Node
for Max** (`src/mcp-server/`) runs the Express/MCP service and **owns all
filesystem access** (`node:fs`). Shipped `src/**` also cannot shell out — the
lint config bans `child_process`.

The consequence for user-content and config features (global context, custom
system prompt, `~/.producer-pal` skills overrides, and the machine-global
preferences in `~/.producer-pal/settings.json`): **all filesystem reads and
writes are handled Node-side, and these features do not touch the Live API.**
From the outside it is one MCP/REST service — it does not matter which runtime
services which part of a request. So content that must reach an external MCP
client is **injected into the `ppal-connect` result Node-side** (the same append
seam the `WARNING:` relay uses; see
`helpers/global-context/global-context-inject.ts`), rather than built in a V8
tool handler that has no way to read the files. The webui, which also has no
filesystem, round-trips through Node REST routes (`config-markdown-route.ts` and
friends) for the same reason.

So the built-in skills blob is assembled **Node-side**: the override files are
only readable from Node, so `buildSkills` runs where the filesystem lives and
the result is injected into `ppal-connect`.

## The embedded remote script

The chat UI can install Live's Producer Pal remote script (`remote-script/`),
and the device is a frozen `.amxd` with no repo to copy from. So the Python
sources ride inside the MCP server bundle:
`config/rolldown-plugin-embed-remote-script.mjs` replaces
`src/mcp-server/rpc/remote-script/bundle/embedded-remote-script.ts` with the
files written out as literals, and stamps `version.py` with `package.json`'s
version so an installed copy reports what installed it. The checked-in module
reads the same files off disk, which is what tests and the dev installer use.

Installing is Node-side filesystem work like any other: `GET /remote-script`
reports where Live's User Library is (read from its browser database), what is
installed there, and what `/ping` says is running; `POST /remote-script/install`
writes the folder.

The install POSTs (here and under `/device-install`) write into the User
Library, so a browser request must name the server by `localhost` or an IP
address (`rejectRebindableOriginWrite`). A DNS name can be rebound to this
machine by another site, which makes its `Origin` and `Host` match; an IP
literal can't. A chat UI reached through a tunnel's DNS name can read the
Installation tab but not install. Content writes (memory, skills) keep the
looser same-origin rule, so a remote chat UI can still save them.

Every request also passes `rebindingGuard` first. Unless the Host is localhost,
an IP literal, or a known tunnel domain, only `/mcp` answers, and not to a
browser (`Origin` or `Sec-Fetch-Site`). Headers alone can't pass a GET: over
plain http a browser's same-origin GET carries neither. A one-word name or a
`.local`, `.lan`, `.home.arpa` or `.internal` name also passes, but only while
"Remote Control" is on: the local network decides how those resolve, so with it
off someone on the Wi-Fi could point one at 127.0.0.1. The guard reads the live
listening state (`network-access-state.ts`) per request. It allows tunnel names
the install gate refuses, so that gate stays.

The script updates separately from the device, so it drifts. Both the chat UI
header and `ppal-connect` flag it, using one rule (`remoteScriptAttention` in
`src/shared/version-check.ts`): **update** when the installed copy differs from
this build and isn't newer (`updateAvailable`), **restart** when Live runs a
different version than the installed one, in either direction (after an update
or a downgrade). Both use `!==` rather than `isNewerVersion`, which can't order
every pair of pre-release tags (`-beta` vs `-rc1`). Nothing is flagged when the
script isn't installed or another program answers on the port.

Two copies of one version are told apart by build ID, a hash of the script's
`.py` files (`bundle/remote-script-build.ts`, matched by `hot_reload.py`): a
different installed build is an **update**, and a different build running in
Live a **restart**. A dev copy installed with `--probe` never matches a device
build, so it is never offered an update.

- **Chat UI:** a `(script update)` or `(restart Live)` badge beside the version
  opens Settings → Installation. It reads `GET /remote-script` on load, on
  window focus, and when the MCP connection comes back (Live restarted). A later
  read that succeeds clears it; a failed read leaves it as it was. It also
  follows the tab's own reads.
- **`ppal-connect`:** `withRemoteScriptNotice`
  (`src/mcp-server/helpers/connect/remote-script-notice-inject.ts`) appends a
  `remoteScript:` line after the portal line: not installed, behind this build,
  installed but not running, needing a Live restart, or just the running
  version. It points at `ppal-manage` to install when the caller has it, else at
  the Chat UI. Small-model mode doesn't manage versions, so a copy that is only
  behind, or a Live running another copy, reads as the plain running line there.
  It shares the skills' `/ping` for the connect (`connect-ping.ts`), reads the
  installed version off disk, and gives up after 1.5 s. A status that fails or
  times out adds no line.

## The device install

The portal (plain Node) can copy the bundled `Producer_Pal.amxd` into the User
Library's `Presets/MIDI Effects/Max MIDI Effect/`, the folder the remote
script's `mfl-device` lookup and the docs use. The code is `src/portal/setup/`:
`deviceFileStatus` compares the installed file with the bundled one (by the
`const VERSION = "x.y.z"` line a frozen device contains, else by bytes), and
`installDevice` copies to a temp file and renames, so a failed write keeps the
old device. A device that's newer, or can't be placed by version, is skipped
unless `force` is set. Other `Producer_Pal*.amxd` copies in the library are
reported and never deleted, because a second copy makes adding the device to a
Set ambiguous.

Both install paths share `rpc/remote-script/user-library/`: its
`user-library-fs.ts` holds every fs call on a User Library path (the CodeQL rule
in its header), and `user-library-folder.ts` validates the folder. A failure
after something changed comes back as a `failed` result that says what changed,
not a throw.

### The device installs itself

The loaded device can copy itself into the User Library too
(`src/mcp-server/rpc/device-install/`). Only the device's patcher knows its own
file, so V8 reads `patcher.filepath` (Max's `Volume:/path` form) and sends it to
Node over the `device.report` route (`reportDevice` in `live-api-adapter.ts`).
Node asks for it when it starts, through the `reportDevice` message on the
`config` outlet, since V8 is up long before Node is. `maxPathToPosix` turns it
into an OS path.

Only a **frozen** device can be copied (bytes 32–35 are `mx@c`); the development
device depends on the files beside it. `GET /device-install` and
`POST /device-install/install` serve the chat UI's Installation tab, the same
way `/remote-script` does. The install is `installDevice` from the portal, with
`force` needed for a newer or unorderable copy.
`POST /device-install/plugin-host` installs only the companion devices (plug-in
wrappers, MPE adapter), which a development device can do.

The device shows a "Finish installation…" notice (in the update notice's spot,
no `×`) when `installIncomplete` says so: the User Library has no copy of a
frozen device or an older one, its remote script is missing or behind this
build, or a companion device is missing or differs from this build (not counted
when the copy is newer or can't be ordered: that User Library may belong to
another build). `syncDeviceInstallNotice` is the one place that decides. The
notice also needs the global setting `warnIfInstallIncomplete` (default on, set
from the Installation tab) and no update notice: it asks `getUpdate()`, which
already folds in the update check setting and its dismissal. Node sends
`config installNotice 1|0` (`tab-main` routes it), and re-sends it whenever an
input changes: the device reports its path, an install, a remote script install,
the update notice's dismissal or check being turned off, the warning setting,
and the update check finishing at startup. Turning update checks on pushes
nothing, as for the update notice itself.

A Set keeps pointing at the file its device was loaded from, so a device from
Downloads stays pinned there. `POST /device-install/swap` replaces it with the
User Library copy through the remote script's `/replace-producer-pal`, the route
the portal's update uses (`requestWithBrowserRetry`, `mayHaveSwapped`). Both
send the device's own Live path and name, read fresh from V8 (`askHostDevice`;
the portal reads it off the device's `GET /status`), so a renamed device is
found; without them the script looks for one named Producer_Pal. The server
refuses first, with a 409 and a plain reason (`device-swap-check.ts`): no copy,
an older copy, already running from the copy, or no new-enough remote script.
`GET /device-install` carries the same check as `swap`. It is polled every few
seconds during a swap, so the device files (~10 MB each) are read once and
recalled while their size, modified time and identity are unchanged
(`device-file-facts.ts`); an install here drops what it wrote.

Live unloads the old device inside the swap, so the server that sent the request
usually dies before the remote script answers. A dropped connection is therefore
the expected success, and no state may outlive the request. The chat UI
(`use-device-swap.ts`) treats a dropped POST as "swapping" and polls
`GET /device-install` until a device answers with `inUserLibrary: true` (the
running file is the User Library file, compared by real path), giving up after
45 s. It relies on the new device serving the same port; the port is a device
parameter, so a changed one may not carry over. The Set still points at the old
file until the user saves it.

## Warnings ride inside the response JSON

V8 puts a request's warnings in a `warnings?: string[]` field on the response
object, the same way `errorCode` travels. Node's `handleLiveApiResult` pulls it
off, collapses repeats and appends `WARNING:` content items. Nothing follows the
terminator on the wire: `END_OF_CHUNKS` is only there to tell an empty payload
from no payload, which a bare `join("")` would report as the same vague
`JSON.parse` failure. The flattening to text items is for every transport, since
MCP results have no warnings field and the model reads only `content`.

## Audio files ride the same way, as paths

V8 can't open a clip's source file, so `ppal-read-clip`'s `sample-audio` takes
two steps. V8 asks the `sampleAudio.check` Node route which files can be sent,
and writes the answer on each clip's entry. It then lists the files in
`audioFiles?: string[]` on the response object. Node's `callLiveApi` takes that
field off and appends one `audio` content block per file, in entry order
(`src/mcp-server/rpc/audio-files/attach-sample-audio.ts`). Uncompressed AIFF is
repackaged as WAV there.

Ableton's encrypted AIFF and a file Live has locked take a temp file, since only
Live can read them. The check's answer names a WAV in Node's temp folder, V8 has
Live and Max write it and lists it in place of the source, and Node deletes it
once read. See
[encrypted-aiff-sample-audio.md](../tools/encrypted-aiff-sample-audio.md). FLAC
goes the same way, decoded by Max alone.

## Per-request assembly

These settings vary per caller rather than per device. Each rides an HTTP
header, and each falls back to the global config when absent, so clients that
send nothing are unaffected:

- `SMALL_MODEL_MODE_HEADER` (`src/shared/config.ts`) — shrinks tool schemas and
  selects the `basic` skills driver.
- `DISABLED_TOOLS_HEADER` (`src/shared/config.ts`) — a comma-separated
  **subtraction** from `config.tools`. It withholds those tools from
  registration _and_ drops the skills fragments that teach them
  (`src/skills/fragment-tool-gates.ts`), so a caller never pays for guidance
  about a tool it can't call.
- `SAMPLE_AUDIO_HEADER` (`src/shared/config.ts`) — offers `ppal-read-clip`'s
  `sample-audio`. `POST /mcp` and `GET /subagent-briefing` only; the chat UI
  always sends `false`.
- `NOTATION_HEADER` (`src/shared/notation.ts`, next to the `isNotation` guard it
  validates against — `config.ts` stays import-free because the webui compiles
  it under a tsconfig that rejects `.ts` import paths) — selects the notation
  variant of the skills and the notation-keyed param descriptions.

Every HTTP surface that serves tools resolves them through one
`resolveRequestProfile` (`src/mcp-server/helpers/http/request-profile.ts`):
`POST /mcp`, which builds a fresh `createMcpServer` per request, plus the REST
tool endpoints and `GET /subagent-briefing`. Sharing the resolver is the point —
REST once shipped reading only the toolset header, which left an Agent Skill no
way to pick a notation except a device-wide `POST /config`.

The subtraction shape is what the webui can actually send: its `enabledTools` is
a sparse map (absent = enabled), and the header must be set when the transport
is built — before `listTools` could reveal the catalog a whitelist would need.
Together these are what lets one server serve a full-strength orchestrator and
several narrowly-scoped subagent workers concurrently.

## Tool timeouts

How long a call may run is a fact about the computer, so it lives in
`~/.producer-pal/settings.json`, not in the Live Set. `loadToolTimeouts`
(`src/mcp-server/helpers/request-overrides/tool-timeouts.ts`) reads it once,
when the server starts. Both values are capped at `MAX_TIMEOUT_MS` (120 s):

- `mcpTimeoutSeconds` (default 58) — MCP clients. Many give up after 60 s, and
  then the partial results are lost, so a higher value warns in the Max console.
- `builtInTimeoutSeconds` (default 120) — our own clients and REST. They wait
  `CLIENT_TOOL_TIMEOUT_MS`, which must stay above the cap.

The chat UI, voice and evals use `/mcp` like everyone else, so they mark
themselves with `BUILT_IN_CLIENT_HEADER` (`src/shared/config.ts`). The portal
must not send it: the app behind the portal has its own limit.

Requests to the remote script have no limit of their own: V8 waits for the time
its call has left and sends that, less a margin, as the request's expiry. Only
reads that send no expiry have a fixed limit in Node
(`REMOTE_SCRIPT_HTTP_TIMEOUT_MS`).

## Portal version

The portal and the device are updated separately, so they drift. The portal
sends its own version on every request in `PORTAL_VERSION_HEADER`
(`src/shared/config.ts`). It has to be a header: the server is stateless, so MCP
`clientInfo` from `initialize` is gone by the time a tool is called. V8 can't
see headers, so `withPortalVersion`
(`src/mcp-server/helpers/connect/portal-version-inject.ts`) appends a
`portalVersion: <version>` block to the `ppal-connect` result. When the versions
differ the block adds one sentence saying which side is older and to update it.
A caller with no header (chat UI, direct HTTP clients) gets no block.

## What the portal carries

The portal is plain Node with no repo beside it, so anything it installs has to
ship with it. It bundles rather than downloads, so installing works offline and
always matches the portal's version:

- **The remote script** is embedded in the bundle by `embedRemoteScript()`, the
  same plugin the device bundle uses. The portal never reads `remote-script/`
  from disk.
- **The companion devices** (the two plug-in host wrappers and the MPE adapter,
  ~350-410 KB `.amxd` files) are embedded as base64 by `embedPluginHost()`.
- **The frozen device** (`Producer_Pal.amxd`, ~10 MB) is a plain file next to
  `producer-pal-portal.js`, in the npm package and in the mcpb. It is not
  embedded: base64 in the bundle would be parsed on every start for a feature
  used about once, and the device's own bundle must never be able to reach it,
  or the .amxd would contain itself. `findBundledDevice()`
  (`src/portal/setup/bundled-device.ts`) locates it and returns null when none
  shipped.

Only `npm run release:mcpb` puts the device there, because it exists only after
the freeze. Every other build (dev, CI, e2e) removes any copy and runs in "no
device bundled" mode. See `dev/process/releasing.md`.

Notation is the one axis that crosses the runtime boundary. The other two are
settled entirely Node-side, but notation also decides how V8 parses and formats
clip notes (`ToolContext.notation`), and V8 holds it as a session global with no
per-request setter. So `withDefaultOverrides`
(`src/mcp-server/helpers/request-overrides/`) wraps `callLiveApi` and puts the
resolved value in the same `RequestOverrides` blob as
`timeoutMs`/`compactOutput` — V8's `buildRequestContext` spreads it onto the
per-request `ToolContext`. That keeps the notation a caller is _taught_
identical to the one it is _answered in_; without it a stark worker would hand
stark note strings to a bar|beat parser.

## Subagent briefings

A spawned subagent worker does not call `ppal-connect`. `GET /subagent-briefing`
(`src/mcp-server/routes/subagent-briefing-route.ts`) assembles what that call
would have taught it — the Live Set overview, the skills its toolset needs, and
the project/global context blocks — and the webui appends the result to the
worker's **system instruction** at spawn
(`webui/src/chat/sdk/subagent/subagent-briefing.ts`).

The endpoint reads the caller's profile off the **same headers** above, so a
briefing describes exactly the toolset and notation the worker's own tool calls
will run under; one builder (`perRequestHeaders`) emits them for both.

Every spawn fetches its own briefing, even in a parallel fan-out where all the
profiles are identical. Do not collapse those into one cached fetch: the
briefing embeds a Live Set overview, and workers change the Live Set, so a later
worker would be briefed on a Set that no longer exists.

It also requires a fourth, `x-producer-pal-briefing`. It is the only read
endpoint that dispatches a Live API call, and the origin gate alone can't cover
it: Origin-less requests pass (non-browser clients need that), and a browser
sends no Origin for `<img>` or `<script>` — which also can't set a header.

Two things move the blob out of message history and into the system prompt:

- **Cost.** A worker is a fresh conversation with no history to amortize a
  cached blob against, so the connect result is written at full price every
  spawn — plus an entire inference round spent making the call. The system
  prompt is the only part of a worker's request that repeats byte-for-byte
  across spawns of the same profile, which is what makes a cache hit possible at
  all.
- **Framing.** The connect response ends with a next step written for someone
  talking to a user ("report the connection status … then wait for their
  instructions"). A briefing replaces it with the subagent framing, and drops
  the memory index (a briefed worker has no `ppal-context` to load a body with)
  and the `"conversation-only"` skills fragments — the **audience** axis in
  `src/skills/fragment-tool-gates.ts`, which exists for guidance no toolset
  could ever have decided was unnecessary.

Every failure path — server down, Live unreachable (the route answers 502),
malformed body — resolves to no briefing, and the worker keeps `ppal-connect`
and bootstraps itself the old way. A worker with neither is blind.
`ppal-context` is not handed back with it: workers never get that one, briefed
or not, so a parallel fan-out can't race on the user's context store.
