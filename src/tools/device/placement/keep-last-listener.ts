// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A PPal Analyzer with Keep Last on moves itself to the end of its chain, so no
// write puts a device after it: the device goes just before it instead. Every
// path that places a device runs its index through here.

import { probePluginHost } from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import { type DeviceKind } from "#src/tools/shared/device/helpers/path/device-fit.ts";
import { isAnalyzerItemName } from "#src/tools/device/placement/analyzer-device-name.ts";
import { toLiveApiId } from "#src/tools/shared/helpers/live-api-values.ts";

const MAX_AUDIO_EFFECT = "MxDeviceAudioEffect";

/** What a placement is about, beyond where it is headed. */
export interface Placing {
  /** The device going in, when it exists already (a move, a browser load) */
  device?: LiveAPI;
  /** The device is known to be a listener without asking it */
  listener?: boolean;
  /** Devices in the container that leave it in the same call */
  leaving?: LiveAPI[];
  /** The kind going in, for `insert_device`; left out or null is held back */
  kind?: DeviceKind | null;
}

/**
 * Where a device may go in a container: the index asked for, unless that is
 * past a listener whose Keep Last is on, and then the listener's own index, so
 * the device lands just before it. A listener placed itself isn't held back,
 * since listeners ignore each other.
 *
 * Indexes read as `move_device` reads them: against the container as it is
 * now, which still holds a device being moved within it.
 * @param container - The track or chain the device is going into
 * @param position - The index asked for, or null to append
 * @param placing - What is being placed
 * @returns The index to use; null still appends
 */
export function positionBeforeKeepLast(
  container: LiveAPI,
  position: number | null,
  placing: Placing = {},
): number | null {
  // Live appends a MIDI effect or instrument ahead of every audio effect, so
  // ahead of the listener. The listener's own index would be refused: it can
  // follow the instrument, where neither kind can go.
  if (
    position == null &&
    (placing.kind === "midi-effect" || placing.kind === "instrument")
  ) {
    return null;
  }

  const ids = container.getChildIds("devices");
  const skipped = new Set(
    [placing.device, ...(placing.leaving ?? [])]
      .filter((device) => device != null)
      .map((device) => toLiveApiId(device.id)),
  );

  // Only what sits before the new index can end up before the device.
  for (const [index, id] of ids.slice(0, position ?? ids.length).entries()) {
    if (skipped.has(id) || askKeepLast(LiveAPI.from(id)) !== true) {
      continue;
    }

    return isListener(placing) ? position : index;
  }

  return position;
}

/**
 * Ask a device whether it is a PPal Analyzer, over the plug-in host bus. Users
 * can rename a device, so its name says nothing. Only Max audio effects can be
 * one, so nothing else is asked. A listener built before Keep Last doesn't
 * answer, so it reads as no listener at all, and nothing is kept from it.
 * @param device - The device to ask
 * @returns Its Keep Last setting, or null when it isn't a listener
 */
export function askKeepLast(device: LiveAPI): boolean | null {
  if (device.getProperty("class_name") !== MAX_AUDIO_EFFECT) {
    return null;
  }

  const reply = probePluginHost(device.id, "listener_info");

  // `listener` is the old name, which 2.7.0 devices answer with.
  return reply?.success === true && reply.listener === true
    ? reply.keepLast === true
    : null;
}

/**
 * Tell a device that was just placed. A listener that moved to another chain
 * may never hear from the one it left (a temp track is deleted), so the ask
 * makes it look at where it is now. Anything but a listener ignores it.
 * @param device - The device that was placed
 */
export function refreshListener(device: LiveAPI): void {
  askKeepLast(device);
}

/**
 * Whether a browser item is the PPal Analyzer, under its current or old name. A
 * load can place the device before its script is up to answer, so its name
 * tells it.
 * @param name - The browser item's name
 * @returns True for the analyzer's file
 */
export function isListenerItem(name: string): boolean {
  return isAnalyzerItemName(name);
}

// Asked last, so a write with no Keep Last listener in the way never asks it.
function isListener({ device, listener }: Placing): boolean {
  return listener === true || (device != null && askKeepLast(device) != null);
}
