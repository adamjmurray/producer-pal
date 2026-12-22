// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for the unit a number is read in when it sets a hosted plug-in's
 * param. Uses Serum 2, whose envelope times show ms below a second and s above
 * ("Env 1 Decay" starts at "1.00 s", "Env 1 Release" at "15 ms"), so it skips
 * on a machine without it. The last suite uses u-he ColourCopy, whose "Time
 * Base" shows note fractions ("1/8 dot") and seconds (".1s"); it skips without
 * it too.
 *
 * Needs the wrappers installed (`npm run install:plugin-host`) and the remote
 * script.
 *
 * Uses: e2e-test-set (adds its own MIDI track)
 *
 * Run with: npm run e2e:mcp -- e2e/mcp/device/create/hosted/ppal-create-device-hosted-units.test.ts
 */
import { describe, expect, it } from "vitest";
import { hasVst3 } from "#evals/scenarios/run-env/has-vst3.ts";
import { setupMcpTestContext } from "../../../mcp-test-helpers";
import { hostedPluginHelpers } from "../../helpers/hosted-plugin-test-helpers";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../helpers/remote-script-test-helpers";

// The search lands on the closest value the param shows, not the exact one.
const TOLERANCE = 0.05;

describe.skipIf(!REMOTE_SCRIPT_E2E || !hasVst3("Serum2.vst3"))(
  "hosted plug-in param units",
  () => {
    requireRemoteScript();

    const ctx = setupMcpTestContext();
    const { call, hostOnNewTrack, readDevice } = hostedPluginHelpers(ctx);

    /**
     * Set one param, then read what the plug-in shows for it.
     * @param path - The hosted device
     * @param name - The param's name
     * @param value - The value to send
     * @returns The display's number and unit
     */
    async function setAndRead(
      path: string,
      name: string,
      value: string,
    ): Promise<{ number: number; unit: string }> {
      await call("ppal-update-device", { path, params: [{ name, value }] });

      const [param] = (await readDevice(path, name)).parameters ?? [];
      const match = /^([\d.]+)\s*(\S+)$/.exec(String(param?.value));

      expect(
        match,
        `"${String(param?.value)}" is a number and a unit`,
      ).not.toBe(null);

      return { number: Number(match?.[1]), unit: String(match?.[2]) };
    }

    /**
     * @param actual - The number shown
     * @param wanted - The number asked for
     */
    function expectNear(actual: number, wanted: number): void {
      expect(Math.abs(actual - wanted)).toBeLessThanOrEqual(wanted * TOLERANCE);
    }

    it("reads a bare number in seconds on a param showing seconds", async () => {
      const { path } = await hostOnNewTrack("Serum 2");
      const [before] = (await readDevice(path, "Env 1 Decay")).parameters ?? [];

      expect(before?.value).toMatch(/ s$/);

      const shown = await setAndRead(path, "Env 1 Decay", "2");

      expect(shown.unit).toBe("s");
      expectNear(shown.number, 2);
    });

    it("reads a bare number in ms on a param showing ms", async () => {
      const { path } = await hostOnNewTrack("Serum 2");
      const [before] =
        (await readDevice(path, "Env 1 Release")).parameters ?? [];

      expect(before?.value).toMatch(/ ms$/);

      const shown = await setAndRead(path, "Env 1 Release", "40");

      expect(shown.unit).toBe("ms");
      expectNear(shown.number, 40);
    });

    it("reads a number with a unit as written, whatever the param shows", async () => {
      const { path } = await hostOnNewTrack("Serum 2");
      // Shows seconds, asked in ms.
      const decay = await setAndRead(path, "Env 1 Decay", "500 ms");

      expect(decay.unit).toBe("ms");
      expectNear(decay.number, 500);

      // Shows ms, asked in seconds.
      const release = await setAndRead(path, "Env 1 Release", "2 s");

      expect(release.unit).toBe("s");
      expectNear(release.number, 2);
    });

    it("says a number with a unit landed elsewhere when it is out of range", async () => {
      const { path } = await hostOnNewTrack("Serum 2");
      const result = await call<{ params?: unknown[] }>("ppal-update-device", {
        path,
        params: [{ name: "Env 1 Release", value: "999 s" }],
      });

      expect(result.params).toStrictEqual([
        {
          id: expect.stringMatching(/^h\d+$/),
          name: "Env 1 Release",
          value: expect.stringMatching(/ m?s$/),
          detail: expect.stringMatching(
            /^only goes from .+ to .+ s, so 999 s was set to the nearest valid value$/,
          ),
        },
      ]);
    });

    it("adds no detail when a number with a unit lands as asked", async () => {
      const { path } = await hostOnNewTrack("Serum 2");
      const result = await call<{ params?: unknown[] }>("ppal-update-device", {
        path,
        params: [
          { name: "Env 1 Decay", value: "500 ms" },
          { name: "Env 1 Release", value: "2 s" },
        ],
      });

      expect(result.params).toStrictEqual([
        {
          id: expect.stringMatching(/^h\d+$/),
          name: "Env 1 Decay",
          value: expect.any(String),
        },
        {
          id: expect.stringMatching(/^h\d+$/),
          name: "Env 1 Release",
          value: expect.any(String),
        },
      ]);
    });

    // The number alone is in range, so this used to write 50 ms without a word.
    it("refuses a unit the param doesn't show, changing nothing", async () => {
      const { path } = await hostOnNewTrack("Serum 2");
      const before = (await readDevice(path, "Env 1 Decay")).parameters?.[0]
        ?.value;
      const result = await ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { path, params: [{ name: "Env 1 Decay", value: "50 %" }] },
      });

      expect(JSON.stringify(result)).toContain(
        "not set: wrong unit: the param shows",
      );
      expect(
        (await readDevice(path, "Env 1 Decay")).parameters?.[0]?.value,
      ).toBe(before);
    });

    // A param with no -inf to show used to get -70 dB, whatever its floor.
    it("sets -inf dB to the lowest dB value the param shows", async ({
      skip,
    }) => {
      const { path } = await hostOnNewTrack("Serum 2");
      let name: string | undefined;

      for (const search of ["Vol", "Level", "Gain", "Master"]) {
        const found = (await readDevice(path, search)).parameters?.find(
          (param) => String(param.value).endsWith(" dB"),
        );

        name = found?.name;

        if (name != null) {
          break;
        }
      }

      skip(name == null, "no Serum 2 param shows dB");

      // Past the bottom, so it lands on the lowest dB value.
      const lowest = (
        await call<{ params: { value: string }[] }>("ppal-update-device", {
          path,
          params: [{ name, value: "-999 dB" }],
        })
      ).params[0]?.value;
      const entry = (
        await call<{ params: { value: string; detail?: string }[] }>(
          "ppal-update-device",
          { path, params: [{ name, value: "-inf dB" }] },
        )
      ).params[0];

      // Serum 2 shows its floor as "-∞ dB".
      if (/^[-−](inf|∞)/i.test(String(entry?.value))) {
        expect(entry?.detail).toBeUndefined();
      } else {
        expect(entry?.value).toBe(lowest);
        expect(entry?.detail).toBe(
          "no -inf on this param; set to its lowest value",
        );
      }
    });
  },
);

describe.skipIf(!REMOTE_SCRIPT_E2E || !hasVst3("ColourCopy.vst3"))(
  "hosted plug-in param mixing note fractions and seconds",
  () => {
    requireRemoteScript();

    const ctx = setupMcpTestContext();
    const { hostOnNewTrack, readDevice } = hostedPluginHelpers(ctx);

    /**
     * @param path - The hosted device
     * @returns What "Time Base" shows
     */
    async function timeBase(path: string): Promise<string | undefined> {
      return (await readDevice(path, "Time Base")).parameters?.[0]?.value;
    }

    /**
     * @param path - The hosted device
     * @param value - The value to send
     * @returns The tool's raw result
     */
    async function write(path: string, value: string) {
      return ctx.client!.callTool({
        name: "ppal-update-device",
        arguments: { path, params: [{ name: "Time Base", value }] },
      });
    }

    it("refuses Hz, naming only the seconds it shows, changing nothing", async () => {
      const { path } = await hostOnNewTrack("ColourCopy");
      const before = await timeBase(path);
      const result = await write(path, "440 Hz");

      expect(JSON.stringify(result)).toContain(
        "not set: wrong unit: the param shows s, not Hz",
      );
      expect(await timeBase(path)).toBe(before);
    });

    it("still sets a note fraction as shown", async () => {
      const { path } = await hostOnNewTrack("ColourCopy");

      await write(path, "1/8");

      expect(await timeBase(path)).toBe("1/8");
    });

    it("still sets a time in the unit it shows", async () => {
      const { path } = await hostOnNewTrack("ColourCopy");
      const result = await write(path, "0.1 s");

      expect(JSON.stringify(result)).not.toContain("not set:");
      expect(await timeBase(path)).toMatch(/s$/);
    });
  },
);
