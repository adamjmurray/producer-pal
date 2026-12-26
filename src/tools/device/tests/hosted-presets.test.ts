// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import {
  installWrapper,
  registerWrapperDevice,
  infoReply,
} from "./helpers/plugin-host-wrapper-fixtures.ts";
import { readDevice } from "../read/read-device.ts";
import { updateDevice } from "../update/update-device.ts";
import {
  addHostedPresets,
  checkHostedPreset,
  loadHostedPreset,
} from "../../shared/device/helpers/params/hosted-presets.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({ requestNode: vi.fn(), handleNodeResponse: vi.fn() }),
);

const blobs = new Map<string, string>();
const clear = vi.fn();

class TestDict {
  name: string;
  constructor(name?: string) {
    this.name = name ?? "wrapper";
  }

  parse(value: string) {
    blobs.set(this.name, value);
  }

  stringify() {
    return blobs.get(this.name) ?? "{}";
  }

  clear = clear;
  freepeer() {
    blobs.delete(this.name);
  }
}
const id = "device-123";
const path = "t0/d0";
const loaded = "C74_VST3:/Sylenth1 123";
const nexus = "C74_AU:/Nexus 123";
const preset = "ppal:12345678901234567890";
const checked = { expectedLoaded: nexus, preset };
const programs = [
  "",
  "Program 1",
  "BS Wide, deep",
  "BA Big",
  "Soft Bass",
  "Pad",
];
const info = () => infoReply(loaded);

function readState(request: Record<string, unknown>) {
  blobs.set(String(request.transfer), JSON.stringify({ blob: "1.AA" }));

  return { success: true, loaded: nexus, epoch: 7 };
}

const readBank = () => ({ success: true, loaded, programs });

describe("same-track preset audition", () => {
  beforeEach(() => {
    clearMockRegistry();
    vi.stubGlobal("Dict", TestDict);
    vi.clearAllMocks();
    registerWrapperDevice({ path: String(livePath.track(0).device(0)) });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(globalThis.messnamed).mockReset();
  });

  it("auditions every match on the same device, preserving the original program numbers", async () => {
    const heard = installWrapper({
      info,
      programs: readBank,
      program: () => ({ success: true }),
    });
    const page = (await readDevice({ path, presetSearch: "bAsS" })) as {
      presets: Array<{ preset: string; name: string }>;
    };

    expect(page.presets.map((entry) => entry.name)).toStrictEqual([
      "Soft Bass",
      "BS Wide, deep",
      "BA Big",
    ]);

    for (const patch of page.presets) {
      expect(await updateDevice({ id, preset: patch.preset })).toStrictEqual({
        id,
        path,
      });
    }

    expect(
      heard
        .filter((r) => r.op === "program")
        .map((r) => [r.deviceId, r.index, r.expectedName]),
    ).toStrictEqual([
      [id, 5, "Soft Bass"],
      [id, 3, "BS Wide, deep"],
      [id, 4, "BA Big"],
    ]);
    expect(requestNode).not.toHaveBeenCalled();
  });

  it("won't send unknown program ids to Live's browser", async () => {
    const heard = installWrapper({ info, programs: readBank });

    await expect(updateDevice({ path, preset })).rejects.toThrow(
      "Unknown preset",
    );
    expect(heard.some((r) => r.op === "program")).toBe(false);
    expect(requestNode).not.toHaveBeenCalled();
  });

  it("reports a missing bank without changing normal reads", async () => {
    installWrapper({
      info,
      programs: () => ({
        ...readBank(),
        programs: ["Default", "Prog 1", "Program 2"],
      }),
    });
    expect(await readDevice({ path })).not.toHaveProperty("presets");
    expect(await readDevice({ path, presetOffset: 0 })).toStrictEqual(
      expect.objectContaining({
        detail: expect.stringContaining("no named programs"),
      }),
    );
    installWrapper({ info, programs: () => ({ success: false }) });
    await expect(checkHostedPreset(id, preset, null)).rejects.toThrow(
      "Cannot read",
    );
    await expect(checkHostedPreset(id, preset, 0)).rejects.toThrow(
      "Out of time",
    );
    installWrapper({});
    await expect(checkHostedPreset(id, preset, null)).rejects.toThrow("hosted");
    const skipped = { id, ok: false, detail: "gone" };

    await addHostedPresets([skipped, {}], "", 0, null);
    expect(skipped.detail).toBe("gone");
  });

  it("preflights file ids, pages results, and closes the dictionary on a Node failure", async () => {
    installWrapper({
      info: () => infoReply(nexus),
      preset_snapshot: readState,
    });
    vi.mocked(requestNode)
      .mockResolvedValueOnce({
        success: true,
        result: { presets: [], presetCount: 32 },
      })
      .mockResolvedValueOnce({ success: true, result: true })
      .mockResolvedValueOnce({ success: false, error: "bad state" });
    expect(
      await readDevice({ path, presetSearch: "ba", presetOffset: 32 }),
    ).toStrictEqual(expect.objectContaining({ presetCount: 32 }));
    expect(requestNode).toHaveBeenCalledWith(
      "pluginPresets",
      { action: "search", loaded: nexus, search: "ba", offset: 32 },
      expect.any(Number),
    );
    expect(await checkHostedPreset(id, preset, null)).toStrictEqual(checked);
    await expect(loadHostedPreset(id, checked, null)).rejects.toThrow(
      "bad state",
    );
    expect(clear).toHaveBeenCalledOnce();
    expect(blobs.size).toBe(0);
  });

  it("restores prepared state on the same host and never sends a snapshot to the client", async () => {
    const restored: string[] = [];

    installWrapper({
      info: () => infoReply(nexus),
      preset_snapshot: readState,
      preset_restore: (request) => {
        expect(request.deviceId).toBe(id);
        expect(request.expectedLoaded).toBe(nexus);
        expect(request.expectedEpoch).toBe(7);
        restored.push(String(blobs.get(String(request.transfer))));

        return { success: true };
      },
    });
    vi.mocked(requestNode).mockImplementation(async (_route, args) => {
      const input = args as { action: string; dict: string };

      if (input.action === "prepare") {
        expect(blobs.get(input.dict)).toBe(JSON.stringify({ blob: "1.AA" }));
        blobs.set(input.dict, JSON.stringify({ blob: "1.BA" }));
      }

      return { success: true, result: true };
    });
    const result = await updateDevice({ path, preset });

    expect(result).toStrictEqual({ id, path });
    expect(JSON.stringify(result)).not.toContain("blob");
    expect(restored).toStrictEqual([JSON.stringify({ blob: "1.BA" })]);
    expect(blobs.size).toBe(0);
  });

  it("refuses stale snapshots and distinguishes interrupted and unsaved writes", async () => {
    installWrapper({
      preset_snapshot: (request) => ({ ...readState(request), loaded }),
    });
    await expect(loadHostedPreset(id, checked, null)).rejects.toThrow(
      "changed",
    );
    const plan = {
      expectedLoaded: loaded,
      preset,
      program: { index: 3, expectedName: "BS Wide, deep" },
    };

    for (const [answer, expected] of [
      [
        { success: false, error: "No plug-in host answered" },
        { unfinished: true },
      ],
      [
        { success: false, error: "interrupted", changed: true },
        { changed: true },
      ],
      [{ success: false }, { error: "Preset load failed" }],
      [
        { success: true, stateError: "save failed" },
        { changed: true, error: "save failed" },
      ],
    ] as const) {
      installWrapper({ program: () => answer });
      expect(await loadHostedPreset(id, plan, null)).toStrictEqual(
        expect.objectContaining(expected),
      );
    }
  });
});
