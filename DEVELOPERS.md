# Producer Pal Development Guide

This is the technical guide: building from source, development scripts, the
code-quality checks, and testing and debugging workflows.

For how contributions work — ways to get involved, the stable-core policy, how
to approach the strict checks pragmatically, and which branch to base your work
on — see [CONTRIBUTING.md](./CONTRIBUTING.md).

## Building from source

Requires [Node.js](https://nodejs.org) **v24 or higher** (enforced by the
`engines` field in `package.json`). Producer Pal's scripts and CLI tools run
TypeScript directly through Node's native type stripping — there is no `tsx` or
`ts-node` dependency — and rely on Node's built-in `--env-file` flag, both of
which require v24+.

1. Clone this repository
2. `npm install`
3. `npm run build` (for production) or `npm run build:debug` (for development
   with debugging tools)
4. Add the `max-for-live-device/Producer_Pal.amxd` Max for Live device to a MIDI
   track in Ableton Live
5. Drag and drop `claude-desktop-extension/Producer_Pal.mcpb` to Claude Desktop
   → Settings → Extension

**Note**: For development and testing, use `npm run build:debug`. It sets
`ENABLE_LIVE_API=true`, which forces the runtime `liveApiEnabled` flag on so the
Direct Live API tool (`ppal-live-api`) is always available — the Setup-tab
toggle cannot disable it in this build. `POST /config { liveApiEnabled }` still
works in either direction so e2e tests can exercise both states.

The other two debug flags are **opt-in**, because they add params to
`ppal-create-clip` / `ppal-update-clip` with no runtime gate — every model sees
them in every eval and e2e run, and can reach for a feature no release build
ships:

```bash
ENABLE_CODE_EXEC=true npm run build:debug      # the `code` param
ENABLE_WARP_MARKERS=true npm run build:debug   # warp markers (work in progress)
ENABLE_GEN_UI=true npm run build:debug         # experimental generative UI
```

`ENABLE_GEN_UI=true` adds the `ppal-ui` tool, the `/api/ui` routes and the
widget panel at `/chat?view=gen` (hidden; no menu links to it).

`ENABLE_CODE_EXEC=true` adds the `code` param (JS note editing).
`ENABLE_WARP_MARKERS=true` exposes the work-in-progress warp-marker surface —
`warpMarkers` in `ppal-read-clip`'s `warp` include, and the `warpOp` /
`warpBeatTime` / `warpSampleTime` / `warpDistance` params on `ppal-update-clip`.
Release builds omit all of these. Chat UI development (`npm run ui:dev`) works
against any build: the MCP server reflects CORS for localhost origins by
default, so a browser page on another local port can reach it. For a
non-localhost browser origin (a remote inspector, or over the LAN with **Remote
Control** on), build with
`ALLOW_DEV_BUILD_FLAGS=true ENABLE_REMOTE_CORS=true npm run build`. A plain
`npm run build` refuses to run with any of the debug flags set, so an ambient
one can't be baked into something that ships — `build:debug` and that override
are the ways past it. The guarded flags are listed in `GUARDED_BUILD_FLAGS`
(`scripts/build-and-release/helpers/build-flag-guard.ts`): the ones above plus
the measurement flags `ENABLE_BUILD_STATS` and `ENABLE_OBJECT_PROBE` (see
`dev/quality/development-tools/live-api-measurement.md`).

## Core Development Scripts

Watch for changes and auto-build:

```
npm run dev
```

Auto-fix formatting and linting issues:

```
npm run fix  # Runs format + lint:fix
```

Code quality checks must always pass:

```
npm run check  # Runs all checks: lint + typecheck + format check + TypeScript-only + duplication + tests with coverage + remote script tests + schema size
```

**Recommended workflow**: Run `npm run fix` before `npm run check` to
automatically fix issues and save time.

Or run checks individually:

```
npm run lint
npm run typecheck  # All source trees
npm test
npm run format:check
npm run duplication
```

## Code Quality Checks

Producer Pal is primarily developed with AI coding agents. Without strict
automated enforcement, agents tend to accumulate tech debt: long files,
duplicated logic, suppressed warnings, and low test coverage. Regressions kept
creeping in given the wide feature surface area and open-ended nature of testing
with AI. Files grew so large agents couldn't read them in one pass. Instructions
in CLAUDE.md/AGENTS.md weren't reliably followed, so strict automated checks
were imposed.

It's expected that on some tasks, agents spend ~80% of their time making checks
pass. That's intentional — that time is spent writing better-structured, better-
tested code, not just shipping faster. If a check is blocking a contribution,
see
[Working with the strict checks](./CONTRIBUTING.md#working-with-the-strict-checks)
— these gates are for the AI agents, not to gatekeep humans.

All checks run via `npm run check` and must pass before merging:

| Check               | Tool          | What it enforces                                                                                                                        |
| ------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Linting**         | oxlint        | 200+ rules including complexity limits, TypeScript strictness (type-aware, via tsgolint), code quality (SonarJS), and style consistency |
| **Type checking**   | TypeScript    | Strict mode across all source trees (`src/`, `webui/`, `scripts/`, `evals/`, `e2e/`)                                                    |
| **Formatting**      | oxfmt         | Consistent code formatting                                                                                                              |
| **TypeScript-only** | Custom script | No `.js` files in `src/`, `webui/`, or `scripts/` (with narrow exceptions for generated parsers)                                        |
| **Duplication**     | JSCPD         | Low duplication thresholds per source tree (see `config/.jscpd*.json`)                                                                  |
| **Test coverage**   | Vitest        | High thresholds for statements, branches, and lines; 100% function coverage (see `vitest.config.ts`)                                    |
| **Remote script**   | unittest      | The Python remote script's tests, against fake Live objects                                                                             |

Additional checks enforced within tests:

| Check                       | What it enforces                                                                                                                                                                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Lint suppression limits** | Per-directory caps on lint-disable comments (either the `eslint-` or `oxlint-` prefix), `@ts-expect-error`, `@ts-nocheck`, and `v8 ignore`. For example: 0 `@ts-expect-error` in `src/`, 0 lint-disable in `scripts/`. Prevents suppression sprawl. |
| **v8 ignore descriptions**  | All coverage exclusion comments must include a `-- reason` explanation                                                                                                                                                                              |

And `npm run check:build` additionally validates:

| Check                   | What it enforces                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------- |
| **Production build**    | Rolldown bundles (MCP server, V8, portal) and Vite UI build compile without errors |
| **Documentation build** | VitePress site compiles successfully                                               |
| **Portal e2e**          | The built portal binary against a stub device (`e2e/portal/`), no Live needed      |

### Key oxlint limits

- **375 lines** max per source file (650 for test files), ignoring blanks and
  comments — prevents files from growing too large for agents to work with
  effectively
- **115 lines** max per function — forces decomposition into smaller, testable
  units
- **Depth 4** max nesting — keeps control flow readable
- **Complexity 20** — caps cyclomatic complexity

### Why so strict?

- **100% function coverage** means every function has at least one test. This
  caught regressions that slipped through with lower thresholds. A new
  `v8 ignore` exception needs discussion; the AI agent is guided to raise it
  rather than silently excluding coverage (see `dev/quality/testing.md`).
- **Lint suppression limits** are ratcheted to current counts. Adding a new
  `eslint-disable` or `@ts-expect-error` requires fixing an existing one first
  (or getting approval to raise the limit). Write directives with the `eslint-`
  prefix even though the linter is oxlint — the rule that requires a `-- reason`
  only recognizes that spelling (see `dev/quality/linting.md`).
- **File size limits** force agents to split code into focused modules rather
  than growing monolithic files.
- **Duplication limits** prevent copy-paste patterns that diverge over time.

The result is a codebase that's easier for both humans and AI agents to
navigate, understand, and modify safely.

## Dependency Management

All dependencies in package.json are pinned to exact versions (no `^`, `~`, or
ranges) to mitigate supply chain attacks. This is enforced at multiple levels:

- **`.npmrc`** sets `save-exact=true` so `npm install <pkg>` automatically pins
- **Automated test** in `src/test/package-json-versions.test.ts` validates every
  version matches `x.y.z` format
- **Dependabot** handles version updates with `versioning-strategy: increase`
  (bumps the pinned version in package.json, not just the lockfile)

Dependency install scripts are opt-in. `allowScripts` in `package.json` lists
each dependency that has one, and `.npmrc` sets `strict-allow-scripts=true`, so
a new one fails `npm install` until it's reviewed. Deny it unless it's really
needed (`npm install-scripts deny <pkg>`). If it is needed, approve it pinned to
the reviewed version (`npm install-scripts approve <pkg>`). Never install with
`--dangerously-allow-all-scripts`.

Dependabot cooldowns add a waiting period before PRs are created for newly
released versions:

- **7-day cooldown** for minor and patch updates
- **30-day cooldown** for major version bumps
- Security updates bypass cooldowns

## Web UI Development

The chat interface is a Preact web application built with Vite.

Quick commands:

- `npm run ui:dev` - Dev server at localhost:5173 with hot reload
- `npm run ui:build` - Production build to `max-for-live-device/chat-ui.html`

See [Chat-UI](dev/clients/chat-ui/README.md) for architecture, component
structure, and detailed development workflows.

## Documentation Site

The project documentation is built with VitePress and deployed to
https://producer-pal.org.

Quick commands:

- `npm run docs:dev` - Development server with hot reload
- `npm run docs:build` - Build static site
- `npm run docs:preview` - Preview production build

**Clean URLs**: Use `/installation/chat-ui` not `/installation/chat-ui.html`.

See [Documentation-Site](dev/process/documentation-site.md) for deployment,
configuration, and content guidelines.

## Testing and Debugging

Quick commands:

- `node scripts/ppal-client.ts tools/list` - List available tools
- `node scripts/ppal-client.ts tools/call ppal-read-live-set '{}'` - Call a tool
- `npm run e2e:mcp` - Run MCP e2e tests (requires Ableton Live; the code-exec
  suite is skipped unless `ENABLE_CODE_EXEC=true` is set, and needs a build made
  with it too — `ENABLE_CODE_EXEC=true npm run build:debug`, then
  `ENABLE_CODE_EXEC=true npm run e2e:mcp`)
- `npm run e2e:portal` - Run the portal e2e tests (needs `npm run build`, but no
  Ableton Live)
- `npx @modelcontextprotocol/inspector` - MCP protocol debugging

**Important**: After changing tool descriptions in `src/tools/**/*.def.ts`, you
must toggle the Producer Pal extension off/on in Claude Desktop to refresh the
cached tool definitions.

See [Development-Tools](dev/quality/development-tools/README.md) for the CLI
tool, Live API tool, MCP Inspector setup, debugging tips, and testing workflows.

### Remote Script

The Python remote script in `remote-script/` has its own tests (no Live needed)
and installs with a dev switch:

- `npm run remote-script:test` - Python unit tests (also part of
  `npm run check`)
- `npm run install:remote-script` - install the plain copy, which e2e and eval
  runs require (restart Live after)
- `npm run install:remote-script -- --probe --reload` - install the dev copy,
  reload in the running Live, and verify
- `npm run install:device` - copy `release/Producer_Pal.amxd` (from
  `npm run release:amxd`) into the User Library; `-- --force` replaces a newer
  one
- `npm run install:plugin-host` - copy the companion devices (plug-in hosting
  wrappers from `max-for-live-device/plugin-host/`, the MPE adapter from
  `max-for-live-device/mpe-adapter/`) into the User Library (replaces any that
  differ)
- `npm run install:mcpb` - put `claude-desktop-extension/Producer_Pal.mcpb`
  (from `npm run build`) into Claude Desktop, replacing an installed copy in
  place; restart Claude Desktop to load it
- `npm run install:all` - all four installs above, stopping at the first that
  fails
- `npm run install:status` - show what's installed (including the companion
  devices), plus other `.amxd` copies
- `npm run uninstall` - remove the device, remote script and companion devices
  (also `uninstall:device`, `uninstall:remote-script`, `uninstall:plugin-host`;
  `uninstall:device:all` and `uninstall:all` also delete other
  `Producer_Pal*.amxd` copies)

The install and uninstall scripts use `ABLETON_USER_LIBRARY` from `.env`, or
find Live's User Library if it's unset.

- `npm run e2e:mcp` runs the e2e suites that need the script too, and fails them
  if it isn't running (`E2E_REMOTE_SCRIPT=false` skips them). Ask before
  running; they open Live.

See [remote-script/README.md](remote-script/README.md) and
[the Python API notes](dev/live-api/python-remote-script-api/README.md). For how
tools call it, see
[dev/architecture/remote-script.md](dev/architecture/remote-script.md).

### Portal Script (Internal Testing)

The portal script (`npm/producer-pal-portal.js`) is the same script published as
the `producer-pal` npm package. For local testing before publishing to npm:

```json
"producer-pal": {
  "command": "node",
  "args": ["/absolute/path/to/npm/producer-pal-portal.js"]
}
```

## Coding Agent Skills

Skills for coding agents working on this repo live in `.agents/skills/`.
`.claude/skills` is a symlink to it, because Claude Code only reads its own
folder.

On Windows, Git checks the symlink out as a plain text file unless Developer
Mode is on and `core.symlinks` is `true`, and Claude Code then finds no skills.

## Git Hooks (Optional)

`.githooks/pre-push` guards pushes to `dev` so every commit gets its own CI
build: one commit per push, no push while a build is in flight, and no push on
top of a red or missing build or any other red or unfinished check (CodeQL, the
Netlify docs preview, ...). The test workflow cancels an in-progress run when a
new push lands, so batching commits leaves earlier ones with no build at all.

It's off by default. Enable it per clone:

```bash
git config core.hooksPath .githooks   # enable
git config --unset core.hooksPath     # disable
```

Only useful if you push to this repo and have the `gh` CLI authenticated — a
fork has no builds for its commits, so the hook would block every push. Override
a single push with `SKIP_DEV_PUSH_GUARD=1 git push ...`.

The same switch turns on `.githooks/pre-commit`, which refuses a commit made
with signing turned off, and a check in `pre-push` that refuses to send an
unsigned commit on any branch. `SKIP_DEV_PUSH_GUARD` does not lift that one —
it's about CI sequencing, and an unsigned commit is never what anyone meant.
`pre-push` also runs `npm run format:check` and `npm run lint` on the pushed
commit, on any branch, and refuses the push if either fails. Only `--no-verify`
skips it.

With SSH signing, git can't verify a signature until you list your key, and the
hook then reads every commit as unsigned:

```bash
echo "$(git config user.email) namespaces=\"git\" $(cat ~/.ssh/id_ed25519.pub)" > .git/allowed_signers
git config gpg.ssh.allowedSignersFile .git/allowed_signers
```

The lint check links `node_modules` into a scratch checkout of the pushed
commit. On a drive that can't hold links (exFAT), it runs in your checkout
instead, which must then be exactly the pushed commit.

## Releasing

See [Releasing](dev/process/releasing.md) for the complete release process,
including version bumping, building, creating GitHub releases, testing
checklists, and publishing to npm.
