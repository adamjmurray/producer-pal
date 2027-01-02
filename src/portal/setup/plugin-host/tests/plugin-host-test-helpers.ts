// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { PLUGIN_HOST_WRAPPERS } from "../plugin-host-wrappers.ts";

export const EFFECT = "PPal Plug-in Effect.amxd";
export const INSTRUMENT = "PPal Plug-in Instrument.amxd";
export const MPE_ADAPTER = "PPal MPE Adapter.amxd";
export const LISTENER = "PPal Listener.amxd";
export const CAPTURE = "PPal Capture.amxd";

/**
 * @param version - Text that makes the bytes differ between "versions"
 * @returns A companion device source with different bytes for each device
 */
export function fakeSource(version = "v1"): Record<string, string> {
  return Object.fromEntries(
    PLUGIN_HOST_WRAPPERS.map(({ fileName }) => [
      fileName,
      Buffer.from(`${version} ${fileName}`).toString("base64"),
    ]),
  );
}
