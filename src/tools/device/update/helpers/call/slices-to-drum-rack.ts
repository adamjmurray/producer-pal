// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A Simpler's `sliceToDrumRack` action. Only the remote script can convert, and
// the conversion replaces the Simpler, so it runs once the rest of the target's
// update is done and read back. The sync action only checks the Simpler is in
// slicing mode and leaves its entry pending for this to settle.

import { remoteScriptSetup } from "#src/tools/shared/remote-script/remote-script-setup.ts";
import { parseAction } from "#src/tools/shared/device/specialized/specialized-device-action-parser.ts";
import {
  DRUM_RACK_PENDING,
  SLICE_TO_DRUM_RACK,
} from "#src/tools/shared/device/specialized/devices/simpler/simpler-slicing.ts";
import { type ActionResult } from "#src/tools/shared/device/specialized/specialized-device-types.ts";
import {
  REPLACED_DEVICE,
  askedAnythingElse,
} from "#src/tools/shared/helpers/target-notes.ts";
import { type RouteOutcome } from "#src/tools/shared/remote-script/remote-script-route.ts";
import { convertSimplerToDrumRack } from "#src/tools/shared/remote-script/simpler-settings/simpler-settings.ts";
import {
  type WrittenContainer,
  pathField,
} from "#src/tools/shared/validation/object-path-for-api.ts";

/** Said when it converted but the rack didn't read back. */
const RACK_UNREAD =
  "Live couldn't read the new Drum Rack back, so read the device to check";

/** What the conversion needs from the call. */
interface ConversionCall {
  deadline: number | null | undefined;
  /** Whether the caller can use ppal-manage (`manageOffered`) */
  manage: boolean;
  /** Told that the conversion may have changed Live, and how the entry names
   * the target from then on, when that changed */
  landed: (phrase: string, address?: { id?: string; path?: string }) => void;
}

/** A target's entry, as far as the conversion reads and changes it. */
interface ConvertedEntry {
  id?: unknown;
  path?: unknown;
  actions?: ActionResult[];
}

/** A target's entry, and how the call spelled its container. */
interface ConvertedUpdate<T extends ConvertedEntry> {
  entry: T;
  written?: WrittenContainer;
}

/**
 * Convert a Simpler whose entry has a pending `sliceToDrumRack`, and settle
 * that action's entry. The entry takes the new Drum Rack's id, or keeps only
 * the path when neither the Simpler nor a rack is there.
 * @param target - The target the entry is for
 * @param update - The target's entry, changed in place, and the call's
 *   spelling of its container
 * @param update.entry - The entry
 * @param update.written - The spelling, when it is kept
 * @param asked - What the call asked of this target
 * @param call - The request deadline, and what to tell of a change
 * @returns The entry; a promise when there was a conversion to wait for
 * @throws Error when the conversion didn't happen and it was all the call
 *   asked of this target, so the target is a skip
 */
export function slicesToDrumRack<T extends ConvertedEntry>(
  target: LiveAPI,
  update: ConvertedUpdate<T>,
  asked: object,
  call: ConversionCall,
): T | Promise<T> {
  const { entry } = update;
  const index = (entry.actions ?? []).findIndex(isPending);

  return index < 0 ? entry : convert(target, update, index, asked, call);
}

// --- Helpers below main exports ---

/**
 * Whether an action entry is a conversion the sync action left pending.
 * @param result - One action's entry
 * @returns True for a pending `sliceToDrumRack`
 */
function isPending(result: ActionResult): boolean {
  return (
    "detail" in result &&
    result.detail === DRUM_RACK_PENDING &&
    parseAction(result.action)?.name.toLowerCase() ===
      SLICE_TO_DRUM_RACK.toLowerCase()
  );
}

/**
 * Whether Live may have converted, so the device there now has to be checked.
 * @param outcome - What the remote script call came to
 * @returns True when it says it converted, or never answered
 */
function conversionMayHaveRun(outcome: RouteOutcome<unknown>): boolean {
  return outcome.ok || outcome.stalled === "unanswered";
}

/**
 * Whether a device is the rack the conversion made. A new device that is no
 * Drum Rack isn't: the user can change the track while the call waits.
 * @param device - The device where the Simpler was
 * @param simplerId - The Simpler's id before the conversion
 * @returns True for a Drum Rack that isn't the Simpler
 */
function isNewRack(device: LiveAPI, simplerId: string): boolean {
  return (
    device.exists() &&
    device.id !== simplerId &&
    Boolean(device.getProperty("can_have_drum_pads"))
  );
}

/**
 * Run the conversion and settle the action's entry.
 * @param target - The Simpler
 * @param update - The target's entry, changed in place, and the call's
 *   spelling of its container
 * @param update.entry - The entry
 * @param update.written - The spelling, when it is kept
 * @param index - Where the pending action sits in `entry.actions`
 * @param asked - What the call asked of this target
 * @param call - The request deadline, and what to tell of a change
 * @returns The entry
 * @throws Error when nothing was converted and nothing else was asked
 */
async function convert<T extends ConvertedEntry>(
  target: LiveAPI,
  { entry, written }: ConvertedUpdate<T>,
  index: number,
  asked: object,
  call: ConversionCall,
): Promise<T> {
  const actions = entry.actions as ActionResult[];
  const { action } = actions[index] as ActionResult;
  // Read now: the held Simpler can't be trusted once Live has converted it.
  const { id, path } = target;
  const where = pathField(target, written).path;
  const outcome = await convertSimplerToDrumRack(
    target,
    call.deadline,
    call.manage,
  );
  // The rack sits where the Simpler was, as a new device. Go by what is there:
  // the held Simpler doesn't read as gone right after an in-place conversion.
  const there = conversionMayHaveRun(outcome) ? LiveAPI.from(path) : null;

  if (there != null && isNewRack(there, id)) {
    call.landed("converted to a Drum Rack", { id: there.id });
    entry.id = there.id;
    actions[index] = {
      action,
      detail:
        outcome.ok && outcome.result.pads == null
          ? `${REPLACED_DEVICE}; ${RACK_UNREAD}`
          : REPLACED_DEVICE,
    };

    return entry;
  }

  let detail: string;

  if (there != null && there.id !== id) {
    // Neither the Simpler nor a rack is there, so only the place is known.
    call.landed("may have been converted to a Drum Rack", { path: where });
    delete entry.id;
    entry.path = where;
    const why = outcome.ok ? "" : `${outcome.reason}; `;

    detail = `may have converted: ${why}no Drum Rack can be read there now; read the track to check`;
  } else if (outcome.ok) {
    detail = "not converted: Live left the Simpler in place";
  } else if (outcome.stalled === "unanswered") {
    // The conversion may still reach Live after the wait ran out.
    call.landed("may have been converted to a Drum Rack");
    detail = `may have converted: ${outcome.reason}; read the device to check`;
  } else if (outcome.available) {
    detail = `not converted: ${outcome.reason}`;
  } else {
    detail =
      outcome.outdated === true
        ? outcome.reason
        : `needs the Producer Pal remote script, which isn't answering; ${remoteScriptSetup(call.manage)}`;
  }

  actions[index] = { action, ok: false, detail };

  // With nothing else asked and no action landed, the target is a skip.
  if (
    actions.every((result) => "ok" in result) &&
    !askedAnythingElse(asked, ["actions"])
  ) {
    throw new Error(`no action landed — "${action}": ${detail}`);
  }

  return entry;
}
