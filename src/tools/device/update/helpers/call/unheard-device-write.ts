// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type AppliedTarget } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import {
  type DeviceChecked,
  type DevicePayload,
} from "./check-device-update.ts";

/**
 * What an update can change without a sound, by what its write tells
 * `noteLanded`. Picking a variation is silent until it is recalled, which is
 * reported on its own.
 */
export const SILENT_CHANGES = {
  name: "name",
  color: "color",
  variationIndex: "variation index",
} as const;

const SILENT: ReadonlySet<string> = new Set(Object.values(SILENT_CHANGES));

/**
 * Whether an update changed something a frozen track won't play: anything that
 * landed and makes a sound.
 * @param target - The target
 * @param _checked - The checked call
 * @param _entry - The target's entry
 * @param landed - What the write changed
 * @returns True when the change isn't heard on a frozen track
 */
export function unheardDeviceWrite(
  target: AppliedTarget<DevicePayload>,
  _checked: DeviceChecked,
  _entry: object,
  landed: readonly string[],
): boolean {
  // A wrap reports no steps: once it is written, the rack is there.
  return "wrap" in target.data || landed.some((change) => !SILENT.has(change));
}
