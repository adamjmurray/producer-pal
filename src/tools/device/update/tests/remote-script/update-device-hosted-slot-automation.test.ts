// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A hosted param is written to the plug-in, not the slot's dial, so automation
// on the slot that drives it takes the value back. The entry says so.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import {
  infoReply,
  installWrapper,
  registerWrapperWithSlots,
  type WrapperMessage,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import { updateDevice } from "../update-device-test-helpers.ts";

const HIT = { id: "device-123", path: "t0/d0" };
const LANE =
  "Slot 001 has arrangement automation, which takes the value back when it moves";
const FROM_SESSION =
  "Slot 001 drives this param: a playing clip's envelope on it takes the value back when it moves";

/**
 * Answer as a hosted plug-in whose Mix (number 24) lands as written.
 * @param slots - What the wrapper says of its slots; left out, it never answers
 * @param display - What the plug-in shows for Mix after the write
 * @returns The requests the wrapper heard
 */
function answer(slots?: WrapperMessage, display = "75.00"): WrapperMessage[] {
  return installWrapper({
    info: () => infoReply("Serum 2"),
    write: () => ({
      success: true,
      params: [{ ok: true, index: 24, name: "Mix", value: 0.75, display }],
    }),
    ...(slots != null && { slots: () => slots }),
  });
}

/**
 * @param slots - The slot numbers that drive Mix, and any other param
 * @returns A wrapper's answer to `slots`
 */
function slotsDriving(...slots: number[]): WrapperMessage {
  return {
    success: true,
    slotCount: 128,
    slots: slots.map((slot) => ({ slot, index: 24, name: "Mix" })),
  };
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
  });

  it("says the slot's arrangement automation takes the value back, with the value", async () => {
    registerWrapperWithSlots([1]);
    answer(slotsDriving(1));

    expect(await setMix()).toStrictEqual(mixSaying(LANE));
  });

  it("says nothing of automation the user overrode", async () => {
    registerWrapperWithSlots([2]);
    answer(slotsDriving(1));

    expect(await setMix()).toStrictEqual(mixSaying());
  });

  it("says a clip's envelope takes the value back when the track plays from Session", async () => {
    registerWrapperWithSlots([0], 0);
    answer(slotsDriving(1));

    expect(await setMix()).toStrictEqual(mixSaying(FROM_SESSION));
  });

  it("says nothing when the slot has no automation and the track follows the arrangement", async () => {
    registerWrapperWithSlots([0]);
    answer(slotsDriving(1));

    expect(await setMix()).toStrictEqual(mixSaying());
  });

  it("names the first slot that has automation when several drive the param", async () => {
    registerWrapperWithSlots([0, 1, 1]);
    answer(slotsDriving(3, 2, 1));

    expect(await setMix()).toStrictEqual(
      mixSaying(LANE.replace("Slot 001", "Slot 002")),
    );
  });

  it("names the first slot when the track plays from Session", async () => {
    registerWrapperWithSlots([0, 0], 2);
    answer(slotsDriving(2, 1));

    expect(await setMix()).toStrictEqual(mixSaying(FROM_SESSION));
  });

  it("says nothing of a slot that drives another param", async () => {
    registerWrapperWithSlots([1], 0);
    answer({
      success: true,
      slotCount: 128,
      slots: [{ slot: 1, index: 9, name: "Res" }],
    });

    expect(await setMix()).toStrictEqual(mixSaying());
  });

  it("says nothing when no slot is mapped", async () => {
    registerWrapperWithSlots([1], 0);
    answer({ success: true, slotCount: 128, slots: [] });

    expect(await setMix()).toStrictEqual(mixSaying());
  });

  it("says nothing when the slots can't be read", async () => {
    registerWrapperWithSlots([1], 0);
    answer({ success: false, error: "boom" });

    expect(await setMix()).toStrictEqual(mixSaying());
  });

  it("says nothing when the wrapper doesn't answer for its slots", async () => {
    registerWrapperWithSlots([1]);
    answer();

    expect(await setMix()).toStrictEqual(mixSaying());
  });

  it("adds to what the entry already says", async () => {
    registerWrapperWithSlots([1]);
    answer(slotsDriving(1), "30000 Hz");

    expect(await setMix("99999 Hz")).toStrictEqual({
      ...HIT,
      params: [
        {
          id: "h24",
          name: "Mix",
          value: "30000 Hz",
          detail: `value read back as shown, not as sent; ${LANE}`,
        },
      ],
    });
  });

  it("doesn't read the slots when no param landed", async () => {
    registerWrapperWithSlots([1]);

    const heard = installWrapper({
      info: () => infoReply("Serum 2"),
      write: () => ({
        success: true,
        params: [{ ok: false, kind: "missing", error: "no such param" }],
      }),
      slots: () => slotsDriving(1),
    });

    await expect(setMix()).rejects.toThrow("not found");
    expect(heard.filter(({ op }) => op === "slots")).toStrictEqual([]);
  });

  it("reads the slots once for all the params that landed", async () => {
    registerWrapperWithSlots([1]);

    const heard = installWrapper({
      info: () => infoReply("Serum 2"),
      write: () => ({
        success: true,
        params: [
          { ok: true, index: 24, name: "Mix", value: 0.75, display: "75.00" },
          { ok: true, index: 25, name: "Mix 2", value: 0.5, display: "50.00" },
        ],
      }),
      slots: () => slotsDriving(1),
    });

    const result = await Promise.resolve().then(() =>
      updateDevice({
        id: "device-123",
        params: [
          { name: "Mix", value: "75" },
          { name: "Mix 2", value: "50" },
        ],
      }),
    );

    // Only the param the slot drives says so.
    expect(result).toStrictEqual({
      ...HIT,
      params: [
        { id: "h24", name: "Mix", value: "75.00", detail: LANE },
        { id: "h25", name: "Mix 2" },
      ],
    });
    expect(heard.filter(({ op }) => op === "slots")).toHaveLength(1);
  });
});
