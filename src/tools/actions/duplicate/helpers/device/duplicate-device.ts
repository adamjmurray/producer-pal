// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { isProducerPalDevice } from "#src/tools/shared/device/is-producer-pal-device.ts";
import { joinDetails } from "#src/tools/shared/helpers/entry-details.ts";
import {
  automationNotCopied,
  newTargetNotes,
  noteTarget,
} from "#src/tools/shared/helpers/target-notes.ts";
import { targetLabel } from "#src/tools/shared/validation/object-path-for-api.ts";
import { type DeviceCopy } from "./device-copy-entry.ts";
import { checkDeviceCopyDestination } from "./device-copy-finish.ts";
import { copyDeviceInPlace } from "./remote-script-copy/in-place-device-copy.ts";
import { copyThroughTempTrack } from "./temp-track-device-copy.ts";

/**
 * Duplicate a device. With the remote script, Live copies it itself; without
 * it, or for an instrument (Live refuses those), the track holding the device
 * is duplicated and the copy taken off it:
 * 1. Duplicate the track containing the device
 * 2. Move the duplicated device to the destination
 * 3. Delete the temporary track
 *
 * A destination that can't take the copy is refused before any copy is made.
 * What only Live's refusal shows, once the copy is moved, still deletes it.
 *
 * Once the copy is placed, the device exists: a name that won't take, or a
 * temp track that won't go, is on its entry rather than a throw. Neither route
 * brings the device's automation, so the entry says that too.
 * @param device - LiveAPI device object to duplicate
 * @param toPath - Destination path (e.g., "t1/d0", "t0/d0/c0/d1")
 * @param name - Optional name for the duplicated device
 * @param deadline - The request deadline from ToolContext
 * @returns The new device's entry
 * @throws Error when no copy was made, including a destination that can't
 *   take it
 */
export async function duplicateDevice(
  device: LiveAPI,
  toPath: string | undefined,
  name: string | undefined,
  deadline?: number | null,
): Promise<DeviceCopy> {
  // A copy would be a second Producer Pal device fighting the first for the
  // same connection — and the track-duplication workaround below spawns one
  // before it ever reaches the destination.
  if (isProducerPalDevice(device)) {
    throw new Error(
      `cannot duplicate the Producer Pal device ${targetLabel(device)}`,
    );
  }

  // Read before any copy exists: a temp track shifts every later track index,
  // so a path read inside the copy would name the wrong track.
  const sourceLabel = targetLabel(device);
  const notes = newTargetNotes();

  // Before either route makes a copy, so a destination that can't take it
  // leaves nothing to delete. The default spot, just after the source, always can.
  if (toPath != null) {
    checkDeviceCopyDestination(device, toPath, sourceLabel);
  }

  const copy =
    (await copyDeviceInPlace(
      device,
      toPath,
      name,
      sourceLabel,
      notes,
      deadline,
    )) ?? copyThroughTempTrack(device, toPath, name, sourceLabel, notes);

  noteTarget(notes, automationNotCopied("the device"));

  return { ...copy, detail: joinDetails(notes.said) };
}
