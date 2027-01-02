// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for an Audio Unit hosted in a Producer Pal wrapper. Uses Apple's
 * AUDelay, which every Mac has, as an audio effect. Skips when Live's "Use
 * Audio Units v2" setting is off, because then Live's browser doesn't list it.
 *
 * Needs the wrappers installed (`npm run install:plugin-host`) and the remote
 * script.
 *
 * Uses: e2e-test-set (adds its own MIDI track)
 *
 * Run with: npm run e2e:mcp -- e2e/mcp/device/create/hosted/ppal-create-device-hosted-au.test.ts
 */
import { beforeEach, describe, expect, it } from "vitest";
import { setupMcpTestContext } from "../../../mcp-test-helpers";
import {
  type HostedDevice,
  hostedPluginHelpers,
} from "../../helpers/hosted-plugin-test-helpers";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../helpers/remote-script-test-helpers";

describe.skipIf(!REMOTE_SCRIPT_E2E)("hosted Audio Units", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext();
  const { call, hostOnNewTrack, listPlugins, readParam, readParamOnCopy } =
    hostedPluginHelpers(ctx);

  beforeEach(async ({ skip }) => {
    const plugins = await listPlugins("AUDelay", "AU");

    skip(
      !plugins.some((plugin) => plugin.name === "AUDelay"),
      "Live's browser doesn't list AUDelay: turn on Use Audio Units v2",
    );
  });

  it("reads an AU as the plug-in, with its own params", async () => {
    const { path, format } = await hostOnNewTrack("AUDelay");
    const device = await call<HostedDevice>("ppal-read-device", {
      path,
      include: ["params"],
    });

    expect(device).toStrictEqual(
      expect.objectContaining({
        path,
        type: "audio-effect: AUDelay",
        hosted: true,
        format: "AU",
      }),
    );
    expect(format).toBe("AU");
    expect(device.parameters?.length).toBeGreaterThan(0);
  });

  it("keeps the AU unchanged across a search and a foreign preset id", async () => {
    const { path } = await hostOnNewTrack("AUDelay");
    const name = "Dry/Wet Mix";
    const before = await readParam(path, name);
    const { id } = await call<HostedDevice>("ppal-read-device", {
      path,
      presetSearch: "",
    });

    expect(await readParam(path, name)).toBe(before);
    const refused = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: {
        id,
        preset: "ppal:bank:1:Other:Lead",
        params: [{ name, value: "25" }],
      },
    });

    expect(JSON.stringify(refused)).toMatch(/Unknown preset|no named programs/);
    expect(await readParam(path, name)).toBe(before);
  });

  it("sets a param by its display text, and keeps it after a reload", async () => {
    const { track, path } = await hostOnNewTrack("AUDelay");
    // AUDelay shows its mix as a bare number, 50 by default
    const name = "Dry/Wet Mix";

    await call("ppal-update-device", { path, params: [{ name, value: "25" }] });

    expect(await readParam(path, name)).toBe("25");
    expect(await readParamOnCopy(track, path, name)).toBe("25");
  });

  // The param shows a bare 0-100, so 150 lands on 100 and the entry says why.
  it("sets a number past a param that shows plain numbers to the nearest end", async () => {
    const { path } = await hostOnNewTrack("AUDelay");
    const name = "Dry/Wet Mix";
    const result = await call<{ params?: unknown[] }>("ppal-update-device", {
      path,
      params: [{ name, value: "150" }],
    });

    expect(result.params).toStrictEqual([
      {
        id: expect.stringMatching(/^h\d+$/),
        name,
        value: expect.stringMatching(/^100(\.0+)?$/),
        detail: expect.stringMatching(
          /^only goes from 0(\.0+)? to 100(\.0+)?, so 150 was set to the nearest valid value$/,
        ),
      },
    ]);
    expect(Number(await readParam(path, name))).toBe(100);

    // The param shows no unit, so past its range a percent sign is refused.
    const refused = await ctx.client!.callTool({
      name: "ppal-update-device",
      arguments: { path, params: [{ name, value: "150%" }] },
    });

    expect(JSON.stringify(refused)).toMatch(
      /not set: \\"150%\\" is out of range; the param shows plain numbers from \S+ to \S+, with no unit/,
    );
    expect(Number(await readParam(path, name))).toBe(100);

    // In range, so a percent sign still sets it.
    await call("ppal-update-device", {
      path,
      params: [{ name, value: "30%" }],
    });

    expect(await readParam(path, name)).toBe("30");
  });
});
