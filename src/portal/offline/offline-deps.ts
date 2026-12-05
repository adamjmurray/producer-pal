// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What the portal's offline answers reach out to. A seam so the tests can run
// them without a network or a filesystem.

import { setTimeout as delay } from "node:timers/promises";
import { findUserLibraryPath } from "#src/mcp-server/live-library/query/user-library-path.ts";
import { installRemoteScriptPart } from "#src/mcp-server/rpc/remote-script/install/remote-script-install-reply.ts";
import {
  remoteScriptPing,
  remoteScriptRequest,
  type RemoteScriptPing,
  type RemoteScriptReply,
  type RemoteScriptRequest,
} from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import {
  installedRemoteScript,
  type InstalledRemoteScript,
} from "#src/mcp-server/rpc/remote-script/remote-script-status.ts";
import { libraryPathExists } from "#src/mcp-server/rpc/remote-script/user-library/user-library-fs.ts";
import {
  type InstallPart,
  type PluginHostPart,
} from "#src/tools/core/helpers/manage-contract.ts";
import { detectAlteredReply } from "../device/detect-altered-reply.ts";
import { findBundledDevice } from "../setup/bundled-device/bundled-device.ts";
import {
  type DeviceFileStatus,
  deviceFileStatus,
} from "../setup/device-file/device-file-status.ts";
import {
  type DeviceInstallResult,
  installDevice,
} from "../setup/device-install.ts";
import { installPluginHostParts } from "../setup/plugin-host/plugin-host-part.ts";

export interface OfflineDeps {
  /** Whether the remote script answers. Never throws. */
  ping: () => Promise<RemoteScriptPing>;
  /** One request to the remote script */
  request: (request: RemoteScriptRequest) => Promise<RemoteScriptReply>;
  /** Install the remote script into a User Library; never throws */
  installRemoteScript: (userLibrary: string) => InstallPart;
  /** Live's User Library, or null when it can't be found */
  findUserLibrary: () => Promise<string | null>;
  /** The device file that shipped with this portal, or null for none */
  findBundledDevice: () => string | null;
  /** Copy the bundled device into a User Library */
  installDevice: (userLibrary: string, source: string) => DeviceInstallResult;
  /** Install the plug-in host wrappers into a User Library; never throws */
  installPluginHost: (userLibrary: string) => PluginHostPart[];
  /** The remote script in a User Library, installed or not */
  installedRemoteScript: (userLibrary: string) => InstalledRemoteScript;
  /** How the device in a User Library compares with the bundled one */
  deviceFileStatus: (userLibrary: string, bundled: string) => DeviceFileStatus;
  fileExists: (path: string) => boolean;
  /** Whether the device at this MCP URL answers with damaged replies. Never throws. */
  replyAltered: (mcpUrl: string) => Promise<boolean>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

export const realOfflineDeps: OfflineDeps = {
  ping: remoteScriptPing,
  // Every portal request is the portal's own, so its reasons are worded for it.
  request: (request) => remoteScriptRequest({ ...request, asker: "portal" }),
  installRemoteScript: installRemoteScriptPart,
  findUserLibrary: findUserLibraryPath,
  findBundledDevice,
  installDevice,
  installPluginHost: installPluginHostParts,
  installedRemoteScript,
  deviceFileStatus,
  fileExists: libraryPathExists,
  replyAltered: detectAlteredReply,
  sleep: delay,
  now: Date.now,
};
