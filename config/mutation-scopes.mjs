// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Mutation-testing scopes: named subsets of the source tree Stryker mutates
// independently. A whole-tree run is too slow (hours), so we run per-domain.
// `MUTATION_SCOPE` picks one scope (read by config/stryker.config.mjs); the
// runner (config/run-mutation.mjs) drives one or many.
//
// Each scope has:
//   mutate — Stryker `mutate` globs (project-root-relative)
//   break  — the thresholds.break gate. A NUMBER fails the run (exit 1) when
//            the score drops below it; NULL is baseline mode (measure, never
//            fail) until the domain has been triaged and earns a floor
//            ~1 point below its triaged score, matching notation's ratchet.

// Glob set for one tool domain under src/tools/. Excludes tests, test dirs,
// test helpers, `.def.ts` tool definitions, `*-disabled.ts` build-time
// stubs, and type-only modules — none carry mutable behavior worth asserting on.
// `.def.ts` files are purely declarative (a `defineTool()` call: Zod schema +
// LLM-facing description strings, no logic): mutating a `.describe("…")` string
// just blanks prose that is eval-tested, not unit-tested, so asserting exact
// wording would over-fit and fight the description-iteration workflow. Schema
// constraints (`.min`/`.max`) are enforced by the MCP SDK, not our runtime code.
// The test exclusions spell out the project's definition of a test file (see
// dev/quality/testing.md); mutating one is meaningless. Keep them
// in that vocabulary rather than adding a name only this file knows — a suffix
// only one config recognizes reads as a test here and as source everywhere
// else. `*-disabled.ts` are build-time substitution stubs swapped in by
// rolldown when a feature flag is off (e.g. ENABLE_CODE_EXEC); tests run with the
// feature enabled so the stubs are never imported (all-NoCoverage by
// construction) — they are already coverage-excluded in vitest.config.ts, so
// exclude them here too. (src/tools/ currently has no types.ts, but that
// exclusion is kept for parity with the notation scope and future-proofing.)
function toolDomain(name) {
  const dir = `src/tools/${name}`;

  return [
    `${dir}/**/*.ts`,
    `!${dir}/**/*.test.ts`,
    `!${dir}/**/tests/**`,
    `!${dir}/**/*-test-helpers.ts`,
    `!${dir}/**/*.def.ts`,
    `!${dir}/**/*-disabled.ts`,
    `!${dir}/**/types.ts`,
  ];
}

// src/tools/shared runs as four scopes: as one, it doesn't finish inside a CI
// job's 6-hour cap. Each part here is its own scope, minus any part nested
// inside it; `shared` is the rest.
const SHARED_PARTS = {
  sharedDevice: ["device"],
  sharedDeviceSpecialized: ["device/specialized"],
  sharedArrangementValidation: ["arrangement", "validation"],
};

// Globs for one directory under src/tools/, minus the SHARED_PARTS inside it.
function withoutSharedParts(name) {
  return [
    ...toolDomain(name),
    ...Object.values(SHARED_PARTS)
      .flat()
      .map((dir) => `shared/${dir}`)
      .filter((part) => part.startsWith(`${name}/`))
      .map((part) => `!src/tools/${part}/**`),
  ];
}

// src/notation runs as two scopes: as one, it came within minutes of a CI
// job's 6-hour cap. `notationTransform` is src/notation/transform; `notation`
// is the rest (bar|beat, Stark, MIDI JSON, chords).
const NOTATION_TRANSFORM_DIR = "src/notation/transform";

const NOTATION_EXCLUDES = [
  "!src/notation/**/*.test.ts",
  "!src/notation/**/tests/**",
  "!src/notation/**/*-test-helpers.ts",
  "!src/notation/types.ts",
  "!src/notation/**/peggy-parser-types.ts",
];

const NOTATION_GLOBS = [
  "src/notation/**/*.ts",
  `!${NOTATION_TRANSFORM_DIR}/**`,
  ...NOTATION_EXCLUDES,
];

const NOTATION_TRANSFORM_GLOBS = [
  `${NOTATION_TRANSFORM_DIR}/**/*.ts`,
  ...NOTATION_EXCLUDES,
];

// Both halves inherit the 86 floor src/notation had as one scope (triaged at
// 86.90%) until each has a score of its own.
const NOTATION_BREAK = 86;

// src/shared holds cross-cutting utility modules (pitch, notation, compact
// serializer/parser, path builders, mcp-response, config, error-message, v8
// console/sleep, version-check) imported by both the Node MCP
// server and the V8 Max runtime. It is NOT under src/tools/, so toolDomain()
// can't build its globs; and its scope key can't be `shared` — that already
// means src/tools/shared — hence `sharedRuntime`. Same exclusions as a tool
// domain (tests, test helpers, types-only) minus `.def.ts`/`*-disabled.ts`
// (no tool defs or feature-flag stubs live here); all are future-proofing —
// src/shared currently has none of them.
const SHARED_RUNTIME_GLOBS = [
  "src/shared/**/*.ts",
  "!src/shared/**/*.test.ts",
  "!src/shared/**/tests/**",
  "!src/shared/**/*-test-helpers.ts",
  "!src/shared/**/types.ts",
];

// src/mcp-server is the Node-for-Max side: the Express app, MCP server wiring,
// REST routes, the live-library SQLite reader, markdown/memory/skill override
// stores, and the RPC protocol to the V8 runtime. It is NOT under src/tools/ so
// toolDomain() can't build its globs; its scope key is `mcpServer` (camelCase,
// non-colliding with any tool domain). Same exclusions as sharedRuntime (tests,
// test helpers, types-only) minus `.def.ts`/`*-disabled.ts` (no tool defs
// or feature-flag stubs live here). `library-types.ts` is intentionally NOT
// excluded — it carries real logic (clampLibraryLimit + limit constants), not
// just type aliases.
const MCP_SERVER_GLOBS = [
  "src/mcp-server/**/*.ts",
  "!src/mcp-server/**/*.test.ts",
  "!src/mcp-server/**/tests/**",
  "!src/mcp-server/**/*-test-helpers.ts",
  "!src/mcp-server/**/types.ts",
  // mcp-server.ts is the Node-for-Max bundle entry point: importing it runs
  // module-load side effects (imports `max-api`, registers Node routes, binds
  // `.listen()`), so it's exercised by the e2e suites, not unit tests, and is
  // already coverage-excluded in vitest.config.ts. Exclude it here too (same
  // rationale as `.def.ts`/`*-disabled.ts` in toolDomain) — its ~57 mutants are
  // all NoCoverage bootstrap wiring, not assertable behavior.
  "!src/mcp-server/mcp-server.ts",
];

// src/live-api-adapter is the Max V8 runtime side: the LiveAPI wrapper
// interface, path helpers, and the V8 half of the RPC protocols to Node. It is
// the counterpart to mcpServer (the Node-for-Max side) and, like it, is NOT
// under src/tools/ so toolDomain() can't build its globs; its scope key is
// `v8Adapter` (camelCase, non-colliding with any tool domain). Same exclusions
// as sharedRuntime minus `.def.ts`/`*-disabled.ts` (no tool defs or
// feature-flag stubs live here). code-exec-v8-protocol.ts IS included: it is
// coverage-THRESHOLD-excluded (covering its async Node round-trip isn't worth
// it) but its pure paths are unit-tested, so it carries real mutable behavior.
const V8_ADAPTER_GLOBS = [
  "src/live-api-adapter/**/*.ts",
  "!src/live-api-adapter/**/*.test.ts",
  "!src/live-api-adapter/**/tests/**",
  "!src/live-api-adapter/**/*-test-helpers.ts",
  "!src/live-api-adapter/**/types.ts",
  // live-api-adapter.ts is the V8 bundle entry point: importing it runs
  // module-load side effects (emits `outlet(0, "started")`, registers Max
  // message handlers), so it's exercised by the e2e suites, not unit tests, and
  // is already coverage-excluded in vitest.config.ts. Exclude it here too (same
  // rationale as mcp-server.ts in MCP_SERVER_GLOBS) — its mutants are all
  // NoCoverage bootstrap wiring, not assertable behavior.
  "!src/live-api-adapter/live-api-adapter.ts",
];

// src/live-api-adapter runs as two scopes: as one, it doesn't finish inside a CI
// job's 6-hour cap. Its static mutants (module-level code, run once at import)
// each run the whole suite, and `ignoreStatic` can't skip them: most are also
// covered by a test, so it would run them against that test alone and report
// false survivors. `v8Adapter` is the root files; this is the rest.
const V8_ADAPTER_SUBDIRS = "src/live-api-adapter/{color,protocols}";

// Tool domains: one subdirectory each under src/tools/ (src/tools/constants.ts
// is a plain root-level constants module, intentionally left unscoped).
const TOOL_DOMAINS = [
  "actions",
  "advanced",
  "clip",
  "core",
  "device",
  "live-set",
  "scene",
  "session",
  "shared",
  "track",
];

// Per-domain break gate (mutation-score floor). A domain stays in baseline mode
// (absent here → null, measure-only) until its survivors are triaged in its own
// PR; it then earns a floor ~1 point below its triaged score, matching
// notation's ratchet. Raise a floor as the score climbs; never lower one
// without triaging why.
const TOOL_DOMAIN_BREAKS = {
  track: 85, // triaged 2026-07-14 at 86.15% (see dev/quality/mutation-testing/baselines/track.md)
  session: 89, // triaged 2026-07-14 at 90.46% (see dev/quality/mutation-testing/baselines/session.md)
  actions: 90, // triaged 2026-07-15 at 91.79% (see dev/quality/mutation-testing/baselines/actions.md)
  device: 90, // 91.18% on 2026-07-15, 88.27% on 2026-12-08 before new code was covered, then 90.93% (see dev/quality/mutation-testing/baselines/device.md)
  clip: 96, // 97.37% on 2026-12-11, every survivor triaged (see dev/quality/mutation-testing/baselines/clip.md)
  advanced: 97, // triaged 2026-12-11 at 99.73%, the 1 left equivalent; was 98.60% on 2026-07-15 (see dev/quality/mutation-testing/baselines/read-op-tier.md)
  core: 97, // triaged 2026-12-07 at 98.46%, the 9 left all equivalent; was 99 from 100.00% on 2026-07-15 (see dev/quality/mutation-testing/baselines/read-op-tier.md)
  scene: 94, // triaged 2026-12-08 at 95.36%, the 34 left unobservable; was 96 from 97.66% on 2026-07-15 (see dev/quality/mutation-testing/baselines/read-op-tier.md)
  "live-set": 98, // triaged 2026-12-07 at 98.67% (see dev/quality/mutation-testing/baselines/read-op-tier.md)
  shared: 94, // triaged 2026-07-16 at 95.25% (see dev/quality/mutation-testing/baselines/shared.md)
};

// The sharedRuntime (src/shared) break gate. Triaged 2026-07-15 at 94.94%; the
// floor sits ~1 point below for run-to-run timeout-classification variance
// (matching notation's ratchet). Remaining survivors are all equivalent /
// defensive / static-init mutants (see dev/quality/mutation-testing/baselines/shared-runtime.md).
const SHARED_RUNTIME_BREAK = 94;

// The mcpServer (src/mcp-server) break gate. Triaged 2026-07-15 at 88.51% (the
// bundle entry point mcp-server.ts is excluded); the floor sits ~1.5 points
// below — this domain is infra-heavy (Express wiring, Max.outlet device
// notifications, dynamic SQL) with several timeout-prone SQLite/fs tests, so it
// carries a slightly wider buffer than the pure-logic scopes. Remaining
// survivors are overwhelmingly bucket 2/3: device-notification side-effects,
// dynamic SQL builders, log/header strings, readdir-order-equivalent sorts, and
// the perTest guard-attribution quirk (see dev/quality/mutation-testing/baselines/mcp-server.md).
const MCP_SERVER_BREAK = 87;

// The v8Adapter break gates. Each floor sits ~1 point below its scope's score on
// 2026-12-11: 98.33% for the root files, 97.11% for color/ and protocols/. Those
// runs count timed-out static mutants as killed, but a run that same day with a
// 20-minute mutant timeout (98.00% as one scope) showed nearly all of them are
// real kills. The survivors are equivalent and the one uncovered function is a
// thin delegation (see dev/quality/mutation-testing/baselines/v8-adapter.md).
const V8_ADAPTER_BREAK = 97;
const V8_ADAPTER_COLOR_PROTOCOLS_BREAK = 96;

export const SCOPES = {
  notation: { mutate: NOTATION_GLOBS, break: NOTATION_BREAK },
  notationTransform: {
    mutate: NOTATION_TRANSFORM_GLOBS,
    break: NOTATION_BREAK,
  },
  sharedRuntime: { mutate: SHARED_RUNTIME_GLOBS, break: SHARED_RUNTIME_BREAK },
  mcpServer: { mutate: MCP_SERVER_GLOBS, break: MCP_SERVER_BREAK },
  v8Adapter: {
    mutate: [...V8_ADAPTER_GLOBS, `!${V8_ADAPTER_SUBDIRS}/**`],
    break: V8_ADAPTER_BREAK,
  },
  v8AdapterColorProtocols: {
    mutate: [
      `${V8_ADAPTER_SUBDIRS}/**/*.ts`,
      `!${V8_ADAPTER_SUBDIRS}/**/*.test.ts`,
      `!${V8_ADAPTER_SUBDIRS}/**/tests/**`,
      `!${V8_ADAPTER_SUBDIRS}/**/*-test-helpers.ts`,
      `!${V8_ADAPTER_SUBDIRS}/**/types.ts`,
    ],
    break: V8_ADAPTER_COLOR_PROTOCOLS_BREAK,
  },
  ...Object.fromEntries(
    TOOL_DOMAINS.map((name) => [
      name,
      { mutate: toolDomain(name), break: TOOL_DOMAIN_BREAKS[name] ?? null },
    ]),
  ),
  // Every shared scope inherits the floor shared had as one scope until each has
  // a score of its own.
  shared: {
    mutate: withoutSharedParts("shared"),
    break: TOOL_DOMAIN_BREAKS.shared,
  },
  ...Object.fromEntries(
    Object.entries(SHARED_PARTS).map(([name, dirs]) => [
      name,
      {
        mutate: dirs.flatMap((dir) => withoutSharedParts(`shared/${dir}`)),
        break: TOOL_DOMAIN_BREAKS.shared,
      },
    ]),
  ),
};

// Named groups the runner expands into multiple scopes.
export const SCOPE_GROUPS = {
  tools: [...TOOL_DOMAINS, ...Object.keys(SHARED_PARTS)],
  all: [
    "notation",
    "notationTransform",
    "sharedRuntime",
    "mcpServer",
    "v8Adapter",
    "v8AdapterColorProtocols",
    ...TOOL_DOMAINS,
    ...Object.keys(SHARED_PARTS),
  ],
};
