// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A hosted param a slot drives is written to the plug-in and the slot's dial,
// so the slot's automation is overridden as a native param's is. The wrapper
// moves the dial; the entry says what came of it.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { AUTOMATION_OVERRIDDEN } from "#src/tools/shared/arrangement/tracks/automation-override.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import {
  infoReply,
  installWrapper,
  registerWrapperDevice,
  registerWrapperWithSlots,
  type WrapperMessage,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import { updateDevice } from "../update-device-test-helpers.ts";

const HIT = { id: "device-123", path: "t0/d0" };
const UNMOVED =
  "Slot 001 drives this param, but its dial didn't move: any automation on it may take the value back";

/**
 * Answer as a hosted plug-in whose Mix (number 24) lands as written.
 * @param slotFields - What the wrapper adds to Mix's answer about its slots
 * @param display - What the plug-in shows for Mix after the write
 * @returns The requests the wrapper heard
 */
function answer(
  slotFields: WrapperMessage = {},
  display = "75.00",
): WrapperMessage[] {
  return installWrapper({
    info: () => infoReply("Serum 2"),
    write: () => ({
      success: true,
      params: [
        {
          ok: true,
          index: 24,
          name: "Mix",
          value: 0.75,
          display,
          ...slotFields,
        },
      ],
    }),
  });
}

/**
 * @param value - What to set Mix to
 * @returns What the call answered
 */
async function setMix(value = "75"): Promise<unknown> {
  return await Promise.resolve().then(() =>
    updateDevice({ id: "device-123", params: [{ name: "Mix", value }] }),
  );
}

/**
 * @param detail - What the entry says, if anything
 * @returns What the call answers for Mix: with its value when it says something
 */
function mixSaying(detail?: string): object {
  return {
    ...HIT,
    params: [
      detail == null
        ? { id: "h24", name: "Mix" }
        : { id: "h24", name: "Mix", value: "75.00", detail },
    ],
  };
}

describe("updateDevice hosted params driven by an automation slot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(globalThis.messnamed).mockReset();
    clearMockRegistry();
    registerWrapperDevice({ path: String(livePath.track(0).device(0)) });
  });

  it("says the write overrode the slot's automation, with the value", async () => {
    answer({ overrode: true });

    expect(await setMix()).toStrictEqual(mixSaying(AUTOMATION_OVERRIDDEN));
  });

  it("says nothing of a param no slot drives or whose automation wasn't playing", async () => {
    answer();

    expect(await setMix()).toStrictEqual(mixSaying());
  });

  it("says the automation may take the value back when the dial didn't move", async () => {
    answer({ unmoved: [1] });

    expect(await setMix()).toStrictEqual(mixSaying(UNMOVED));
  });

  it("names every slot whose dial didn't move", async () => {
    answer({ unmoved: [1, 12] });

    expect(await setMix()).toStrictEqual(
      mixSaying(
        "Slots 001, 012 drive this param, but their dials didn't move: any automation on them may take the value back",
      ),
    );
  });

  it("says both when one dial moved and another didn't", async () => {
    answer({ overrode: true, unmoved: [2] });

    expect(await setMix()).toStrictEqual(
      mixSaying(
        `${AUTOMATION_OVERRIDDEN}; ${UNMOVED.replace("Slot 001", "Slot 002")}`,
      ),
    );
  });

  it("adds to what the entry already says", async () => {
    answer({ overrode: true }, "30000 Hz");

    expect(await setMix("99999 Hz")).toStrictEqual({
      ...HIT,
      params: [
        {
          id: "h24",
          name: "Mix",
          value: "30000 Hz",
          detail: `value read back as shown, not as sent; ${AUTOMATION_OVERRIDDEN}`,
        },
      ],
    });
  });

  it("asks the wrapper for the write alone, not for its slots", async () => {
    const heard = answer({ overrode: true });

    await setMix();

    expect(heard.map(({ op }) => op)).not.toContain("slots");
  });
});

const landed = (index: number, name: string, display: string) => ({
  ok: true,
  index,
  name,
  value: 0.5,
  display,
});

// The wrapper settles every hosted param itself, so the write never walks its
// slots: code after the wrapper's reply builds objects the pool can't keep.
describe("updateDevice hosted params, the wrapper's own parameters", () => {
  beforeEach(() => {
    clearMockRegistry();
    registerWrapperWithSlots([0, 0, 0]);
    installWrapper({
      info: () => infoReply("Serum 2"),
      write: () => ({
        success: true,
        params: [landed(1, "Mix", "75.00"), landed(3, "Size", "40.00")],
      }),
    });
  });

  it.each([
    [
      "names",
      [
        { name: "Mix", value: "75" },
        { name: "Size", value: "40" },
      ],
    ],
    [
      "names in parentheses",
      [
        { name: "Mix (%)", value: "75" },
        { name: "Size (m)", value: "40" },
      ],
    ],
    [
      "hosted ids",
      [
        { id: "h1", value: "75" },
        { id: "h3", value: "40" },
      ],
    ],
  ])("aren't walked for params sent by %s", async (_, params) => {
    const getChildren = vi.spyOn(LiveAPI.prototype, "getChildren");
    const result = await Promise.resolve().then(() =>
      updateDevice({ id: "device-123", params }),
    );

    expect(result).toStrictEqual({
      ...HIT,
      params: [
        { id: "h1", name: "Mix" },
        { id: "h3", name: "Size" },
      ],
    });
    expect(getChildren).not.toHaveBeenCalledWith("parameters");
  });
});
