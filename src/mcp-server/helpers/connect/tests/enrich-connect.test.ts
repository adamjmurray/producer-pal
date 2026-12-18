// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { rememberMemory } from "#src/mcp-server/helpers/memory/memory-store.ts";
import {
  connectResponse,
  fakeInnerCall,
  useTempConfigDir,
} from "#src/mcp-server/tests/config-dir-test-helpers.ts";
import { type PluginHostWrapperState } from "#src/portal/setup/plugin-host/plugin-host-part.ts";
import { type RemoteScriptPing } from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import { currentRemoteScriptStatus } from "#src/mcp-server/rpc/remote-script/tests/remote-script-test-helpers.ts";
import { type RemoteScriptStatus } from "#src/mcp-server/rpc/remote-script/remote-script-status.ts";
import { VERSION } from "#src/shared/config.ts";
import { CODEX_PART_LIMITS } from "#src/mcp-server/helpers/connect/client-cuts/codex-call.ts";
import {
  CONTINUES,
  VIBE_PART_LIMITS,
} from "#src/mcp-server/helpers/connect/client-cuts/paged-connect.ts";
import { toCompactJSLiteral } from "#src/shared/compact/compact-serializer.ts";
import { type DeviceInstallStatus } from "#src/shared/max/device-install-status.ts";
import { UP_TO_DATE_NEW_CHAT } from "#src/shared/version-check.ts";
import { DEFAULT_NOTATION } from "#src/shared/notation.ts";
import {
  enrichConnect,
  type ConnectEnrichmentConfig,
} from "../enrich-connect.ts";

const {
  remoteScriptPing,
  remoteScriptStatus,
  pluginHostStates,
  deviceInstallStatus,
} = vi.hoisted(() => ({
  remoteScriptPing: vi.fn<() => Promise<RemoteScriptPing>>(),
  remoteScriptStatus: vi.fn<() => Promise<RemoteScriptStatus>>(),
  pluginHostStates: vi.fn<() => PluginHostWrapperState[]>(),
  deviceInstallStatus: vi.fn<() => Promise<DeviceInstallStatus>>(),
}));

// The real ones read the developer's running Live and User Library.
vi.mock(
  import("#src/mcp-server/rpc/remote-script/remote-script-client.ts"),
  async (original) => ({ ...(await original()), remoteScriptPing }),
);

vi.mock(
  import("#src/mcp-server/rpc/remote-script/remote-script-status.ts"),
  () => ({ remoteScriptStatus }),
);

vi.mock(
  import("#src/portal/setup/plugin-host/plugin-host-part.ts"),
  async (original) => ({ ...(await original()), pluginHostStates }),
);

vi.mock(
  import("#src/mcp-server/rpc/device-install/device-install-status.ts"),
  () => ({ deviceInstallStatus }),
);

const getDir = useTempConfigDir();

beforeEach(() => {
  remoteScriptPing.mockReset();
  remoteScriptStatus.mockReset();
  pluginHostStates.mockReset().mockReturnValue([]);
  deviceInstallStatus
    .mockReset()
    .mockResolvedValue({ problem: null, state: "same" } as DeviceInstallStatus);
  remoteScriptPing.mockResolvedValue({
    running: true,
    liveVersion: "12.4.0",
    scriptVersion: VERSION,
    scriptBuild: null,
    scriptCommit: null,
    userLibrary: null,
    otherOnPort: null,
  });
  remoteScriptStatus.mockResolvedValue(currentRemoteScriptStatus());
});

/**
 * Run the full enrichment chain over a ppal-connect call.
 * @param overrides - Device settings to override the defaults
 * @param args - The ppal-connect args
 * @param response - What the device's own connect returns
 * @returns The text of every content block, in order
 */
async function enrichedBlocks(
  overrides: Partial<ConnectEnrichmentConfig> = {},
  args: object = {},
  response = connectResponse(),
): Promise<string[]> {
  const config: ConnectEnrichmentConfig = {
    notation: DEFAULT_NOTATION,
    smallModelMode: false,
    projectContext: "",
    ...overrides,
  };

  const result = await enrichConnect(fakeInnerCall(response), () => config)(
    "ppal-connect",
    args,
  );

  return result.content.map((block) => block.text);
}

describe("enrichConnect", () => {
  it("appends every block in order: notice, skills, project, global, memory, next step", async () => {
    writeFileSync(join(getDir(), "context.md"), "I make ambient techno.");
    rememberMemory({
      name: "hates-quantized-hats",
      description: "Dislikes rigidly quantized hi-hats",
      body: "Apply swing to hi-hats by default.",
    });

    const blocks = await enrichedBlocks({ projectContext: "House track." });

    expect(blocks).toHaveLength(8); // the connect result itself, then seven
    expect(blocks[1]).toContain("remoteScript:");
    expect(blocks[2]).toContain("read all of it before you reply");
    expect(blocks[3]).toContain("Producer Pal Skills");
    expect(blocks[4]).toContain("Project context (this Live Set):");
    expect(blocks[5]).toContain("Global context (all projects):");
    expect(blocks[6]).toContain("Memory index");
    expect(blocks[6]).toContain("Read an entry before work it covers");
    expect(blocks[6]).toContain("rewrite that entry now, even unasked");
    expect(blocks[7]).toContain("Report the connection status");
  });

  it("puts the portal version line right after the connect result, before the skills", async () => {
    const blocks = await enrichedBlocks({ portalVersion: "1.0.0" });

    expect(blocks[1]).toContain("portalVersion: 1.0.0");
    expect(blocks[4]).toContain("Producer Pal Skills");
    expect(blocks.at(-1)).toContain("Report the connection status");
  });

  it("serves a Codex call in parts that fit under its cut", async () => {
    const first = await enrichedBlocks({ codexCall: true });

    expect(first[0]).toContain("(Connecting: part 1 of");
    expect(first[0]?.length).toBeLessThanOrEqual(CODEX_PART_LIMITS.skills + 40);
    expect(first.at(-1)).toContain('call ppal-connect with {"page": 2}');
    expect(first.some((block) => block.includes("read all of it"))).toBe(false);

    const last = await enrichedBlocks({ codexCall: true }, { page: 99 });

    expect(last.at(-1)).toContain("Report the connection status");
    expect(last.at(-1)).not.toContain("config.toml");
  });

  it("serves a client that needs parts the Skills first, with no overview or notice", async () => {
    const first = await enrichedBlocks({ pagedConnect: true });

    expect(first[0]).toContain("(Connecting: part 1 of");
    expect(first[0]).toContain("Producer Pal Skills");
    expect(first.at(-1)).toContain('call ppal-connect with {"page": 2}');
    expect(first.some((block) => block.includes("read all of it"))).toBe(false);

    const last = await enrichedBlocks({ pagedConnect: true }, { page: 99 });

    expect(last.at(-1)).toContain("Report the connection status");
    expect(last.some((block) => block.includes("read all of it"))).toBe(false);
  });

  describe("parts for a Set with the most tracks connect lists", () => {
    const name = (i: number): string =>
      `Lead "Supersaw" — Bus ${i} ${"long name ".repeat(9)}`;
    const tracks = (count: number, prefix: string): object[] =>
      Array.from({ length: count }, (_, i) => ({
        path: `${prefix}${i}`,
        name: name(i),
      }));
    const overview = toCompactJSLiteral({
      connected: true,
      producerPalVersion: VERSION,
      abletonLiveVersion: "12.4.0",
      liveSet: {
        name: name(0),
        tempo: 120,
        timeSignature: "4/4",
        sceneCount: 500,
        regularTrackCount: 256,
        returnTrackCount: 12,
        tracks: tracks(256, "t"),
        returnTracks: tracks(12, "rt"),
        isPlaying: true,
        scale: "C# Harmonic Minor",
        scalePitches: "C#,D#,E,F#,G#,A,C",
      },
    });

    // Vibe moves a result over 16,000 characters to a file. Codex keeps about
    // 10,000 tokens, at about 4 characters a token.
    it.each([
      {
        client: "Vibe",
        config: { pagedConnect: true },
        limits: VIBE_PART_LIMITS,
        limit: 16_000,
      },
      {
        client: "Codex",
        config: { codexCall: true },
        limits: CODEX_PART_LIMITS,
        limit: 40_000,
      },
    ])(
      "fits every $client part under its cut, overview and next step included",
      async ({ config, limits, limit }) => {
        remoteScriptStatus.mockResolvedValue(
          currentRemoteScriptStatus({
            installedVersion: "0.0.1",
            updateAvailable: true,
          }),
        );
        // One paragraph that leaves the Skills' last part nearly full.
        const settings = {
          ...config,
          portalVersion: "1.0.0",
          projectContext: "c".repeat(limits.skills - 100),
        };
        const texts: string[] = [];
        let count = 1;

        for (let page = 1; page <= count; page++) {
          const blocks = await enrichedBlocks(
            settings,
            { page },
            {
              content: [{ type: "text", text: overview }],
            },
          );
          const result = JSON.stringify({
            content: blocks.map((text) => ({ type: "text", text })),
          });

          count = Number(/part \d+ of (\d+)/.exec(blocks[0] ?? "")?.[1]);
          expect(blocks[0]).toContain(`(Connecting: part ${page} of ${count})`);
          expect(Buffer.byteLength(result)).toBeLessThanOrEqual(limit);
          texts.push(
            ...blocks.filter(
              (b) => !b.startsWith("Connecting: part") && b !== CONTINUES,
            ),
          );
        }

        expect(texts[0]).toContain("Producer Pal Skills");
        expect(texts.at(-1)).toContain("Report the connection status");
        expect(
          texts.join("").replaceAll(/\(Connecting: part \d+ of \d+\)\n\n/g, ""),
        ).toContain(overview);
      },
    );
  });

  it("answers a Codex version check whole", async () => {
    const blocks = await enrichedBlocks(
      { codexCall: true },
      { versionCheck: true },
    );

    expect(blocks.some((block) => block.includes("Connecting: part"))).toBe(
      false,
    );
  });

  it("puts the remote script line after the portal line and before the skills", async () => {
    remoteScriptStatus.mockResolvedValue(
      currentRemoteScriptStatus({
        installedVersion: "0.0.1",
        updateAvailable: true,
      }),
    );

    const blocks = await enrichedBlocks({ portalVersion: "1.0.0" });

    expect(blocks[1]).toContain("portalVersion: 1.0.0");
    expect(blocks[2]).toContain("remoteScript:");
    expect(blocks[4]).toContain("Producer Pal Skills");
  });

  it("pings the remote script once per connect, for the skills and the notice together", async () => {
    await enrichedBlocks();

    expect(remoteScriptPing).toHaveBeenCalledOnce();
  });

  it("gives just the version when the script is current", async () => {
    const blocks = await enrichedBlocks();

    expect(blocks).toContain(`remoteScript: v${VERSION} running`);
  });

  describe("the install pointer in the remote script line", () => {
    const NOT_INSTALLED = {
      installed: false,
      installedVersion: null,
      running: false,
      runningVersion: null,
    };

    /**
     * @param overrides - Device settings to override the defaults
     * @returns The remote script line
     */
    async function lineFor(
      overrides: Partial<ConnectEnrichmentConfig>,
    ): Promise<string | undefined> {
      remoteScriptStatus.mockResolvedValue(
        currentRemoteScriptStatus(NOT_INSTALLED),
      );

      const blocks = await enrichedBlocks(overrides);

      return blocks.find((block) => block.startsWith("remoteScript:"));
    }

    it("names ppal-manage when the toolset has it", async () => {
      expect(await lineFor({})).toContain("ppal-manage");
      expect(
        await lineFor({ tools: ["ppal-connect", "ppal-manage"] }),
      ).toContain("ppal-manage");
    });

    it("names the Chat UI when the toolset leaves ppal-manage out", async () => {
      const line = await lineFor({ tools: ["ppal-connect"] });

      expect(line).toContain("Chat UI");
      expect(line).not.toContain("ppal-manage");
    });

    it("names the Chat UI in small-model mode", async () => {
      const line = await lineFor({ smallModelMode: true });

      expect(line).toContain("Chat UI");
      expect(line).not.toContain("ppal-manage");
    });
  });

  describe("version drift in small-model mode", () => {
    it.each([
      {
        name: "the installed copy is behind",
        status: { installedVersion: "0.0.1", updateAvailable: true },
      },
      { name: "Live runs another copy", status: { runningVersion: "0.0.1" } },
    ])("is not mentioned when $name", async ({ status }) => {
      remoteScriptStatus.mockResolvedValue(currentRemoteScriptStatus(status));

      const small = await enrichedBlocks({ smallModelMode: true });
      const standard = await enrichedBlocks({ smallModelMode: false });

      expect(small[1]).toBe(
        `remoteScript: v${status.runningVersion ?? VERSION} running`,
      );
      expect(standard[1]).toContain("versionCheck: true");
    });

    it("leaves the version check without a new-chat line", async () => {
      remoteScriptStatus.mockResolvedValue(
        currentRemoteScriptStatus({
          installedVersion: "0.0.1",
          updateAvailable: true,
        }),
      );

      const blocks = await enrichedBlocks(
        { smallModelMode: true },
        {
          versionCheck: true,
        },
      );

      expect(blocks).toHaveLength(2);
      expect(blocks).not.toContain(UP_TO_DATE_NEW_CHAT);
    });
  });

  it("adds no portal line for a request that did not come through a portal", async () => {
    const blocks = await enrichedBlocks();

    expect(blocks.some((block) => block.includes("portalVersion"))).toBe(false);
  });

  // The next step reacts to the context and memory carried by the blocks before
  // it, and reads as the response's final word. Compose it anywhere but
  // outermost and it lands mid-response, ahead of the very blocks it describes —
  // which is exactly the bug that moving it out of V8's connect() result fixed.
  it("puts the next step LAST even when every other block is absent", async () => {
    const blocks = await enrichedBlocks();

    expect(blocks.at(-1)).toContain("Report the connection status");
  });

  it("marks a user with no global context and no memories as new", async () => {
    const blocks = await enrichedBlocks();

    expect(blocks.at(-1)).toContain("nothing is saved about them yet");
  });

  // The project blob reaches the next step by a different route than the other
  // two layers — it's a device config value, not a file — so only the composed
  // chain proves it arrives at all. Get this wiring wrong and the report claims
  // project context is empty when the user has written pages of it.
  it("reports the empty layers, project context included", async () => {
    const blocks = await enrichedBlocks();

    expect(blocks.at(-1)).toContain(
      "Currently empty: project context, global context, memory.",
    );
  });

  it("leaves a filled project blob out of the empty-layer report", async () => {
    const blocks = await enrichedBlocks({ projectContext: "House track." });

    expect(blocks.at(-1)).toContain("Currently empty: global context, memory.");
  });

  it("drops the new-user marker once a memory exists, and keeps the next step last", async () => {
    rememberMemory({
      name: "prefers-dark-techno",
      description: "Default genre for new material",
      body: "Dark, hypnotic techno around 138 BPM.",
    });

    const blocks = await enrichedBlocks();

    expect(blocks.at(-1)).not.toContain("nothing is saved about them yet");
    expect(blocks.at(-1)).toContain("Report the connection status");
  });

  // The result's marker and the Skill's paragraph come from one check, so each
  // appears exactly when the other does.
  it("sends the New user paragraph only with the new-user marker", async () => {
    const PARAGRAPH = "**New user** (connect says";
    const MARKER = "nothing is saved about them yet";

    const newUser = await enrichedBlocks();

    expect(newUser[3]).toContain(PARAGRAPH);
    expect(newUser.at(-1)).toContain(MARKER);

    rememberMemory({
      name: "prefers-dark-techno",
      description: "Default genre for new material",
      body: "Dark, hypnotic techno around 138 BPM.",
    });

    const known = await enrichedBlocks();

    expect(known[3]).toContain("## Context & Memory");
    expect(known[3]).not.toContain(PARAGRAPH);
    expect(known.at(-1)).not.toContain(MARKER);
  });

  describe("versionCheck", () => {
    const CHECK = { versionCheck: true };

    it("keeps only the connect result, the portal line, the script line and the new-chat line", async () => {
      writeFileSync(join(getDir(), "context.md"), "I make ambient techno.");

      const blocks = await enrichedBlocks(
        { portalVersion: VERSION, projectContext: "House track." },
        CHECK,
      );

      expect(blocks).toHaveLength(4);
      expect(blocks[1]).toBe(`portalVersion: ${VERSION}`);
      expect(blocks[2]).toBe(`remoteScript: v${VERSION} running`);
      expect(blocks[3]).toBe(UP_TO_DATE_NEW_CHAT);
    });

    it("pings the remote script and reads its status once", async () => {
      await enrichedBlocks({}, CHECK);

      expect(remoteScriptPing).toHaveBeenCalledOnce();
      expect(remoteScriptStatus).toHaveBeenCalledOnce();
    });

    it("treats versionCheck false as a full connect", async () => {
      const blocks = await enrichedBlocks({}, { versionCheck: false });

      expect(blocks.at(-1)).toContain("Report the connection status");
      expect(blocks).not.toContain(UP_TO_DATE_NEW_CHAT);
    });

    it("suggests a new chat when there is no portal", async () => {
      const blocks = await enrichedBlocks({}, CHECK);

      expect(blocks).toHaveLength(3);
      expect(blocks.at(-1)).toBe(UP_TO_DATE_NEW_CHAT);
    });

    it("names a companion device to install after the script line, with no new-chat line", async () => {
      pluginHostStates.mockReturnValue([
        { name: "PPal Plug-in Effect", path: "/lib/e.amxd", state: "differs" },
      ]);

      const blocks = await enrichedBlocks({}, CHECK);

      expect(blocks).toHaveLength(3);
      expect(blocks[1]).toMatch(/^remoteScript: /);
      expect(blocks[2]).toMatch(
        /^companionDevices: PPal Plug-in Effect differs/,
      );
    });

    it.each([
      {
        name: "the script is not installed",
        status: { installed: false, installedVersion: null, running: false },
      },
      {
        name: "the script is installed but not running",
        status: { running: false, runningVersion: null },
      },
      {
        name: "the installed script is behind",
        status: { installedVersion: "0.0.1", updateAvailable: true },
      },
      {
        name: "Live runs another copy than the installed one",
        status: { runningVersion: "0.0.1" },
      },
      {
        name: "another program answers on the port",
        status: { running: false, otherOnPort: 3350 },
      },
    ])(
      "still says what is wrong, with no new-chat line, when $name",
      async ({ status }) => {
        remoteScriptStatus.mockResolvedValue(currentRemoteScriptStatus(status));

        const blocks = await enrichedBlocks({}, CHECK);

        expect(blocks).toHaveLength(2);
        expect(blocks[1]).toMatch(/^remoteScript: /);
        expect(blocks).not.toContain(UP_TO_DATE_NEW_CHAT);
      },
    );

    it("gives no new-chat line when the remote script status can't be read", async () => {
      remoteScriptStatus.mockRejectedValue(new Error("no library"));

      const blocks = await enrichedBlocks({}, CHECK);

      expect(blocks).toHaveLength(1);
    });

    it.each([
      { name: "older than the device", portalVersion: "1.0.0" },
      { name: "newer than the device", portalVersion: "99.0.0" },
    ])(
      "gives no new-chat line when the portal is $name",
      async ({ portalVersion }) => {
        const blocks = await enrichedBlocks({ portalVersion }, CHECK);

        expect(blocks[1]).toContain(`portalVersion: ${portalVersion}`);
        expect(blocks).not.toContain(UP_TO_DATE_NEW_CHAT);
      },
    );

    it("puts the update-the-portal advice in the portal line when the portal is older", async () => {
      const blocks = await enrichedBlocks({ portalVersion: "1.0.0" }, CHECK);

      expect(blocks[1]).toContain("The portal is older than the device");
    });
  });
});
