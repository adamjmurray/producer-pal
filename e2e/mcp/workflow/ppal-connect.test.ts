// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-connect tool
 * Uses once mode to reuse MCP connection across tests (faster).
 *
 * Run with: npm run e2e:mcp
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { connectMcp } from "#evals/chat/mcp.ts";
import { REST_BASE_URL } from "#evals/shared/config.ts";
import { MCP_URL } from "#evals/shared/mcp-url.ts";
import { PORTAL_VERSION_HEADER, VERSION } from "#src/shared/config.ts";
import { UP_TO_DATE_NEW_CHAT } from "#src/shared/version-check.ts";
import { buildSkills } from "#src/skills/build-skills.ts";
import { NEW_USER_MARKER } from "#src/skills/fragments/context.ts";
import {
  fetchSkillOverrides,
  parseToolResult,
  setConfig,
  setupMcpTestContext,
} from "../mcp-test-helpers";
import {
  remoteScriptAnswers,
  serverHasCodeExec,
} from "./helpers/server-capability-test-helpers";
import {
  backupGlobalContext,
  restoreGlobalContext,
} from "./helpers/global-context-backup-test-helpers";

const ctx = setupMcpTestContext({ once: true });

/** The section the skills add only while the remote script answers. */
const PLUGINS_HEADING = "### Plug-Ins, Max for Live Devices & Presets";

/** Live's version string. Betas carry a build suffix ("13.0b25"). */
const LIVE_VERSION = /^\d+\.\d+(\.\d+)?(b\d+)?$/;

/** Helper to call ppal-connect and return the raw MCP result. */
async function callConnectRaw(): Promise<unknown> {
  return ctx.client!.callTool({ name: "ppal-connect", arguments: {} });
}

/**
 * Extract the injected connect content block whose text starts with `prefix`,
 * or "" when absent. Skills, project context, global context, and memory are
 * each appended Node-side as their own labeled content block (see
 * create-express-app.ts), not carried in the ppal-connect JSON body.
 */
function extractBlock(result: unknown, prefix: string): string {
  const typed = result as {
    content?: Array<{ text?: string; type?: string }>;
  } | null;

  return typed?.content?.find((c) => c.text?.startsWith(prefix))?.text ?? "";
}

/** Extract the injected "# Producer Pal Skills" block (see {@link extractBlock}). */
function extractSkills(result: unknown): string {
  return extractBlock(result, "# Producer Pal Skills");
}

/** Whether the connect result marks the user as new (see NEW_USER_MARKER). */
function marksNewUser(result: unknown): boolean {
  const typed = result as { content?: Array<{ text?: string }> } | null;

  return (
    typed?.content?.some((c) => c.text?.includes(NEW_USER_MARKER)) ?? false
  );
}

/**
 * Write a throwaway memory entry over REST. The caller deletes it.
 * @param url - The memory entry's REST URL
 * @returns The PUT response
 */
async function putProbeMemory(url: string): Promise<Response> {
  return fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      content: "e2e probe body",
      description: "e2e probe — safe to delete",
    }),
  });
}

/**
 * The position of the first content block whose text starts with `prefix`, or -1
 * when absent. Unlike {@link extractBlock} (which finds a block by prefix
 * regardless of position), this exposes ORDER, so a test can assert the injected
 * blocks appear in the documented skills → project → global → memory sequence.
 */
function blockIndex(result: unknown, prefix: string): number {
  const typed = result as {
    content?: Array<{ text?: string }>;
  } | null;

  return typed?.content?.findIndex((c) => c.text?.startsWith(prefix)) ?? -1;
}

/**
 * Parse a connect result and assert the baseline connection status every mode
 * must report, whatever skills it goes on to inject.
 * @param result - Raw ppal-connect tool result
 * @returns The parsed connect result, for mode-specific assertions
 */
function expectConnected(result: unknown): ConnectResult {
  const parsed = parseToolResult<ConnectResult>(result);

  expect(parsed.connected).toBe(true);
  // Release candidates ship a real `-rcN` prerelease version — same shape the
  // version-agreement meta test accepts.
  expect(parsed.producerPalVersion).toMatch(/^\d+\.\d+\.\d+(-rc[1-9]\d*)?$/);

  return parsed;
}

describe("ppal-connect", () => {
  // Whether the server pings the remote script successfully, which adds the
  // plug-ins section to standard skills. Asked the same way the server asks.
  let remoteScript = false;

  // buildSkills() below reads ENABLE_CODE_EXEC from THIS process, but the device
  // bakes the flag in at build time — and `build:debug` forces it on. Left alone
  // the two disagree on every debug build, so take the answer from the server.
  beforeAll(async () => {
    vi.stubEnv(
      "ENABLE_CODE_EXEC",
      (await serverHasCodeExec(ctx.client!)) ? "true" : "false",
    );
    remoteScript = await remoteScriptAnswers();
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it("returns standard mode skills (smallModelMode=false)", async () => {
    // Ensure standard mode is active, with notation pinned so the assertion is
    // deterministic regardless of any notation left set by a prior test.
    await setConfig({ smallModelMode: false, notation: "barbeat" });

    const result = await callConnectRaw();
    const parsed = expectConnected(result);

    expect(parsed.abletonLiveVersion).toBeDefined();
    expect(typeof parsed.abletonLiveVersion).toBe("string");
    expect(parsed.abletonLiveVersion).toMatch(LIVE_VERSION);

    // Live Set info
    expect(parsed.liveSet).toBeDefined();
    expect(typeof parsed.liveSet.regularTrackCount).toBe("number");
    expect(typeof parsed.liveSet.returnTrackCount).toBe("number");
    expect(typeof parsed.liveSet.sceneCount).toBe("number");

    // The overview lists tracks as { path, name }; an empty or 257+ list is left out
    const { liveSet } = parsed;

    for (const [list, count, prefix] of [
      [liveSet.tracks, liveSet.regularTrackCount, /^t\d+$/],
      [liveSet.returnTracks, liveSet.returnTrackCount, /^rt\d+$/],
    ] as const) {
      if (count === 0 || count > 256) {
        expect(list).toBeUndefined();
      } else {
        expect(list).toHaveLength(count);
        expect(
          list?.every(
            (track) =>
              prefix.test(track.path) && typeof track.name === "string",
          ),
        ).toBe(true);
      }
    }

    expect(parsed.liveSet.tempo).toBeDefined();
    expect(
      parsed.liveSet.timeSignature === null ||
        /^\d+\/\d+$/.test(parsed.liveSet.timeSignature),
    ).toBe(true);

    // Standard mode injects the assembled standard skills verbatim. Asserting
    // equality with buildSkills() (rather than hand-picked content markers like
    // section headings) means any future skills reorg flows through
    // automatically — this test can never silently drift out of sync with the
    // skills. The dev machine's own ~/.producer-pal overrides go in too: e2e
    // runs against a live config dir, so they're part of what the server serves.
    const skills = extractSkills(result);

    // The New user paragraph rides on the dev machine's own context and memory.
    expect(skills).toBe(
      buildSkills(
        { notation: "barbeat", remoteScript, newUser: marksNewUser(result) },
        await fetchSkillOverrides(),
      ),
    );
    expect(skills.includes(PLUGINS_HEADING)).toBe(remoteScript);
  });

  it("returns simplified skills (smallModelMode=true)", async () => {
    // Enable small model mode, notation pinned (see standard-mode test above).
    await setConfig({ smallModelMode: true, notation: "barbeat" });

    const result = await callConnectRaw();

    // Connection status still works
    expectConnected(result);

    // Small model mode injects the notation's basic skills verbatim — and,
    // crucially, something different from standard mode, proving the mode
    // switch actually changed what the live server serves.
    const skills = extractSkills(result);
    const overrides = await fetchSkillOverrides();

    expect(skills).toBe(
      buildSkills({ notation: "barbeat", smallModelMode: true }, overrides),
    );
    expect(skills).not.toBe(
      buildSkills({ notation: "barbeat", remoteScript }, overrides),
    );
    // Small-model mode never teaches loading plug-ins, remote script or not.
    expect(skills).not.toContain(PLUGINS_HEADING);
  });

  describe("project context", () => {
    // config.projectContext is the per-Live-Set project context blob — the field
    // name predates the memory system. It is no longer embedded in the connect
    // JSON; it's injected Node-side as its own "Project context (this Live Set):"
    // block (the same shape as the skills/global/memory blocks).
    const TEST_CONTEXT = "Test project context for e2e testing";
    const PROJECT_CONTEXT_PREFIX = "Project context (this Live Set):";

    it("injects a project context block when content is non-empty", async () => {
      await setConfig({ projectContext: TEST_CONTEXT });
      const result = await callConnectRaw();

      expect(extractBlock(result, PROJECT_CONTEXT_PREFIX)).toBe(
        `${PROJECT_CONTEXT_PREFIX}\n\n${TEST_CONTEXT}`,
      );
    });

    it("omits the project context block when content is empty", async () => {
      await setConfig({ projectContext: "" });
      const result = await callConnectRaw();

      expect(extractBlock(result, PROJECT_CONTEXT_PREFIX)).toBe("");
    });
  });

  describe("memory index", () => {
    // The memory index (a flat `name — description` list of the user's
    // ~/.producer-pal/memory/ entries) is injected Node-side as its own
    // "Memory index —" block in standard mode, but SKIPPED in small-model mode:
    // that mode's ppal-context surface drops scope=memory, so an index pointing
    // at those actions would dead-end (see memory-inject.ts).
    const MEMORY_INDEX_PREFIX = "Memory index";
    const MEMORY_NAME = "e2e-memory-index-probe";
    const MEMORY_URL = `${REST_BASE_URL}/memory/${MEMORY_NAME}`;

    it("injects the index in standard mode but omits it in small-model mode", async () => {
      // Seed a transient memory so the standard-mode presence is real, not
      // vacuous. Localhost write — a node fetch sends no Origin, so it passes
      // the collection route's foreign-origin gate.
      const putRes = await putProbeMemory(MEMORY_URL);

      try {
        expect(putRes.ok).toBe(true);

        // Standard mode: the index block is present and lists the probe entry.
        await setConfig({ smallModelMode: false });
        expect(
          extractBlock(await callConnectRaw(), MEMORY_INDEX_PREFIX),
        ).toContain(MEMORY_NAME);

        // Small-model mode: no memory index block at all.
        await setConfig({ smallModelMode: true });
        expect(extractBlock(await callConnectRaw(), MEMORY_INDEX_PREFIX)).toBe(
          "",
        );
      } finally {
        // Always restore standard mode and delete the probe so the dev machine's
        // real ~/.producer-pal/memory/ is left untouched.
        await setConfig({ smallModelMode: false });
        await fetch(MEMORY_URL, { method: "DELETE" });
      }
    });
  });

  describe("New user paragraph", () => {
    // The Skills carry the New user paragraph exactly when the connect result
    // marks the user as new; both come from one check.
    const PARAGRAPH = "**New user** (connect says";
    const MEMORY_NAME = "e2e-new-user-probe";
    const MEMORY_URL = `${REST_BASE_URL}/memory/${MEMORY_NAME}`;

    it("is sent with the marker and withheld once a memory exists", async () => {
      await setConfig({ smallModelMode: false });

      const before = await callConnectRaw();

      expect(extractSkills(before).includes(PARAGRAPH)).toBe(
        marksNewUser(before),
      );

      const putRes = await putProbeMemory(MEMORY_URL);

      try {
        expect(putRes.ok).toBe(true);

        const after = await callConnectRaw();

        expect(marksNewUser(after)).toBe(false);
        expect(extractSkills(after)).toContain("## Context & Memory");
        expect(extractSkills(after)).not.toContain(PARAGRAPH);
      } finally {
        await fetch(MEMORY_URL, { method: "DELETE" });
      }
    });
  });

  describe("portal version", () => {
    // The portal sends its version as a header on every request; the device
    // names it in the connect result and flags a mismatch. A call with no header
    // (the shared client) says nothing.
    const PORTAL_PREFIX = "portalVersion:";

    /**
     * Call ppal-connect on a fresh connection that sends the given portal
     * version, or none, and return the portal block.
     * @param portalVersion - Header value, or undefined to send no header
     * @returns The portal block text, or "" when absent
     */
    async function portalBlock(portalVersion?: string): Promise<string> {
      const { client } = await connectMcp(MCP_URL, {
        headers:
          portalVersion == null
            ? undefined
            : { [PORTAL_VERSION_HEADER]: portalVersion },
      });

      try {
        const result = await client.callTool({
          name: "ppal-connect",
          arguments: {},
        });

        return extractBlock(result, PORTAL_PREFIX);
      } finally {
        await client.close();
      }
    }

    it("reports a matching portal version without a note", async () => {
      expect(await portalBlock(VERSION)).toBe(`${PORTAL_PREFIX} ${VERSION}`);
    });

    it("tells the user to update an older portal", async () => {
      expect(await portalBlock("1.0.0")).toContain(
        "The portal is older than the device",
      );
    });

    // The portal flags an older device itself, since an old device can't learn
    // new wording.
    it("leaves an older device for the portal to flag", async () => {
      expect(await portalBlock("99.0.0")).toBe(`${PORTAL_PREFIX} 99.0.0`);
    });

    it("says nothing for a caller that is not a portal", async () => {
      expect(await portalBlock()).toBe("");
    });
  });

  describe("version check", () => {
    // versionCheck: true re-checks versions after an install, update or restart
    // without re-sending the Skills, contexts, memory index or next step.
    const SCRIPT_PREFIX = "remoteScript:";
    const CURRENT_SCRIPT = /^remoteScript: (v\S+ )?running$/;
    // Only in standard mode, which resetConfig sets.
    const WRAPPERS_PREFIX = "companionDevices:";

    /**
     * Call ppal-connect with versionCheck on a fresh connection, optionally
     * sending a portal version.
     * @param portalVersion - Header value, or undefined to send no header
     * @returns The raw tool result
     */
    async function versionCheck(portalVersion?: string): Promise<unknown> {
      const { client } = await connectMcp(MCP_URL, {
        headers:
          portalVersion == null
            ? undefined
            : { [PORTAL_VERSION_HEADER]: portalVersion },
      });

      try {
        return await client.callTool({
          name: "ppal-connect",
          arguments: { versionCheck: true },
        });
      } finally {
        await client.close();
      }
    }

    /**
     * @param result - Raw tool result
     * @returns The text of every content block
     */
    function texts(result: unknown): string[] {
      const typed = result as { content?: Array<{ text?: string }> };

      return (typed.content ?? []).map((c) => c.text ?? "");
    }

    it("returns only the versions and the version lines", async () => {
      await setConfig({
        smallModelMode: false,
        projectContext: "e2e version-check project context",
      });

      const result = await versionCheck(VERSION);
      const blocks = texts(result);
      const parsed = parseToolResult<Partial<ConnectResult>>(result);

      expect(parsed.connected).toBe(true);
      expect(parsed.producerPalVersion).toBe(VERSION);
      expect(parsed.abletonLiveVersion).toMatch(LIVE_VERSION);
      expect(parsed.liveSet).toBeUndefined();
      expect(blocks[1]).toBe(`portalVersion: ${VERSION}`);
      expect(extractSkills(result)).toBe("");
      expect(extractBlock(result, "Project context")).toBe("");
      expect(extractBlock(result, "Memory index")).toBe("");
      expect(blocks.some((b) => b.includes("Report the connection"))).toBe(
        false,
      );
    });

    it("ends with the new-chat line exactly when the remote script and wrappers are current", async () => {
      const blocks = texts(await versionCheck(VERSION));
      const script = blocks.find((b) => b.startsWith(SCRIPT_PREFIX));
      const current =
        script != null &&
        CURRENT_SCRIPT.test(script) &&
        !blocks.some((b) => b.startsWith(WRAPPERS_PREFIX));

      expect(blocks.at(-1) === UP_TO_DATE_NEW_CHAT).toBe(current);
    });

    // Whatever state the real script is in, small-model mode never reports a
    // copy that is only behind or needs a Live restart.
    it("leaves the version-only remote script lines out in small-model mode", async () => {
      await setConfig({ smallModelMode: true });

      try {
        const script = texts(await versionCheck(VERSION)).find((b) =>
          b.startsWith(SCRIPT_PREFIX),
        );

        expect(script).toBeDefined();
        expect(script).not.toMatch(
          /is installed, but this device ships|different build than this device ships|Live is running|To update it/,
        );
      } finally {
        await setConfig({ smallModelMode: false });
      }
    });

    it("withholds the new-chat line when the portal and device versions differ", async () => {
      expect(texts(await versionCheck("99.0.0"))).not.toContain(
        UP_TO_DATE_NEW_CHAT,
      );
      expect(texts(await versionCheck("1.0.0"))).not.toContain(
        UP_TO_DATE_NEW_CHAT,
      );
    });
  });

  describe("injected block order", () => {
    // The per-block tests above use extractBlock, which finds a block by prefix
    // regardless of its position — so none of them catch a reordered
    // composition. This locks the documented sequence: because
    // withMemory(withGlobalContext(withProjectContext(withSkills(…)))) pushes
    // inner-to-outer, the appended content[] blocks must run
    // skills → project → global → memory. Seed all three context layers so every
    // block is present and the ordering check is real, not vacuous.
    const SKILLS_PREFIX = "# Producer Pal Skills";
    const PROJECT_PREFIX = "Project context (this Live Set):";
    const GLOBAL_PREFIX = "Global context (all projects):";
    const MEMORY_PREFIX = "Memory index";
    const ROOT_URL = REST_BASE_URL;
    const GLOBAL_CONTEXT_URL = `${ROOT_URL}/global-context`;
    const ORDER_MEMORY_NAME = "e2e-connect-order-probe";
    const ORDER_MEMORY_URL = `${ROOT_URL}/memory/${ORDER_MEMORY_NAME}`;

    // The finally below doesn't survive a hard abort; this copy does.
    beforeAll(backupGlobalContext);
    afterAll(restoreGlobalContext);

    it("appends blocks in skills → project → global → memory order", async () => {
      // Snapshot the dev machine's real global context BEFORE mutating it, so the
      // finally can restore it byte-for-byte. context.md is a persistent,
      // hand-authored file — unlike per-test project context, which the shared
      // beforeEach resetConfig already clears, so it needs no restore here.
      const priorGlobalRes = await fetch(GLOBAL_CONTEXT_URL);
      const priorGlobalContent =
        ((await priorGlobalRes.json()) as { content?: string }).content ?? "";

      try {
        // Localhost writes — a node fetch sends no Origin, so both pass the
        // routes' foreign-origin gate.
        await fetch(GLOBAL_CONTEXT_URL, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: "e2e order-probe global context" }),
        });
        const putRes = await fetch(ORDER_MEMORY_URL, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: "e2e order-probe body",
            description: "e2e order probe — safe to delete",
          }),
        });

        expect(putRes.ok).toBe(true);

        // Standard mode injects the memory index; seed project context too so all
        // four blocks are present. (smallModelMode is already false via the shared
        // beforeEach, but set both together for a self-contained arrange step.)
        await setConfig({
          smallModelMode: false,
          projectContext: "e2e order-probe project context",
        });

        const result = await callConnectRaw();
        const iSkills = blockIndex(result, SKILLS_PREFIX);
        const iProject = blockIndex(result, PROJECT_PREFIX);
        const iGlobal = blockIndex(result, GLOBAL_PREFIX);
        const iMemory = blockIndex(result, MEMORY_PREFIX);

        // All four present, in the documented sequence.
        expect(iSkills).toBeGreaterThanOrEqual(0);
        expect(iProject).toBeGreaterThan(iSkills);
        expect(iGlobal).toBeGreaterThan(iProject);
        expect(iMemory).toBeGreaterThan(iGlobal);
      } finally {
        // Restore the dev machine's global context and remove the probe memory so
        // ~/.producer-pal is left untouched. Project context needs no restore —
        // the next test's beforeEach resetConfig clears projectContext.
        await fetch(GLOBAL_CONTEXT_URL, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: priorGlobalContent }),
        });
        await fetch(ORDER_MEMORY_URL, { method: "DELETE" });
      }
    });
  });
});

/**
 * Type for ppal-connect result (matches connect.ts)
 */
interface ConnectResult {
  connected: boolean;
  producerPalVersion: string;
  abletonLiveVersion: string;
  liveSet: {
    name?: string;
    tempo: number;
    timeSignature: string | null;
    sceneCount: number;
    regularTrackCount: number;
    returnTrackCount: number;
    tracks?: { path: string; name: string }[];
    returnTracks?: { path: string; name: string }[];
    isPlaying?: boolean;
    scale?: string;
    scalePitches?: string;
  };
}
