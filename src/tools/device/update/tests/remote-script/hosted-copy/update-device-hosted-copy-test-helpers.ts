// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What the hosted copyParamsFrom suites share: a source wrapper (101), targets
// of the same plug-in, and a wrapper bus that answers for them.

import { expect, vi } from "vitest";
import { installCapturingTask } from "#src/live-api-adapter/protocols/tests/v8-protocol-test-helpers.ts";
import {
  type WrapperMessage,
  infoReply,
  type installWrapper,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type RegisteredDevice,
  registerCopyDevice,
} from "../../../helpers/params/tests/copy-params-test-helpers.ts";
import { updateDevice } from "../../update-device-test-helpers.ts";

export const MIX_SET = {
  ok: true,
  index: 10,
  name: "Mix",
  value: 0.9,
  display: "90.00",
};

/** What the target's Live params read as after a full copy. */
export const COPIED = [1, 0.75, 0.25];
/** After a copy that leaves Mix's slot alone, and after Mix is set. */
export const COPIED_BUT_MIX = [1, 0, 0.25];
export const MIX_NAMED = [1, 0.9, 0.25];
/** What a copy says of the slot it left, and how much it changed. */
export const COPIED_BUT_MIX_ENTRY = {
  params: 2,
  skipped: ["Slot 001: drives Mix, which the call names"],
};

export const SLOTS = [
  { slot: 1, index: 10, name: "Mix" },
  { slot: 2, index: 20, name: "Size" },
];

export const WRAPPER = {
  className: "MxDeviceAudioEffect",
  displayName: "Max Audio Effect",
  params: [
    { name: "Device On", value: 1 },
    { name: "Slot 001", value: 0.75 },
    { name: "Slot 002", value: 0.25 },
  ],
};

export const MIX_90 = [{ name: "Mix", value: "90" }];

/**
 * Register a target wrapper of the source's plug-in whose params differ from it.
 * @param id - The target's id
 * @param slot - Where it sits on track 0
 * @param values - What its params read as before the call
 * @returns The target
 */
export function registerTarget(
  id = "102",
  slot = 1,
  values = [0, 0, 0],
): RegisteredDevice {
  // Follows the arrangement, so the slots' automation can be read.
  registerMockObject("track0", {
    path: String(livePath.track(0)),
    type: "Track",
    properties: { playing_slot_index: -1 },
  });

  return registerCopyDevice(id, {
    ...WRAPPER,
    slot,
    params: WRAPPER.params.map((param, i) => ({
      ...param,
      value: values[i] as number,
    })),
  });
}

/**
 * A wrapper that hosts Serum 2, and whose write moves Mix (slot 1) on the
 * device it is sent to.
 * @param targets - The devices a write may be sent to, by id
 * @param onWrite - Told which device a write was sent to, before it lands
 * @param slotsOf - What a device's slots drive, by id; the same on all by default
 * @returns The wrapper's replies
 */
export function serum(
  targets: Record<string, RegisteredDevice>,
  onWrite: (deviceId: string) => void = () => undefined,
  slotsOf: (deviceId: string) => typeof SLOTS = () => SLOTS,
): Parameters<typeof installWrapper>[0] {
  return {
    info: () => infoReply("Serum 2"),
    slots: (request: WrapperMessage) => ({
      success: true,
      slotCount: 128,
      slots: slotsOf(String(request.deviceId)),
    }),
    write: (request: WrapperMessage) => {
      const id = String(request.deviceId);

      onWrite(id);
      const [, mix] = (targets[id] as RegisteredDevice).params;

      (mix as RegisteredMockObject).properties.value = 0.9;

      return { success: true, params: [MIX_SET] };
    },
  };
}

/**
 * @param args - The update-device args
 * @param ctx - The call's context, for its deadline
 * @returns What the call answered; a call that writes hosted params is async
 */
export async function update(
  args: Parameters<typeof updateDevice>[0],
  ctx?: Parameters<typeof updateDevice>[1],
): Promise<unknown> {
  return await Promise.resolve().then(() => updateDevice(args, ctx));
}

/**
 * Run a call the wrapper never answers the write of, firing the wait's timeout
 * once it has started.
 * @param args - The update-device args
 * @returns What the call answered
 */
export async function updateWriteTimingOut(
  args: Parameters<typeof updateDevice>[0],
): Promise<unknown> {
  const callbacks: Array<() => void> = [];
  const restore = installCapturingTask(callbacks);

  try {
    const pending = update(args);

    await vi.waitFor(() => expect(callbacks.length).toBeGreaterThan(0));
    callbacks.at(-1)?.();

    return await pending;
  } finally {
    restore();
  }
}
