// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The steps creating a device at a path takes, whichever way the device
// arrives: Live's insert_device for a native one, or a browser load moved into
// place. Shared so both kinds resolve, warn, and fail alike.

import { refreshParamValues } from "#src/tools/device/update/helpers/params/param-read-back.ts";
import { VALID_DEVICES } from "#src/tools/constants.ts";
import { type PluginFormat } from "#src/mcp-server/live-library/library-types.ts";
import { type BrowserItem } from "#src/tools/device/create/helpers/remote-script-contract.ts";
import { type ParamEntry } from "#src/tools/device/update/device-params-schema.ts";
import { type SettledParams } from "#src/tools/device/update/helpers/call/simpler-pitch-bend.ts";
import { setParamValues } from "#src/tools/device/update/update-device-param-setters.ts";
import {
  errorWithChainsLeft,
  withChainsLeft,
} from "#src/tools/shared/device/helpers/path/chains-left.ts";
import {
  ONE_INSTRUMENT_PER_CHAIN,
  isInstrumentTyped,
} from "#src/tools/shared/device/helpers/chain-info.ts";
import { type ParamResult } from "#src/tools/shared/device/helpers/param-reading.ts";
import {
  pastTheEndReason,
  resolveInsertionPath,
} from "#src/tools/shared/device/helpers/path/insertion-path.ts";
import { positionBeforeKeepLast } from "#src/tools/device/placement/keep-last-analyzer.ts";
import { invalidateDevicePathCache } from "#src/tools/shared/device/helpers/path/with-device-path-cache.ts";
import {
  type WrittenContainer,
  pathField,
} from "#src/tools/shared/validation/object-path-for-api.ts";
import {
  type DeviceKind,
  misfitReason,
  nativeDeviceKind,
  trackMisfitReason,
} from "#src/tools/shared/device/helpers/path/device-fit.ts";
import {
  checkCreationPath,
  missingContainerReason,
  namesNoDeviceReason,
} from "./check-creation-path.ts";

export interface CreateDeviceResult {
  id: string;
  path?: string;
  /** The rack chains the path had to make first ("c2-c3"), when it made any */
  created?: string;
  /** True when a plug-in was loaded into a wrapper */
  hosted?: true;
  /** For a plug-in, the format that loaded (as ppal-library list-plugins names it) */
  format?: PluginFormat;
  /** For a plug-in, whose it is, when known; retry with a `Plug-Ins/<format>/<vendor>/<name>` path for another maker's */
  vendor?: string;
  /** How many params a read of the hosted plug-in lists, when the wrapper said */
  paramCount?: number;
  params?: ParamResult[];
  /** What didn't finish after the device landed */
  detail?: string;
}

/** A device a path put in place. */
export interface CreatedDevice {
  device: LiveAPI;
  entry: CreateDeviceResult;
  /** How the call spelled the container, to name the device again later */
  written: WrittenContainer;
}

/** Where one path puts a device. */
export interface CreationTarget {
  container: LiveAPI;
  /** The index the path named, or null for an append */
  position: number | null;
  /** How the call spelled the container */
  containerPath: string;
  /** The rack chains the path made on the way to the container, if any */
  createdChains?: string;
  /** Every chain the path made, the `c+` one included: what a failure left */
  madeChains?: string;
}

/**
 * Insert a native device at a path (track or chain).
 * @param deviceName - The device, as the call named it
 * @param path - Device path
 * @returns The device, its result entry and how its container was spelled
 * @throws Error when Live turns the insert down
 */
export function insertNativeDevice(
  deviceName: string,
  path: string,
): CreatedDevice {
  // Before the path makes any chain, and before Live is asked, which would
  // refuse a misfit with no reason.
  checkCreationPath(path, deviceName, nativeDeviceKind(deviceName));

  const target = resolveCreationTarget(
    path,
    deviceName,
    nativeDeviceKind(deviceName),
  );

  try {
    return insertInto(target, deviceName, path);
  } catch (error) {
    // The chains the path made stay in the Set whether or not the insert does.
    throw errorWithChainsLeft(error, target.madeChains);
  }
}

// Hand Live the insert at an already-resolved target.
function insertInto(
  target: CreationTarget,
  deviceName: string,
  path: string,
): CreatedDevice {
  const { container } = target;
  const { position: asked, deviceCount } = insertionPosition(target);
  // A native device is never an analyzer, so it always lands before one.
  const position = positionBeforeKeepLast(container, asked, {
    kind: nativeDeviceKind(deviceName),
  });

  const result =
    position != null
      ? (container.call("insert_device", deviceName, position) as [
          string,
          string | number,
        ])
      : (container.call("insert_device", deviceName) as [
          string,
          string | number,
        ]);

  // A positioned insert shifts every later device down a slot; an append can
  // too, when Live re-sorts the chain around it.
  if (position != null || (deviceCount > 0 && appendRenumbers(deviceName))) {
    invalidateDevicePathCache();
  }

  const rawId = result[1];
  const id = rawId ? String(rawId) : null;
  const device = id ? LiveAPI.from(`id ${id}`) : null;

  if (!id || !device?.exists()) {
    // Live refuses an insert by giving back no id and no device. The usual
    // cause is a second instrument in a chain that already has one — that's
    // Live, not a bug, and an audio effect on the same chains succeeds — so
    // name it when the container shows it.
    throw new Error(
      misfitReason(deviceName, nativeDeviceKind(deviceName), container) ??
        insertRefusal(
          deviceName,
          target.position,
          path,
          insertRefusalCause(deviceName, container),
        ),
    );
  }

  return {
    device,
    entry: createdDeviceEntry(id, device, target),
    written: writtenContainer(target),
  };
}

/**
 * Whether inserting this device at the end of a chain can renumber what's
 * already there. Live keeps a chain sorted by device type, so an instrument
 * lands ahead of the audio effects and a MIDI effect ahead of everything: both
 * push siblings down a slot. Only an audio effect is guaranteed to land last.
 * A loaded item is judged by its type, never its name: a preset's name says
 * nothing about the device it holds. A plug-in or Max device can be anything,
 * so it counts as renumbering.
 * @param deviceName - The device being inserted
 * @param item - The browser item it loads from, or null for a native insert
 * @returns True when an append can move a sibling
 */
export function appendRenumbers(
  deviceName: string,
  item?: BrowserItem | null,
): boolean {
  if (item != null) {
    return item.type !== "audio-effect";
  }

  return !(VALID_DEVICES.audioEffects as readonly string[]).includes(
    deviceName,
  );
}

/**
 * Resolve where a path creates a device.
 * @param path - Device insertion path
 * @param deviceName - The device, as the call named it
 * @param kind - The device's kind, or null when it isn't known yet
 * @returns The container, the index named in it, and its spelling
 * @throws Error when the path names no place that takes the device
 */
export function resolveCreationTarget(
  path: string,
  deviceName: string,
  kind: DeviceKind | null,
): CreationTarget {
  const {
    container,
    position,
    containerPath,
    namesNothing,
    createdChains,
    madeChains,
  } = resolveInsertionPath(path);

  if (namesNothing != null) {
    throw new Error(namesNoDeviceReason(path, namesNothing));
  }

  if (!container?.exists()) {
    throw new Error(withChainsLeft(missingContainerReason(path), madeChains));
  }

  // Live ignores a position past the end without a word, so refuse it before
  // anything is made (a browser device would otherwise load first).
  const tooFar = pastTheEndReason(
    position,
    container.getChildCount("devices"),
    path,
  );

  // Before Live is asked, which would refuse a misfit with no reason.
  const misfit = tooFar ?? trackMisfitReason(deviceName, kind, container);

  if (misfit != null) {
    throw new Error(withChainsLeft(misfit, madeChains));
  }

  return { container, position, containerPath, createdChains, madeChains };
}

/**
 * The index to hand Live. Live rejects 0 on an empty chain, so that appends.
 * @param target - Where the device goes
 * @param target.container - The container
 * @param target.position - The index the path named, or null for an append
 * @returns The index (null appends) and the devices already in the container
 */
export function insertionPosition({ container, position }: CreationTarget): {
  position: number | null;
  deviceCount: number;
} {
  const deviceCount = container.getChildCount("devices");

  return {
    position: position === 0 && deviceCount === 0 ? null : position,
    deviceCount,
  };
}

/**
 * The error for a device Live wouldn't take at a path.
 * @param deviceName - The device, as the call named it
 * @param position - The index the path named, or null for an append
 * @param path - The path as the call wrote it
 * @param cause - Why Live turned it down, when we can name it
 * @returns The message
 */
export function insertRefusal(
  deviceName: string,
  position: number | null,
  path: string,
  cause?: string | null,
): string {
  const positionDesc = position != null ? `position ${position}` : "end";
  const refusal = `could not insert "${deviceName}" at ${positionDesc} in path "${path}"`;

  return cause == null ? refusal : `${refusal}: ${cause}`;
}

/**
 * Why Live turned an insert down, when the container says it plainly enough.
 * Live refuses a second instrument in a chain that already has one and gives
 * back no id and no reason, so the caller sees only that the insert failed.
 * @param deviceName - The device, as the call named it
 * @param container - The track or chain it was headed for
 * @returns The cause, or undefined when nothing obvious accounts for it
 */
export function insertRefusalCause(
  deviceName: string,
  container: LiveAPI,
): string | undefined {
  const isInstrument = (
    VALID_DEVICES.instruments as readonly string[]
  ).includes(deviceName);

  return isInstrument && container.someChild("devices", isInstrumentTyped)
    ? ONE_INSTRUMENT_PER_CHAIN
    : undefined;
}

/**
 * How the call spelled the container a device went into. A held container
 * follows its rack when a later entry pushes it along, and then the spelling
 * no longer names it, so the check only holds while it hasn't moved.
 * @param target - Where the device was created
 * @param target.container - The container
 * @param target.containerPath - How the call spelled the container
 * @returns The container and its spelling
 */
export function writtenContainer({
  container,
  containerPath,
}: CreationTarget): WrittenContainer {
  const heldAt = container.path;

  return {
    container: () => (container.path === heldAt ? container : null),
    path: containerPath,
  };
}

/**
 * A created device's result entry, named in the call's own spelling.
 * @param id - The device's id
 * @param device - The device
 * @param target - Where it was created
 * @returns The entry's id, path, and the chains it took to get there
 */
export function createdDeviceEntry(
  id: string,
  device: LiveAPI,
  target: CreationTarget,
): CreateDeviceResult {
  const { createdChains } = target;

  return {
    id,
    ...pathField(device, writtenContainer(target)),
    ...(createdChains == null ? {} : { created: createdChains }),
  };
}

/**
 * Apply the call's name and params to one created device.
 * @param device - The created device
 * @param entry - Its result entry, which gains any params outcome
 * @param displayName - The name for this device, if any
 * @param params - {name, value} entries applied to each created device
 * @param landed - Told what has changed in Live, once it has
 * @param settled - Params already written by the caller, by entry
 * @returns The entry
 */
export function labelCreatedDevice(
  device: LiveAPI,
  entry: CreateDeviceResult,
  displayName: string | undefined,
  params: ParamEntry[] | undefined,
  landed: (phrase: string) => void,
  settled?: SettledParams,
): CreateDeviceResult {
  if (displayName != null) {
    device.set("name", displayName);
    landed("name");
  }

  if (params != null) {
    // Every param the call named comes back, written or not.
    const outcomes = setParamValues(device, params, false, undefined, settled);

    if (outcomes.length > 0) {
      entry.params = refreshParamValues(outcomes);
    }
  }

  return entry;
}
