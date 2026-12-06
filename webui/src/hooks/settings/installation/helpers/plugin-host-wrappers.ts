// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The Installation tab's companion devices (plug-in host wrappers, MPE
// adapter): their install label, status line and failure check. Keep their
// text and logic in this file.

/** The install button's label when a companion device needs installing. */
export const WRAPPER_INSTALL_LABEL = "Install the companion devices";

/** How an installed companion device compares with the one the server carries. */
export type PluginHostWrapperStatus = "missing" | "current" | "differs";

/** One companion device as `GET /device-install` reports it. */
export interface PluginHostWrapperState {
  name: string;
  path: string;
  state: PluginHostWrapperStatus;
}

/**
 * @param status - The server's device-install status
 * @param status.pluginHost - Each wrapper's state
 * @returns The install button's label, or null when no wrapper needs installing
 */
export function wrapperInstallLabel(status: {
  pluginHost?: PluginHostWrapperState[];
}): string | null {
  return needsInstall(status.pluginHost) ? WRAPPER_INSTALL_LABEL : null;
}

/**
 * The line saying whether the companion devices are in the User Library.
 * @param status - The server's device-install status
 * @param status.pluginHost - Each wrapper's state
 * @param status.problem - Why the device can't be installed, if it can't
 * @returns The line, or null when there is nothing to say about the wrappers
 */
export function wrapperStatusLine(status: {
  pluginHost?: PluginHostWrapperState[];
  problem?: string | null;
}): { text: string; tone: "good" | "warn" } | null {
  const { pluginHost, problem } = status;
  // A development device can't run the install, but its wrappers still matter.
  const isDevBuild = problem === "not-frozen";

  if (pluginHost == null || (problem != null && !isDevBuild)) {
    return null;
  }

  if (!needsInstall(pluginHost)) {
    return { text: "Companion devices: installed", tone: "good" };
  }

  const each = pluginHost.map(
    ({ name, state }) =>
      `${name} ${state === "missing" ? "is not installed" : state === "differs" ? "differs from this build" : "is installed"}`,
  );

  return {
    text: `Companion devices: ${each.join("; ")}`,
    tone: "warn",
  };
}

/**
 * @param body - An install response body
 * @param body.pluginHost - What the install did to each wrapper
 * @returns Whether any wrapper failed to install
 */
export function wrapperInstallFailed(body: {
  pluginHost?: { ok?: boolean }[];
}): boolean {
  return body.pluginHost?.some((part) => part.ok === false) === true;
}

function needsInstall(wrappers: PluginHostWrapperState[] | undefined): boolean {
  return wrappers?.some(({ state }) => state !== "current") === true;
}
