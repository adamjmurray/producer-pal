// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E test for a param whose display matches its raw range only at the ends.
 * Looplet's Volume 1-4 run raw -70..6 and read "-inf dB".."6.0 dB", but raw
 * -12 reads 0.1 dB, not -12. A write of -12 must find the raw value that reads
 * -12 dB instead of sending -12 straight through. Its display passes -70 dB
 * well above raw -70, so "-inf" (which parses as -70) must go to the raw end,
 * not search for -70.
 *
 * Live 13 only (Looplet ships with it): the suite skips on Live 12.
 *
 * Run with: npm run e2e:mcp -- device/create/live-13/ppal-update-device-curved-params
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  createMidiTrack,
  createTestDevice,
  type McpTestContext,
  setConfig,
  setupMcpTestContext,
  sleep,
} from "../../../mcp-test-helpers";
import { LIVE_13_OR_NEWER, LIVE_13_TEST_PATH } from "../../../e2e-test-set.ts";
import {
  callForParams,
  readParam,
  readRawParam,
} from "../../helpers/device-param-test-helpers.ts";

// Set inside the describe, so nothing opens the Live 13 Set on Live 12.
let ctx: McpTestContext;

describe.skipIf(!LIVE_13_OR_NEWER)("curved params (Live 13)", () => {
  ctx = setupMcpTestContext({ once: true, liveSetPath: LIVE_13_TEST_PATH });

  // The default e2e tools leave out ppal-live-api, which reads the raw value.
  beforeEach(async () => {
    await setConfig({ liveApiEnabled: true });
  });

  it("writes Looplet's Volume 2 so it reads the dB asked for", async () => {
    const id = await createTestDevice(
      ctx.client!,
      "Looplet",
      `t${await createMidiTrack(ctx.client!)}`,
    );

    for (const target of [-12, -6, 2]) {
      const { entries } = await callForParams(
        ctx.client!,
        "ppal-update-device",
        {
          id,
          params: [{ name: "Volume 2", value: String(target) }],
        },
      );

      await sleep(100);

      const { value } = await readParam(ctx.client!, id, "Volume 2");

      // Labels round to 0.1 dB.
      expect(Math.abs(Number(value) - target)).toBeLessThanOrEqual(0.5);
      // A write that landed where asked reports no "read back as shown".
      expect(entries).toHaveLength(1);
      expect(entries[0]?.detail ?? "").not.toContain("read back as shown");
    }
  });

  it.each(["-inf", "-inf dB"])(
    "writes %s to Looplet's Volume 2 as its raw minimum",
    async (value) => {
      const id = await createTestDevice(
        ctx.client!,
        "Looplet",
        `t${await createMidiTrack(ctx.client!)}`,
      );
      const { entries } = await callForParams(
        ctx.client!,
        "ppal-update-device",
        { id, params: [{ name: "Volume 2", value }] },
      );

      await sleep(100);

      const paramId = String(entries[0]?.id);
      const raw = await readRawParam(ctx.client!, paramId);

      expect(raw.value).toBe(raw.min);
      // The bottom reads "-inf dB", so no "no -inf" detail, and the entry
      // reports what a read shows.
      expect(entries).toStrictEqual([
        {
          id: paramId,
          name: "Volume 2",
          value: (await readParam(ctx.client!, id, "Volume 2")).value,
        },
      ]);
    },
  );
});
