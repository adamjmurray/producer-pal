// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Presets (.adv, and .adg racks) from Live's browser. The Live API can't load
// one, so the Producer Pal remote script does: onto a temp track for
// create-device, or in place of a device for update-device.

import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { VALID_DEVICES } from "#src/tools/constants.ts";
import {
  type BrowserItem,
  type BrowserItemHotswap,
  type BrowserItemResolution,
  type PresetScope,
  REMOTE_SCRIPT_ROUTES,
} from "#src/tools/device/create/helpers/remote-script-contract.ts";
import { whyUnavailable } from "#src/tools/shared/remote-script/outdated-remote-script.ts";
import { markMayHaveLanded } from "#src/tools/shared/remote-script/remote-script-route.ts";
import {
  remoteScriptExpiry,
  remoteScriptWait,
} from "#src/tools/shared/remote-script/remote-script-wait.ts";
import {
  REQUEST_OUT_OF_TIME,
  unreachedDetail,
} from "#src/tools/shared/validation/lists/named-targets.ts";
import { remoteScriptSetup } from "#src/tools/shared/remote-script/remote-script-setup.ts";
import {
  type BrowserDeviceAmbiguousError,
  lookupOutOfTime,
} from "./browser-devices.ts";

/**
 * Why nothing loads when the remote script isn't answering.
 * @param manage - Whether the caller can use ppal-manage
 * @returns The reason, with how to get the script
 */
export function presetNeedsRemoteScript(manage: boolean): string {
  return `loading a preset needs the Producer Pal remote script, which isn't answering; ${remoteScriptSetup(manage)}`;
}

/** The remote script's section `type` for each kind of native device. */
const NATIVE_SECTIONS = [
  { type: "instrument", devices: VALID_DEVICES.instruments },
  { type: "midi-effect", devices: VALID_DEVICES.midiEffects },
  { type: "audio-effect", devices: VALID_DEVICES.audioEffects },
] as const;

/** Live's device `type` values, as the remote script's section `type`. */
const DEVICE_TYPE_SECTIONS: Record<number, string> = {
  1: "instrument",
  2: "audio-effect",
  4: "midi-effect",
};

/** A hotswap that timed out may still have happened in Live. */
const HOTSWAP_UNFINISHED =
  "Live may have loaded it anyway, so check the device before re-running";

/**
 * What loading a preset onto a device did: the device there now, or why not.
 * `changed` marks a failure after Live had already changed the device;
 * `unfinished` one where Live may still change it.
 */
export type PresetHotswap =
  | { replaced: boolean; device: LiveAPI; removedProducerPal?: true }
  | { error: string; changed?: true; unfinished?: true };

/**
 * Find a preset in Live's browser.
 * @param preset - The preset as the call named it
 * @param scope - The device whose presets it's searched among, if any
 * @param deadline - The request deadline from ToolContext
 * @param manage - Whether the caller can use ppal-manage
 * @returns The item
 * @throws Error when the remote script isn't answering, or no one preset has
 *   that name
 */
export async function resolveBrowserPreset(
  preset: string,
  scope: PresetScope | undefined,
  deadline: number | null | undefined,
  manage: boolean,
): Promise<BrowserItem> {
  const waitMs = remoteScriptWait(deadline);
  const lookUpFailed = (why: string): Error =>
    new Error(`could not look up preset "${preset}": ${why}`);

  // Every lookup runs before anything is loaded, so nothing changed yet.
  if (waitMs == null) {
    throw lookUpFailed(`${REQUEST_OUT_OF_TIME}; nothing changed`);
  }

  const started = Date.now();
  const response = await requestNode<BrowserItemResolution>(
    REMOTE_SCRIPT_ROUTES.resolvePreset,
    {
      name: preset,
      expiresInMs: remoteScriptExpiry(waitMs),
      // Node reads the running Live's library database for a name the browser
      // lacks (Live 12.4 returns "12.4", which V8 coerces to a number).
      liveVersion: String(LiveAPI.from("live_app").call("get_version_string")),
      ...(scope == null ? {} : { scope }),
    },
    waitMs,
  );

  // Whoever ran out of time, nothing was loaded yet.
  if (!response.success && Date.now() - started >= waitMs) {
    throw lookUpFailed(lookupOutOfTime("nothing changed"));
  }

  if (!response.success || response.result == null) {
    throw lookUpFailed(response.error ?? "no answer");
  }

  const resolution = response.result;

  if (!resolution.available) {
    throw new Error(
      whyUnavailable(resolution, presetNeedsRemoteScript(manage), manage),
    );
  }

  if ("error" in resolution) {
    throw "outOfTime" in resolution
      ? lookUpFailed(lookupOutOfTime("nothing changed"))
      : new Error(resolution.error);
  }

  return resolution.item;
}

/** The most devices an ambiguous name's preset is looked for under. */
const MAX_DEVICES_FOR_PRESET = 5;

/**
 * Find a preset when the device name it came with matches several devices:
 * look under each, and load it if exactly one preset turns up.
 * @param preset - The preset as the call named it
 * @param device - The device as the call named it
 * @param ambiguity - The device lookup's refusal, with the devices it matched
 * @param deadline - The request deadline from ToolContext
 * @param manage - Whether the caller can use ppal-manage
 * @returns The item
 * @throws The ambiguity when no one preset turns up, or the lookup's own error
 *   when it ran out of time
 */
export async function resolvePresetUnderAny(
  preset: string,
  device: string,
  ambiguity: BrowserDeviceAmbiguousError,
  deadline: number | null | undefined,
  manage: boolean,
): Promise<BrowserItem> {
  const { candidates } = ambiguity;

  if (candidates.length > MAX_DEVICES_FOR_PRESET) {
    throw ambiguity;
  }

  const items = new Map<string, BrowserItem>();

  for (const candidate of candidates) {
    try {
      const scope = presetScopeForDevice(device, candidate);
      const item = await resolveBrowserPreset(preset, scope, deadline, manage);

      items.set(`${item.type}\n${item.path}`, item);
    } catch (error) {
      // Out of time, a miss may only mean the search didn't finish.
      if (remoteScriptWait(deadline) == null) {
        throw error;
      }
    }
  }

  const [only, ...more] = items.values();

  if (only == null || more.length > 0) {
    throw ambiguity;
  }

  return only;
}

/**
 * Where a device the call named keeps its presets.
 * @param device - The device as the call named it
 * @param item - Its browser item, or null for a native device named exactly
 * @returns The scope to search a preset name in
 */
export function presetScopeForDevice(
  device: string,
  item: BrowserItem | null,
): PresetScope {
  // The checks know devices by their own names, not by how the call spelled
  // one ("Instruments/Operator").
  if (item != null) {
    return {
      type: item.type,
      path: item.path,
      device: item.name.replace(/\.amxd$/i, ""),
    };
  }

  const section = NATIVE_SECTIONS.find(({ devices }) =>
    (devices as readonly string[]).includes(device),
  );

  return { type: section?.type ?? "instrument", path: device, device };
}

/**
 * Where a device in the Set keeps its presets: under its own device in the
 * browser first, then anywhere, since a preset for it may be a rack.
 * @param device - The device
 * @returns The scope to search a preset name in
 */
export function presetScopeForTarget(device: LiveAPI): PresetScope {
  const name = device.getProperty("class_display_name") as string;
  const type = DEVICE_TYPE_SECTIONS[device.getProperty("type") as number];

  return {
    type: type ?? "instrument",
    path: name,
    device: name,
    orAnywhere: true,
  };
}

/**
 * Load a preset in place of a device. The device at the same path afterwards
 * is the old one when Live kept it (a preset for the same device), or a new
 * one (another device, a rack).
 * @param device - The device to load it onto
 * @param item - The preset
 * @param deadline - The request deadline from ToolContext
 * @param manage - Whether the caller can use ppal-manage
 * @returns The device there now, or why nothing loaded
 */
export async function hotswapPreset(
  device: LiveAPI,
  item: BrowserItem,
  deadline: number | null | undefined,
  manage: boolean,
): Promise<PresetHotswap> {
  const waitMs = remoteScriptWait(deadline);

  if (waitMs == null) {
    return { error: unreachedDetail("target") };
  }

  const devicePath = device.path;
  const started = Date.now();
  const response = await requestNode<BrowserItemHotswap>(
    REMOTE_SCRIPT_ROUTES.hotswap,
    {
      type: item.type,
      path: item.path,
      devicePath,
      deviceName: device.getName(),
      expiresInMs: remoteScriptExpiry(waitMs),
    },
    waitMs,
  );

  if (!response.success || response.result == null) {
    const error = response.error ?? "the remote script returned nothing";

    // Past V8's wait, Live may still be loading it.
    if (!response.success && Date.now() - started >= waitMs) {
      markMayHaveLanded();

      return { error: `${error}; ${HOTSWAP_UNFINISHED}`, unfinished: true };
    }

    return { error };
  }

  const result = response.result;

  if (!result.available) {
    return {
      error: whyUnavailable(result, presetNeedsRemoteScript(manage), manage),
    };
  }

  if ("error" in result) {
    if (result.unfinished === true) {
      markMayHaveLanded();
    }

    return {
      error:
        result.unfinished === true
          ? `${result.error}; ${HOTSWAP_UNFINISHED}`
          : result.error,
      ...(result.changed === true ? { changed: true as const } : {}),
      ...(result.unfinished === true ? { unfinished: true as const } : {}),
    };
  }

  return {
    replaced: result.replaced,
    device: LiveAPI.from(devicePath),
    ...(result.removedProducerPal === true && { removedProducerPal: true }),
  };
}
