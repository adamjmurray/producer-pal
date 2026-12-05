// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A copy onto a hosted plug-in leaves out a slot that drives a param the call
// names, whether or not that write lands: the slot's change reaches the plug-in
// after the call's own write, whatever the order. The target's slots are read
// once, by the copy's own check, and not at all when the copy is refused.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { installCapturingTask } from "#src/live-api-adapter/protocols/tests/v8-protocol-test-helpers.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import { installWrapper } from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import {
  registerCopyDevice,
  valuesOf,
} from "../../helpers/params/tests/copy-params-test-helpers.ts";
import {
  children,
  livePath,
  mockWorkingDeviceMoves,
  registerMockObject,
} from "../update-device-test-helpers.ts";
import {
  COPIED_BUT_MIX,
  COPIED_BUT_MIX_ENTRY,
  MIX_90,
  SLOTS,
  WRAPPER,
  registerTarget,
  serum,
  update,
} from "./helpers/update-device-hosted-copy-test-helpers.ts";

/** What a call that names `params` and copies from 101 onto 102 says of the copy. */
async function copiedBy(
  params: Array<{ name?: string; id?: string; value: string }>,
): Promise<unknown> {
  const result = await update({ id: "102", copyParamsFrom: "101", params });

  return (result as { copied?: unknown }).copied;
}

const SLOT_1_LINE = "Slot 001: drives Mix, which the call names";

describe("updateDevice hosted plug-in, copy leaves the slots of named params", () => {
  beforeEach(() => {
    clearMockRegistry();
    registerCopyDevice("101", WRAPPER);
  });

  it("reads the mapping from the target, not the source", async () => {
    const target = registerTarget();

    installWrapper(
      serum({ "102": target }, undefined, (id) =>
        SLOTS.map((slot) =>
          slot.slot === 1 && id === "102" ? { ...slot, name: "Decay" } : slot,
        ),
      ),
    );

    expect(await copiedBy([{ name: "Decay", value: "90" }])).toStrictEqual({
      params: 2,
      skipped: ["Slot 001: drives Decay, which the call names"],
    });
  });

  it("leaves every slot a name matches", async () => {
    const target = registerTarget();

    installWrapper(
      serum({ "102": target }, undefined, () => [
        { slot: 1, index: 10, name: "Mix" },
        { slot: 2, index: 10, name: "Mix" },
      ]),
    );

    expect(await copiedBy(MIX_90)).toStrictEqual({
      params: 1,
      skipped: [SLOT_1_LINE, "Slot 002: drives Mix, which the call names"],
    });
  });

  it.each([
    ["a name in another case", { name: "  mIX ", value: "90" }],
    ["an h id", { id: "h10", value: "90" }],
  ])("leaves the slot of %s", async (_, entry) => {
    installWrapper(serum({ "102": registerTarget() }));

    expect(await copiedBy([entry])).toStrictEqual(COPIED_BUT_MIX_ENTRY);
  });

  it("copies every slot when the call names no mapped param", async () => {
    installWrapper(serum({ "102": registerTarget() }));

    expect(await copiedBy([{ name: "Other", value: "1" }])).toStrictEqual({
      params: 3,
    });
  });

  it("leaves the slot, and says so truly, when the named param is refused", async () => {
    const target = registerTarget();

    installWrapper({
      ...serum({ "102": target }),
      write: () => ({
        success: true,
        params: [
          { ok: false, kind: "nomatch", error: "no value displays as that" },
        ],
      }),
    });

    expect(await copiedBy(MIX_90)).toStrictEqual(COPIED_BUT_MIX_ENTRY);
    expect(valuesOf(target)).toStrictEqual(COPIED_BUT_MIX);
  });

  it("says nothing of a slot that already matches", async () => {
    installWrapper(serum({ "102": registerTarget("102", 1, [0, 0.75, 0]) }));

    expect(await copiedBy(MIX_90)).toStrictEqual({ params: 2 });
  });

  it("leaves the slot too when the write is never sent and the copy runs in its usual place", async () => {
    const first = registerTarget("102", 1);
    const second = registerTarget("103", 2);
    const callbacks: Array<() => void> = [];
    const restore = installCapturingTask(callbacks);

    // The wrapper never answers the first target's write, so the second is
    // not tried: its params are refused before anything is sent.
    installWrapper({
      ...serum({ "102": first, "103": second }),
      write: undefined,
    });

    try {
      const pending = update({
        id: "102,103",
        copyParamsFrom: "101",
        params: MIX_90,
      });

      await vi.waitFor(() => expect(callbacks.length).toBeGreaterThan(0));
      callbacks.at(-1)?.();

      expect(await pending).toStrictEqual([
        expect.objectContaining({ id: "102", copied: COPIED_BUT_MIX_ENTRY }),
        expect.objectContaining({
          id: "103",
          copied: COPIED_BUT_MIX_ENTRY,
          params: [{ name: "Mix", ok: false, detail: expect.any(String) }],
        }),
      ]);
    } finally {
      restore();
    }

    expect(valuesOf(second)).toStrictEqual(COPIED_BUT_MIX);
  });

  it("copies, writes and moves in one call", async () => {
    const target = registerTarget();

    mockWorkingDeviceMoves();
    registerMockObject("track1", {
      path: livePath.track(1),
      properties: { devices: children("resident-0") },
    });
    installWrapper(serum({ "102": target }));

    expect(
      await update({
        id: "102",
        copyParamsFrom: "101",
        params: MIX_90,
        toPath: "t1",
      }),
    ).toStrictEqual({
      id: "102",
      path: "t1/d1",
      params: [{ id: "h10", name: "Mix" }],
      copied: COPIED_BUT_MIX_ENTRY,
    });
    expect(valuesOf(target)).toStrictEqual([1, 0.9, 0.25]);
  });
});
