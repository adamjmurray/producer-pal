// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E test that `this_device ...` paths in ppal-live-api keep meaning Producer
 * Pal's own device after hosted plug-in params are written. An object built
 * after a wrapper's delayed reply takes the wrapper for "this device", and a
 * pooled one kept doing so for later calls. Also checks that goto and set-path
 * refuse a this_device target, which can't be routed.
 *
 * Uses Serum 2, so it skips on a machine without it. Needs the wrappers
 * installed (`npm run install:plugin-host`) and the remote script.
 *
 * Uses: e2e-test-set (adds its own MIDI track)
 *
 * Run with: npm run e2e:mcp -- ppal-live-api-this-device-after-hosted-write
 */
import { beforeEach, describe, expect, it } from "vitest";
import { hasVst3 } from "#evals/scenarios/run-env/has-vst3.ts";
import {
  getToolErrorMessage,
  isToolError,
  setConfig,
  setupMcpTestContext,
} from "../../../mcp-test-helpers";
import { hostedPluginHelpers } from "../../helpers/hosted-plugin-test-helpers";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../helpers/remote-script-test-helpers";

const ROUNDS = 4;

interface LiveApiResult {
  path: string;
  id: string;
}

describe.skipIf(!REMOTE_SCRIPT_E2E || !hasVst3("Serum2.vst3"))(
  "ppal-live-api this_device after a hosted plug-in write",
  () => {
    requireRemoteScript();

    const ctx = setupMcpTestContext();
    const { call, hostOnNewTrack, readDevice } = hostedPluginHelpers(ctx);

    /**
     * Resolve a path with ppal-live-api and say where it landed.
     * @param path - The path to resolve
     * @returns The resolved path and id
     */
    async function resolve(path: string): Promise<LiveApiResult> {
      return await call<LiveApiResult>("ppal-live-api", {
        path,
        operations: [{ type: "exists" }],
      });
    }

    it("resolves this_device paths to Producer Pal after every hosted write", async () => {
      await setConfig({ liveApiEnabled: true });

      const { track, path } = await hostOnNewTrack("Serum 2");
      const { id, parameters = [] } = await readDevice(path, "Level");

      expect(parameters.length).toBeGreaterThanOrEqual(2);

      const written = parameters.slice(0, 2);
      const host = await resolve("this_device");
      const hostTrackPath = host.path.replace(/ devices \d+$/, "");

      // Not the hosted plug-in's track, and a plain device on a track.
      expect(host.path).toMatch(/^live_set tracks \d+ devices \d+$/);
      expect(hostTrackPath).not.toBe(`live_set tracks ${track}`);

      for (let round = 0; round < ROUNDS; round++) {
        // Both writes must reach the wrapper: a refused one never waits on it.
        await call("ppal-update-device", {
          id,
          params: written.map((param) => ({
            id: param.id,
            value: String(30 + round * 10),
          })),
        });

        expect(await resolve("this_device")).toStrictEqual(host);

        const parent = await resolve("this_device canonical_parent");

        expect(parent.path).toBe(hostTrackPath);

        const param = await resolve("this_device parameters 0");

        expect(param.path).toBe(`${host.path} parameters 0`);

        // A second pass, so a pooled object gets reused too.
        expect((await resolve("this_device canonical_parent")).path).toBe(
          hostTrackPath,
        );
      }

      await call("ppal-delete", { type: "track", path: `t${track}` });
    });
  },
);

describe("ppal-live-api refuses to retarget to this_device", () => {
  const ctx = setupMcpTestContext();

  beforeEach(async () => {
    await setConfig({ liveApiEnabled: true });
  });

  it.each([
    ["goto", "this_device"],
    ["goto", "this_device canonical_parent"],
    ["set-path", "this_device parameters 0"],
    ["call-method", "this_device"],
  ])("%s %s", async (type, target) => {
    const operation =
      type === "call-method"
        ? { type, method: "goto", args: [target] }
        : { type, value: target };
    const refused = await ctx.client!.callTool({
      name: "ppal-live-api",
      arguments: { path: "live_set", operations: [operation] },
    });

    expect(isToolError(refused)).toBe(true);
    expect(getToolErrorMessage(refused)).toContain(`to "${target}" is refused`);
  });
});
