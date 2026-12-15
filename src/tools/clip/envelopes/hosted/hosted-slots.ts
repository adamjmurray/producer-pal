// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Choosing the automation slot that carries a hosted param's envelope, and
// mapping it. A slot already on the param is used; else the lowest free one
// (unmapped, with no automation in a lane or a clip); else a mapped one whose
// automation is gone everywhere. A slot with automation is never remapped. What
// a call learns about a wrapper is kept for the rest of the call, so each
// wrapper is asked once, however many lines name it.

import { followsArrangement } from "#src/tools/shared/arrangement/tracks/follows-arrangement.ts";
import {
  type MappedSlot,
  mapSlot,
  readSlotMap,
  slotName,
  slotParameters,
  type SlotMap,
  type SlotParameter,
} from "#src/tools/shared/device/helpers/params/hosted-automation-slots.ts";
import { envelopeRoute, type RouteOutcome } from "../envelope-route.ts";
import {
  type EnvelopeTrack,
  trackObject,
  trackText,
} from "../envelope-track.ts";
import { type EnvelopeTarget } from "../targets/envelope-targets.ts";
import {
  ENVELOPE_ROUTES,
  type EnvelopeListResult,
} from "../remote-script-envelope-contract.ts";
import { type HostedTarget } from "./hosted-envelope-target.ts";

/** What the call needs to look at the track's clips. */
export interface HostedSlotContext {
  track: EnvelopeTrack;
  deadline: number | null | undefined;
  manage: boolean;
}

/**
 * Where a hosted param's envelope goes: the slot's Live parameter, or null
 * when there is no slot and the line only clears. `mapped` says what was
 * changed to get there, for the clip's entry. A refusal carries `available` or
 * `stalled` when the failure is one the next line would meet too.
 */
export type SlotPlacement =
  | { ok: true; target: EnvelopeTarget | null; mapped?: string }
  | {
      ok: false;
      reason: string;
      available?: false;
      stalled?: "out-of-time";
    };

/** Why the clips' envelopes couldn't be listed. */
type LookupFailure = Extract<RouteOutcome<unknown>, { ok: false }>;

/** Places hosted params on slots for the rest of one call. */
export interface HostedSlots {
  /**
   * @param target - The hosted param
   * @param forClear - True when the line clears: a slot is looked for, never made
   * @returns Its slot's Live parameter, or why it has none
   */
  place: (target: HostedTarget, forClear: boolean) => Promise<SlotPlacement>;
  /**
   * Looks only; changes nothing.
   * @param target - The hosted param
   * @returns The parameter index its write would carry: its own slot's when it
   *   has one, else the highest the wrapper's slots have. None when the
   *   wrapper can't be read, in which case placing it fails.
   */
  parameterIndex: (target: HostedTarget) => number | undefined;
}

/** What a call knows about one wrapper. */
interface WrapperSlots {
  /** Where the device is, from the first line that named it */
  where: Pick<HostedTarget, "devicePath" | "remotePath">;
  device: LiveAPI;
  slots: SlotMap;
  /** Slots this call chose, which no later line may take over */
  claimed: Set<number>;
  params?: Map<number, SlotParameter>;
  /** Params of this device that a clip on the track holds an envelope for */
  automated?: Set<number> | LookupFailure;
}

/**
 * Start placing hosted params for one call.
 * @param context - The clip's track, deadline and who is calling
 * @returns The placer
 */
export function hostedSlots(context: HostedSlotContext): HostedSlots {
  const wrappers = new Map<string, WrapperSlots | string>();

  return {
    place: async (target, forClear) => {
      const wrapper = wrapperFor(wrappers, target);

      if (typeof wrapper === "string") {
        return { ok: false, reason: wrapper };
      }

      return forClear
        ? placeExisting(wrapper, target)
        : await placeForWrite(wrapper, target, context);
    },
    parameterIndex: (target) => {
      const wrapper = wrapperFor(wrappers, target);

      if (typeof wrapper === "string") {
        return undefined;
      }

      const existing = slotOf(wrapper, target);
      const found =
        existing == null
          ? [...slotParametersOf(wrapper).values()]
          : [parameterOf(wrapper, existing.slot)];
      const indexes = found.flatMap((slot) =>
        slot == null ? [] : [slot.index],
      );

      return indexes.length === 0 ? undefined : Math.max(...indexes);
    },
  };
}

// --- Helpers below main exports ---

/**
 * @param wrappers - What the call has learned so far, added to
 * @param target - The hosted param
 * @returns The wrapper's slots, or why they can't be read
 */
function wrapperFor(
  wrappers: Map<string, WrapperSlots | string>,
  target: HostedTarget,
): WrapperSlots | string {
  const known = wrappers.get(target.deviceId);

  if (known != null) {
    return known;
  }

  const read = readSlotMap(target.deviceId);
  const wrapper = read.ok
    ? {
        where: { devicePath: target.devicePath, remotePath: target.remotePath },
        device: LiveAPI.from(`id ${target.deviceId}`),
        slots: read.slots,
        claimed: new Set<number>(),
      }
    : read.reason;

  wrappers.set(target.deviceId, wrapper);

  return wrapper;
}

/**
 * Use the slot already on the param, for a line that only clears.
 * @param wrapper - The wrapper's slots
 * @param target - The hosted param
 * @returns The slot's Live parameter; none when the param has no slot
 */
function placeExisting(
  wrapper: WrapperSlots,
  target: HostedTarget,
): SlotPlacement {
  const slot = slotOf(wrapper, target);

  return slot == null
    ? { ok: true, target: null }
    : placeOn(wrapper, slot.slot);
}

/**
 * Find or make the slot that carries the param.
 * @param wrapper - The wrapper's slots
 * @param target - The hosted param
 * @param context - The clip's track, deadline and who is calling
 * @returns The slot's Live parameter, and what was changed to get it
 */
async function placeForWrite(
  wrapper: WrapperSlots,
  target: HostedTarget,
  context: HostedSlotContext,
): Promise<SlotPlacement> {
  const existing = slotOf(wrapper, target);

  if (existing != null) {
    return placeOn(wrapper, existing.slot);
  }

  // Both look at every clip on the track, so only when the param has no slot.
  const free = await freeSlot(wrapper, context);

  if (typeof free === "object") {
    return lookupRefusal(free);
  }

  const taken = free == null ? await reclaimable(wrapper, context) : undefined;
  const slot = free ?? taken?.slot;

  if (slot == null) {
    return { ok: false, reason: bankFull(wrapper, context) };
  }

  const mapped = mapSlot(target.deviceId, slot, target.index);

  if (!mapped.ok) {
    return mapped;
  }

  // Keep what the wrapper now holds, so the next line sees this slot as taken.
  wrapper.slots.mapped.set(slot, {
    slot,
    index: target.index,
    name: mapped.name,
  });

  // Only a slot with a parameter is ever chosen.
  const placed = targetOf(wrapper, slot) as EnvelopeTarget;

  return { ok: true, target: placed, mapped: mappedPhrase(slot, taken) };
}

/**
 * @param wrapper - The wrapper's slots
 * @param target - The hosted param
 * @returns The slot that already drives the param, if any
 */
function slotOf(
  wrapper: WrapperSlots,
  target: HostedTarget,
): MappedSlot | undefined {
  return [...wrapper.slots.mapped.values()].find(
    (entry) => entry.index === target.index,
  );
}

/**
 * @param wrapper - The wrapper's slots
 * @param slot - The slot number
 * @returns The slot's Live parameter, if the wrapper lists one
 */
function parameterOf(
  wrapper: WrapperSlots,
  slot: number,
): SlotParameter | undefined {
  return slotParametersOf(wrapper).get(slot);
}

/**
 * @param wrapper - The wrapper's slots
 * @returns The wrapper's slot parameters, read once per call
 */
function slotParametersOf(wrapper: WrapperSlots): Map<number, SlotParameter> {
  wrapper.params ??= slotParameters(wrapper.device);

  return wrapper.params;
}

/**
 * Whether Live holds arrangement automation for the slot. The state reads as
 * none for a track that plays from Session, whatever it holds.
 * @param wrapper - The wrapper's slots
 * @param slot - The slot number
 * @returns False only when the slot's parameter reads as having none
 */
function hasLaneAutomation(wrapper: WrapperSlots, slot: number): boolean {
  return (
    parameterOf(wrapper, slot)?.param.getProperty("automation_state") !== 0
  );
}

/**
 * The lowest slot that drives nothing and holds no automation, in a lane or in
 * a clip: mapping it would hand that automation to the new param. A track that
 * plays from Session reads every lane as empty, and its free slots are mapped
 * all the same; only a clip's envelope is checked then.
 * @param wrapper - The wrapper's slots
 * @param context - The clip's track, deadline and who is calling
 * @returns The slot number, if any; why the clips couldn't be checked, in
 *   which case no slot is taken, since one might hold automation
 */
async function freeSlot(
  wrapper: WrapperSlots,
  context: HostedSlotContext,
): Promise<number | LookupFailure | undefined> {
  for (let slot = 1; slot <= wrapper.slots.count; slot++) {
    const found =
      wrapper.slots.mapped.has(slot) || hasLaneAutomation(wrapper, slot)
        ? undefined
        : parameterOf(wrapper, slot);

    if (found == null) {
      continue;
    }

    const automated = await clipAutomated(wrapper, context);

    if (!(automated instanceof Set)) {
      return automated;
    }

    if (!automated.has(found.index)) {
      return slot;
    }
  }

  return undefined;
}

/**
 * Refuse a line whose slot couldn't be chosen because the clips couldn't be
 * checked. A missing remote script or an out-of-time call ends the clip's
 * lines, as it does for a write; a lost answer refuses just this line.
 * @param failure - Why the clips couldn't be listed
 * @returns The refusal
 */
function lookupRefusal(failure: LookupFailure): SlotPlacement {
  if (!failure.available) {
    return { ok: false, reason: failure.reason, available: false };
  }

  if (failure.stalled === "out-of-time") {
    return { ok: false, reason: failure.reason, stalled: "out-of-time" };
  }

  return {
    ok: false,
    reason: `no slot mapped, since the track's clips couldn't be checked for automation: ${failure.reason}`,
  };
}

/**
 * Say what was changed to give the param a slot.
 * @param slot - The slot used
 * @param taken - The slot's old mapping, when it was taken over
 * @returns The phrase for the clip's entry
 */
function mappedPhrase(slot: number, taken: MappedSlot | undefined): string {
  const used = `mapped to slot "${slotName(slot)}"`;

  return taken == null
    ? used
    : `${used} (it drove "${taken.name}", which had no automation left)`;
}

/**
 * @param wrapper - The wrapper's slots
 * @param slot - The slot number
 * @returns The slot's Live parameter as the remote script takes it, if the
 *   wrapper lists one
 */
function targetOf(
  wrapper: WrapperSlots,
  slot: number,
): EnvelopeTarget | undefined {
  const found = parameterOf(wrapper, slot);

  if (found == null) {
    return undefined;
  }

  wrapper.claimed.add(slot);

  return { device: wrapper.where.remotePath, parameter: found.index };
}

/**
 * @param wrapper - The wrapper's slots
 * @param slot - The slot number
 * @returns Where the slot's envelope goes, or why it has no parameter
 */
function placeOn(wrapper: WrapperSlots, slot: number): SlotPlacement {
  const target = targetOf(wrapper, slot);

  return target == null
    ? {
        ok: false,
        reason: `${wrapper.where.devicePath} has no parameter named "${slotName(slot)}"`,
      }
    : { ok: true, target };
}

/**
 * The lowest mapped slot whose automation is gone everywhere: its parameter
 * has no arrangement automation, and no clip on the track holds an envelope
 * for it. Nothing is reclaimed while the track plays from Session, since its
 * parameters then read as having no automation whether they have or not.
 * @param wrapper - The wrapper's slots
 * @param context - The clip's track, deadline and who is calling
 * @returns The slot and what it drives, or undefined when none is free to take
 */
async function reclaimable(
  wrapper: WrapperSlots,
  context: HostedSlotContext,
): Promise<MappedSlot | undefined> {
  if (!followsArrangement(trackObject(context.track))) {
    return undefined;
  }

  // Each with its parameter's position, which the clips' envelopes name it by.
  const candidates = [...wrapper.slots.mapped.values()]
    .toSorted((a, b) => a.slot - b.slot)
    .flatMap((entry) => {
      const found = parameterOf(wrapper, entry.slot);

      return found != null &&
        !wrapper.claimed.has(entry.slot) &&
        !hasLaneAutomation(wrapper, entry.slot)
        ? [{ entry, index: found.index }]
        : [];
    });

  if (candidates.length === 0) {
    return undefined;
  }

  const automated = await clipAutomated(wrapper, context);

  return automated instanceof Set
    ? candidates.find(({ index }) => !automated.has(index))?.entry
    : undefined;
}

/**
 * @param wrapper - The wrapper's slots
 * @param context - The clip's track, deadline and who is calling
 * @returns The wrapper's params that clips hold envelopes for, or why that
 *   couldn't be told; asked once per wrapper
 */
async function clipAutomated(
  wrapper: WrapperSlots,
  context: HostedSlotContext,
): Promise<Set<number> | LookupFailure> {
  wrapper.automated ??= await automatedParams(wrapper.where, context);

  return wrapper.automated;
}

/**
 * Which params of a device any clip on the track holds an envelope for. An
 * arrangement clip has none of its own: its automation is the lane, which a
 * parameter's `automation_state` already says.
 * @param where - The device
 * @param context - The clip's track, deadline and who is calling
 * @returns The params' positions, or why the clips couldn't all be read
 */
async function automatedParams(
  where: WrapperSlots["where"],
  context: HostedSlotContext,
): Promise<Set<number> | LookupFailure> {
  const track = trackObject(context.track);
  const found = new Set<number>();

  for (const [slot, clipSlot] of track.getChildren("clip_slots").entries()) {
    if ((clipSlot.getProperty("has_clip") as number) === 0) {
      continue;
    }

    const listed = await envelopeRoute<EnvelopeListResult>(
      ENVELOPE_ROUTES.list,
      { track: trackText(context.track), slot },
      context.deadline,
      context.manage,
    );

    if (!listed.ok) {
      return listed;
    }

    for (const envelope of listed.result.envelopes) {
      if (
        envelope.device === where.remotePath &&
        envelope.parameter_index != null
      ) {
        found.add(envelope.parameter_index);
      }
    }
  }

  return found;
}

/**
 * Say why a param has no slot to take.
 * @param wrapper - The wrapper's slots
 * @param context - The clip's track
 * @returns The reason, with how to free a slot
 */
function bankFull(wrapper: WrapperSlots, context: HostedSlotContext): string {
  const { devicePath } = wrapper.where;
  const used = `all ${wrapper.slots.count} automation slots of ${devicePath} are in use`;

  if (!followsArrangement(trackObject(context.track))) {
    return `${used}, and which have automation can't be told while the track plays from Session; stop its session clips and try again`;
  }

  return `${used}. Delete the automation of one (a clip's envelope or the arrangement lane; ppal-read-device shows which params have a slot) to free it`;
}
