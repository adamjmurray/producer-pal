// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { askedAnythingElse } from "#src/tools/shared/helpers/target-notes.ts";
import { type AppliedTarget } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import {
  type DeviceChecked,
  type DevicePayload,
} from "./check-device-update.ts";

/** Options that make no sound. */
const SILENT_OPTIONS = ["name", "color"];

/**
 * Whether an update asked for something a frozen track won't play: anything but
 * a name or color.
 * @param target - The target
 * @param checked - The checked call
 * @returns True when the change isn't heard on a frozen track
 */
export function unheardDeviceWrite(
  target: AppliedTarget<DevicePayload>,
  checked: DeviceChecked,
): boolean {
  return (
    "wrap" in target.data ||
    checked.lists.destinations.some((toPath) => toPath != null) ||
    askedAnythingElse(checked.options, SILENT_OPTIONS)
  );
}
