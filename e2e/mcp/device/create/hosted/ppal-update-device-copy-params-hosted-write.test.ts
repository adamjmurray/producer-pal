// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E test for ppal-update-device with both copyParamsFrom and params on a
 * hosted plug-in: the param the call names must hold the call's value, not the
 * copied one. A copy only carries a wrapper's slots, so the param is driven by
 * a slot (mapped through a clip envelope) on both hosts. The source's clip
 * plays so its slots read as the envelope values. Uses Serum 2 ("Env 1 Decay"
 * shows seconds, "Env 1 Release" shows ms below a second), so it skips on a
 * machine without it.
 *
 * Needs the wrappers installed (`npm run install:plugin-host`) and the remote
 * script.
 *
 * Uses: e2e-test-set (adds its own MIDI tracks)
 *
 * Run with: npm run e2e:mcp -- e2e/mcp/device/create/hosted/ppal-update-device-copy-params-hosted-write.test.ts
 */
import { describe, expect, it } from "vitest";
import { hasVst3 } from "#evals/scenarios/run-env/has-vst3.ts";
import { setupMcpTestContext, sleep } from "../../../mcp-test-helpers";
import { hostedPluginHelpers } from "../../helpers/hosted-plugin-test-helpers";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../helpers/remote-script-test-helpers";

const DECAY = "Env 1 Decay";
const RELEASE = "Env 1 Release";

// The search lands on the closest value the param shows, not the exact one.
const TOLERANCE = 0.05;

describe.skipIf(!REMOTE_SCRIPT_E2E || !hasVst3("Serum2.vst3"))(
  "ppal-update-device copyParamsFrom with params on a hosted plug-in",
  () => {
    requireRemoteScript();

    const ctx = setupMcpTestContext();
    const { call, hostOnNewTrack, readDevice } = hostedPluginHelpers(ctx);

    /**
     * Host Serum 2 on a new track, with a clip whose envelopes map Decay and
     * Release to the first two slots.
     * @param decay - The decay envelope's value, in the plug-in's units
     * @param release - The release envelope's value
     * @returns The device's path and the clip's id
     */
    async function hostWithEnvelopes(
      decay: string,
      release: string,
    ): Promise<{ path: string; clipId: string }> {
      const { track, path } = await hostOnNewTrack("Serum 2");
      const clip = await call<{ id: string }>("ppal-create-clip", {
        path: `t${track}/s0`,
        notes: "C3 1|1",
        length: "4bar",
      });

      await call("ppal-update-clip", {
        id: clip.id,
        envelopes: `${path}/${DECAY}: 1|1 (${decay})\n${path}/${RELEASE}: 1|1 (${release})`,
      });

      return { path, clipId: clip.id };
    }

    /**
     * What the plug-in shows for a param, in ms.
     * @param path - The hosted device
     * @param name - The param's name
     * @returns The display as ms, or NaN when it isn't a time
     */
    async function shownMs(path: string, name: string): Promise<number> {
      const [param] = (await readDevice(path, name)).parameters ?? [];
      const match = /^([\d.]+)\s*(ms|s)$/.exec(String(param?.value));

      return match == null
        ? Number.NaN
        : Number(match[1]) * (match[2] === "s" ? 1000 : 1);
    }

    /**
     * Wait until a param shows about a time.
     * @param path - The hosted device
     * @param name - The param's name
     * @param ms - The time wanted
     * @returns What it showed last, in ms
     */
    async function waitForMs(
      path: string,
      name: string,
      ms: number,
    ): Promise<number> {
      let shown = Number.NaN;

      for (let attempt = 0; attempt < 30; attempt++) {
        shown = await shownMs(path, name);

        if (Math.abs(shown - ms) <= ms * TOLERANCE) {
          break;
        }

        await sleep(200);
      }

      return shown;
    }

    /**
     * @param actual - The time shown, in ms
     * @param wanted - The time asked for, in ms
     */
    function expectNear(actual: number, wanted: number): void {
      expect(Math.abs(actual - wanted)).toBeLessThanOrEqual(wanted * TOLERANCE);
    }

    it("keeps the value the call names and takes the rest from the source", async () => {
      const source = await hostWithEnvelopes("2 s", "300 ms");
      const target = await hostWithEnvelopes("1 s", "50 ms");

      try {
        await call("ppal-playback", {
          action: "play-session-clips",
          id: source.clipId,
        });

        // The source's slots now read as its envelopes.
        expectNear(await waitForMs(source.path, DECAY, 2000), 2000);
        expectNear(await waitForMs(source.path, RELEASE, 300), 300);

        const result = await call<{
          copied?: { params: number; skipped?: string[] };
          params?: { name: string; ok?: false }[];
        }>("ppal-update-device", {
          path: target.path,
          copyParamsFrom: source.path,
          params: [{ name: DECAY, value: "4" }],
        });

        expect(result.copied?.params).toBeGreaterThan(0);
        // Decay's slot is left alone: its change would reach the plug-in
        // after the call's own write.
        expect(result.copied?.skipped).toStrictEqual([
          `Slot 001: drives ${DECAY}, which the call names`,
        ]);
        expect(result.params).toStrictEqual([
          expect.objectContaining({ name: DECAY }),
        ]);
        expect(result.params?.[0]?.ok).not.toBe(false);

        // The named param holds the call's 4 s, not the source's 2 s.
        expectNear(await waitForMs(target.path, DECAY, 4000), 4000);

        // What the call left alone came from the source: 300 ms, not 15 ms.
        expectNear(await waitForMs(target.path, RELEASE, 300), 300);
      } finally {
        await call("ppal-playback", { action: "stop-all-session-clips" });
      }
    }, 90_000);
  },
);
