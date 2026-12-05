// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  type ParamEntry,
  paramEntryKey,
} from "#src/tools/device/update/device-params-schema.ts";
import {
  type MappedSlot,
  type SlotMap,
  slotName,
} from "#src/tools/shared/device/helpers/params/hosted-automation-slots.ts";
import { parseHostedParamId } from "#src/tools/shared/device/helpers/params/hosted-plugin-reading.ts";

/**
 * The slots a copy onto a hosted plug-in must leave alone: those driving a
 * param the call names, whether or not that write lands. A slot's change
 * reaches the plug-in after the call's own write whatever the order, so a
 * copied slot would overwrite it. (A generated device answers `slots` with no
 * mapping, so none of its slots is left out.)
 * @param slots - What the target wrapper's slots drive
 * @param params - The call's `params`
 * @returns Each slot's Live param name -> the plug-in param it drives
 */
export function namedSlotsToLeave(
  slots: SlotMap,
  params: ParamEntry[] | undefined,
): ReadonlyMap<string, string> {
  const mapped = [...slots.mapped.values()];
  const leave = new Map<string, string>();

  for (const entry of mapped.length === 0 ? [] : (params ?? [])) {
    for (const slot of namedSlots(mapped, entry)) {
      leave.set(slotName(slot.slot), slot.name);
    }
  }

  return leave;
}

/**
 * The mapped slots a param entry names, as the wrapper resolves it: an `h` id
 * by the plug-in's param number, a name exactly first, else ignoring case and
 * padding. (The wrapper searches every plug-in param, this only the mapped
 * ones, so a name that is exact on an unmapped param but loose on a mapped one
 * leaves that slot too, which only means leaving more.)
 * @param mapped - The slots that drive a plug-in param
 * @param entry - One of the call's params
 * @returns The slots whose param it names
 */
function namedSlots(mapped: MappedSlot[], entry: ParamEntry): MappedSlot[] {
  const { key, byId } = paramEntryKey(entry);

  if (byId) {
    const index = parseHostedParamId(key);

    return mapped.filter((slot) => slot.index === index);
  }

  const exact = mapped.filter((slot) => slot.name === key);

  if (exact.length > 0) {
    return exact;
  }

  const wanted = key.trim().toLowerCase();

  return mapped.filter((slot) => slot.name.trim().toLowerCase() === wanted);
}
