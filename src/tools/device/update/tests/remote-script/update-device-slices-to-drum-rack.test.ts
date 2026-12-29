// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A Simpler's `sliceToDrumRack` action converts through the remote script once
// the rest of the target's update is done. Its entry reads like any action's:
// what the new device cost when it ran, `ok: false` and why when it didn't.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import {
  beginWarningCapture,
  changedNothing,
} from "#src/shared/max/v8-warning-capture.ts";
import {
  type RegisteredMockObject,
  clearMockRegistry,
  deleteMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { remoteScriptSetup } from "#src/tools/shared/remote-script/remote-script-setup.ts";
import { SIMPLER_SETTINGS_ROUTES } from "#src/tools/shared/remote-script/simpler-settings/simpler-settings-contract.ts";
import {
  children,
  livePath,
  registerMockObject,
} from "../update-device-test-helpers.ts";
import { registerPadRack } from "../params/pad-sample/pad-sample-fixtures.ts";
import { updateAsync } from "./helpers/update-device-async-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const PATH = livePath.track(0).device(0);
const ACTION = "sliceToDrumRack";
const REPLACED =
  "replaced the device with a new one (new id); any automation on the old device is gone";
const NO_ANSWER = "the Producer Pal remote script did not answer in time";

/**
 * Register a Simpler.
 * @param playbackMode - Live's playback mode; 2 is slicing
 * @param path - Where it is
 */
function registerSimpler(playbackMode = 2, path = String(PATH)): void {
  registerMockObject("simpler-1", {
    path,
    type: "SimplerDevice",
    properties: {
      class_display_name: "Simpler",
      multi_sample_mode: 0,
      playback_mode: playbackMode,
      parameters: [],
    },
  });
}

/** What is where the Simpler was once the conversion has been asked for. */
type Left = "rack" | "simpler" | "nothing" | "eq";

/**
 * Answer the conversion, leaving something where the Simpler was.
 * @param reply - What `requestNode` resolves with
 * @param reply.success - Whether Node answered
 * @param reply.result - What the route said
 * @param left - What is there afterwards; by default a Drum Rack when the route
 *   answered with a result, as Live does. "eq" is another device, which
 *   pushed the Simpler along. The Simpler only dies for "nothing": in Live a
 *   held one doesn't read as gone after the conversion.
 * @param path - Where the Simpler was
 */
function conversionAnswers(
  reply: { success: boolean; result?: unknown },
  left?: Left,
  path = String(PATH),
): void {
  vi.mocked(requestNode).mockImplementation(async () => {
    const result = reply.result as { result?: unknown } | undefined;
    const there = left ?? (result?.result == null ? "simpler" : "rack");

    if (there === "nothing") {
      deleteMockObject("simpler-1");
    }

    if (there === "eq") {
      registerSimpler(2, String(livePath.track(0).device(1)));
      registerMockObject("eq-5", {
        path,
        type: "Eq8Device",
        properties: { class_display_name: "EQ Eight", can_have_drum_pads: 0 },
      });
    }

    if (there === "rack") {
      registerMockObject("rack-9", {
        path,
        type: "RackDevice",
        properties: { class_display_name: "Drum Rack", can_have_drum_pads: 1 },
      });
    }

    return reply as Awaited<ReturnType<typeof requestNode>>;
  });
}

/**
 * The route's answer when it ran the conversion.
 * @param pads - The pad count it read, or null when it couldn't
 * @returns What `requestNode` resolves with
 */
function converted(pads: number | null): { success: true; result: unknown } {
  return { success: true, result: { available: true, result: { pads } } };
}

describe("updateDevice sliceToDrumRack", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
    registerSimpler();
  });

  it("converts through the remote script and answers with the rack's id", async () => {
    conversionAnswers(converted(8));

    expect(
      await updateAsync({ id: "simpler-1", actions: [ACTION] }),
    ).toStrictEqual({
      id: "rack-9",
      path: "t0/d0",
      actions: [{ action: ACTION, detail: REPLACED }],
    });

    const [route, args] = vi.mocked(requestNode).mock.calls[0] ?? [];

    expect(route).toBe(SIMPLER_SETTINGS_ROUTES.toDrumRack);
    expect(args).toStrictEqual(
      expect.objectContaining({ devicePath: String(PATH) }),
    );
  });

  it("converts after the call's other actions, whatever the order", async () => {
    conversionAnswers(converted(8));

    expect(
      await updateAsync({ id: "simpler-1", actions: [ACTION, "reverse"] }),
    ).toStrictEqual(
      expect.objectContaining({
        id: "rack-9",
        actions: [{ action: ACTION, detail: REPLACED }, { action: "reverse" }],
      }),
    );
  });

  it("says it converted when only reading the rack back failed", async () => {
    conversionAnswers(converted(null));

    const capture = beginWarningCapture();

    expect(
      await updateAsync({ id: "simpler-1", actions: [ACTION] }),
    ).toStrictEqual({
      id: "rack-9",
      path: "t0/d0",
      actions: [
        {
          action: ACTION,
          detail: `${REPLACED}; Live couldn't read the new Drum Rack back, so read the device to check`,
        },
      ],
    });
    expect(changedNothing(capture)).toBe(false);
  });

  it.each([null, 8])(
    "says it didn't convert when the Simpler is still there (%s pads)",
    async (pads) => {
      conversionAnswers(converted(pads), "simpler");

      const capture = beginWarningCapture();

      await expect(
        updateAsync({ id: "simpler-1", actions: [ACTION] }),
      ).rejects.toThrow(
        `no action landed — "${ACTION}": not converted: Live left the Simpler in place`,
      );
      expect(changedNothing(capture)).toBe(true);
    },
  );

  it.each<[string, string, Parameters<typeof conversionAnswers>[0], Left]>([
    ["the route answered", "", converted(null), "nothing"],
    ["nothing answered", `${NO_ANSWER}; `, { success: false }, "nothing"],
    ["the route couldn't read what is there", "", converted(null), "eq"],
    [
      "nothing answered and another device is there",
      `${NO_ANSWER}; `,
      { success: false },
      "eq",
    ],
  ])(
    "names the target by path when neither the Simpler nor a rack is there, and %s",
    async (_when, why, reply, left) => {
      const detail = `may have converted: ${why}no Drum Rack can be read there now; read the track to check`;

      conversionAnswers(reply, left);

      const capture = beginWarningCapture();

      expect(
        await updateAsync({ id: "simpler-1", actions: [ACTION] }),
      ).toStrictEqual({
        path: "t0/d0",
        detail: `no action landed — "${ACTION}": ${detail}; already changed: may have been converted to a Drum Rack`,
      });
      expect(changedNothing(capture)).toBe(false);
    },
  );

  it("keeps the rest of the entry, without an id, when no device is there", async () => {
    conversionAnswers(converted(8), "nothing");

    expect(
      await updateAsync({ id: "simpler-1", name: "Loop", actions: [ACTION] }),
    ).toStrictEqual({
      path: "t0/d0",
      actions: [
        {
          action: ACTION,
          ok: false,
          detail:
            "may have converted: no Drum Rack can be read there now; read the track to check",
        },
      ],
    });
  });

  it.each<[string, Left, object]>([
    ["when it converted", "rack", { id: "rack-9" }],
    ["when no rack is there", "nothing", {}],
  ])(
    "spells a pad's Simpler the way the call did %s",
    async (_when, left, address) => {
      const nested = String(PATH.chain(0).device(0));
      const path = "t0/d0/pC1/d0";

      const [chain] = registerPadRack();

      (chain as RegisteredMockObject).properties.devices =
        children("simpler-1");
      registerSimpler(2, nested);
      conversionAnswers(converted(8), left, nested);

      const result = await updateAsync({
        path,
        name: "Loop",
        actions: [ACTION],
      });

      expect(result).toStrictEqual({
        ...address,
        path,
        actions: [expect.objectContaining({ action: ACTION })],
      });
    },
  );

  it("says it converted when nothing answers but the rack is there", async () => {
    conversionAnswers({ success: false }, "rack");

    expect(
      await updateAsync({ id: "simpler-1", actions: [ACTION] }),
    ).toStrictEqual({
      id: "rack-9",
      path: "t0/d0",
      actions: [{ action: ACTION, detail: REPLACED }],
    });
  });

  it("refuses a Simpler that isn't slicing, without asking the remote script", async () => {
    registerSimpler(1);

    await expect(
      updateAsync({ id: "simpler-1", actions: [ACTION] }),
    ).rejects.toThrow(
      `no action landed — "${ACTION}": the Simpler isn't in slicing mode: set playbackMode to slicing`,
    );
    expect(requestNode).not.toHaveBeenCalled();
  });

  it("refuses a lone target without the remote script, saying what it needs", async () => {
    conversionAnswers({ success: true, result: { available: false } });

    await expect(
      updateAsync({ id: "simpler-1", actions: [ACTION] }),
    ).rejects.toThrow(
      `no action landed — "${ACTION}": needs the Producer Pal remote script, which isn't answering; ${remoteScriptSetup(true)}`,
    );
  });

  it("says when the remote script is out of date", async () => {
    const outdated = "the Producer Pal remote script is out of date";

    conversionAnswers({
      success: true,
      result: { available: false, outdated },
    });

    await expect(
      updateAsync({ id: "simpler-1", actions: [ACTION] }),
    ).rejects.toThrow(`no action landed — "${ACTION}": ${outdated}`);
  });

  it("keeps the rest of the update when the remote script refuses", async () => {
    conversionAnswers({
      success: true,
      result: { available: true, error: "Live refused the conversion: no" },
    });

    expect(
      await updateAsync({ id: "simpler-1", name: "Loop", actions: [ACTION] }),
    ).toStrictEqual({
      id: "simpler-1",
      path: "t0/d0",
      actions: [
        {
          action: ACTION,
          ok: false,
          detail: "not converted: Live refused the conversion: no",
        },
      ],
    });
  });

  it("keeps another action that ran when the conversion fails", async () => {
    conversionAnswers({ success: true, result: { available: false } });

    expect(
      await updateAsync({ id: "simpler-1", actions: ["reverse", ACTION] }),
    ).toStrictEqual(
      expect.objectContaining({
        id: "simpler-1",
        actions: [
          { action: "reverse" },
          {
            action: ACTION,
            ok: false,
            detail: `needs the Producer Pal remote script, which isn't answering; ${remoteScriptSetup(true)}`,
          },
        ],
      }),
    );
  });

  it("says the Simpler may have been converted when nothing answers", async () => {
    conversionAnswers({ success: false });

    expect(
      await updateAsync({ id: "simpler-1", actions: [ACTION] }),
    ).toStrictEqual(
      expect.objectContaining({
        detail: expect.stringContaining(
          "already changed: may have been converted to a Drum Rack",
        ),
      }),
    );
  });

  it("says so too when the route throws", async () => {
    vi.mocked(requestNode).mockRejectedValue(new Error("channel closed"));

    expect(
      await updateAsync({ id: "simpler-1", actions: [ACTION] }),
    ).toStrictEqual(
      expect.objectContaining({
        detail: expect.stringContaining(
          `may have converted: ${NO_ANSWER} (channel closed); read the device to check`,
        ),
      }),
    );
  });
});
