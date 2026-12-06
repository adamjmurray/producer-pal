// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A hosted param is written straight to the plug-in, not through the dial of
// the automation slot that drives it. So automation that moves on that slot
// takes the value back. A native param overrides its automation instead.

import { owningTrackFollowsArrangement } from "#src/tools/shared/arrangement/tracks/follows-arrangement.ts";
import {
  type MappedSlot,
  readSlotMap,
  slotName,
  slotParameters,
} from "#src/tools/shared/device/helpers/params/hosted-automation-slots.ts";

/**
 * Say, for each param that landed, when a slot drives it and its automation
 * may take the value back. Reads the slots once, so a call where none landed
 * or none is mapped costs nothing more. A slot map that can't be read says
 * nothing.
 * @param device - The wrapper device
 * @param landed - The plug-in's numbers for the params that landed
 * @returns The detail for each of those numbers that needs one
 */
export function slotAutomationDetails(
  device: LiveAPI,
  landed: number[],
): Map<number, string> {
  const details = new Map<number, string>();

  if (landed.length === 0) {
    return details;
  }

  const read = readSlotMap(device.id);

  if (!read.ok) {
    return details;
  }

  const driving = [...read.slots.mapped.values()]
    .filter(({ index }) => landed.includes(index))
    .toSorted((a, b) => a.slot - b.slot);

  if (driving.length === 0) {
    return details;
  }

  const follows = owningTrackFollowsArrangement(device);
  // A track that plays from Session reads no automation state, so it is no use.
  const params = follows ? slotParameters(device) : null;

  for (const mapped of driving) {
    if (details.has(mapped.index)) {
      continue;
    }

    const detail = detailFor(mapped, params);

    if (detail != null) {
      details.set(mapped.index, detail);
    }
  }

  return details;
}

/**
 * @param mapped - A slot and the param it drives
 * @param params - The slots' Live parameters; null when the track plays from
 *   Session
 * @returns What to say of the slot, if its automation may take the value back
 */
function detailFor(
  mapped: MappedSlot,
  params: ReturnType<typeof slotParameters> | null,
): string | undefined {
  const name = slotName(mapped.slot);

  if (params == null) {
    return `${name} drives this param: a playing clip's envelope on it takes the value back when it moves`;
  }

  const state = params.get(mapped.slot)?.param.getProperty("automation_state");

  // 1 is a lane that plays. An overridden one (2) is ignored until re-enabled.
  return state === 1
    ? `${name} has arrangement automation, which takes the value back when it moves`
    : undefined;
}
