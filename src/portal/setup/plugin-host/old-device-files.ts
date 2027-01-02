// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { libraryPathExists } from "#src/mcp-server/rpc/remote-script/user-library/user-library-fs.ts";
import { type OldDeviceFile } from "#src/shared/max/device-install-status.ts";
import { OLD_DEVICE_FILES, pluginHostPath } from "./plugin-host-wrappers.ts";

/**
 * The companion devices in a User Library from a release that named them
 * differently. They never make an install incomplete. Changes nothing.
 *
 * @param userLibrary - Absolute path to the User Library, or null when there is none
 * @returns One entry per old file that is there
 */
export function findOldDeviceFiles(
  userLibrary: string | null,
): OldDeviceFile[] {
  if (userLibrary == null) {
    return [];
  }

  return OLD_DEVICE_FILES.map((file) => ({
    fileName: file.fileName,
    path: pluginHostPath(userLibrary, file),
    replacedBy: file.replacedBy,
  })).filter(({ path }) => libraryPathExists(path));
}
