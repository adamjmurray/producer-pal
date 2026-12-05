// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E test that Producer Pal still knows which device and track are its own
 * after a hosted plug-in's params are written. The code that runs after a
 * wrapper's delayed reply builds objects that take the wrapper for "this
 * device"; reused for the host lookup, they made a duplicate drop the plug-in
 * from the copy and a delete refuse the plug-in's track as Producer Pal's.
 *
 * Uses Serum 2, so it skips on a machine without it. Needs the wrappers
 * installed (`npm run install:plugin-host`) and the remote script.
 *
 * Uses: e2e-test-set (adds its own MIDI track)
 *
 * Run with: npm run e2e:mcp -- ppal-host-track-after-hosted-write
 */
import { describe, expect, it } from "vitest";
import { hasVst3 } from "#evals/scenarios/run-env/has-vst3.ts";
import {
  getToolErrorMessage,
  setupMcpTestContext,
} from "../../../mcp-test-helpers";
import {
  type HostedDevice,
  hostedPluginHelpers,
} from "../../helpers/hosted-plugin-test-helpers";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../helpers/remote-script-test-helpers";

interface TrackEntry {
  id: string;
  path: string;
  hasProducerPalDevice?: boolean;
}

describe.skipIf(!REMOTE_SCRIPT_E2E || !hasVst3("Serum2.vst3"))(
  "host track after a hosted plug-in write",
  () => {
    requireRemoteScript();

    const ctx = setupMcpTestContext();
    const { call, hostOnNewTrack } = hostedPluginHelpers(ctx);

    it("duplicates and deletes the plug-in's track, and still guards its own", async () => {
      const { track, path } = await hostOnNewTrack("Serum 2");
      const { id } = await call<HostedDevice>("ppal-read-device", { path });

      // Address the wrapper by id from here on, as the failing calls did.
      const { parameters = [] } = await call<HostedDevice>("ppal-read-device", {
        id,
        include: ["param-values"],
        paramSearch: "Level",
      });

      expect(parameters.length).toBeGreaterThanOrEqual(2);

      const written = parameters.slice(0, 2);

      // Both must reach the wrapper: a refused write never waits on its reply.
      expect(
        await call("ppal-update-device", {
          id,
          params: written.map((param) => ({ id: param.id, value: "50" })),
        }),
      ).toStrictEqual({
        id,
        path,
        params: written.map((param) => ({ id: param.id, name: param.name })),
      });

      const copy = await call<{ id: string; path: string; detail?: string }>(
        "ppal-duplicate",
        { type: "track", path: `t${track}` },
      );

      expect(copy.detail).toBeUndefined();

      // The copy's wrapper answers a moment after it loads.
      await expect
        .poll(
          async () =>
            await call<HostedDevice>("ppal-read-device", {
              path: `${copy.path}/${path.split("/").at(-1)}`,
            }),
          { timeout: 15_000 },
        )
        .toMatchObject({ type: "instrument: Serum 2", hosted: true });

      const { tracks } = await call<{ tracks: TrackEntry[] }>(
        "ppal-read-live-set",
        { include: ["tracks"] },
      );
      const host = tracks.find((entry) => entry.hasProducerPalDevice);

      expect(host).toBeDefined();
      expect(host?.path).not.toBe(`t${track}`);

      const refused = await ctx.client!.callTool({
        name: "ppal-delete",
        arguments: { type: "track", id: host?.id },
      });

      expect(getToolErrorMessage(refused)).toContain(
        "which hosts the Producer Pal device",
      );

      // The copy first, so the source keeps its index.
      for (const target of [copy.path, `t${track}`]) {
        expect(
          await call("ppal-delete", { type: "track", path: target }),
        ).toStrictEqual({ id: expect.any(String), deletedPath: target });
      }
    });
  },
);
