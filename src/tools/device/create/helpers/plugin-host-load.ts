// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import {
  type PluginCategory,
  type ResolvedPlugin,
} from "#src/mcp-server/live-library/library-types.ts";
import {
  NO_ANSWER,
  requestPluginHost,
  unsavedPluginState,
} from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import {
  LIVE_API_DEVICE_TYPE_AUDIO_EFFECT,
  LIVE_API_DEVICE_TYPE_INSTRUMENT,
} from "#src/tools/constants.ts";
import { WRAPPER_NAMES } from "#src/tools/shared/device/helpers/params/hosted-plugin-reading.ts";

/** What the wrapper's `load` op takes. */
export interface PluginLoadRequest {
  /** The format `vst~` loads it as */
  format: "VST3" | "AU" | "VST2";
  /**
   * What `vst~` loads by: the bundle name without its extension (VST3, VST2),
   * or the AU's name without its vendor.
   */
  file: string;
  /**
   * The file's full path (VST3, VST2), which the wrapper tries when the name
   * finds nothing: `vst~` only finds names in the folders Max knows.
   */
  path?: string;
  /**
   * The plug-in inside a VST3 bundle that holds several. Left out otherwise:
   * Max can't search a bundle that has no moduleinfo.json.
   */
  sub?: string;
  /**
   * The other plug-ins in the same VST3 bundle. A newer Max scan knows a
   * plug-in by its name, and not every one in a bundle: the wrapper then loads
   * one of these and picks this plug-in by subname.
   */
  siblings?: string[];
  /**
   * The ids Max may know this plug-in by, for a VST3 bundle that holds
   * several. A load by path ignores `sub`, so the wrapper sends one of these
   * with the path instead.
   */
  ids?: number[];
  /**
   * The plug-in's name, as Live's browser shows it. Also what a newer Max scan
   * knows it by, so the wrapper tries it when `file` finds nothing.
   */
  name: string;
  /** Whether the plug-in is an instrument. */
  synth: boolean;
}

/** A plug-in to host: what to tell a wrapper, and the wrapper that suits it. */
export interface PluginPlan {
  request: PluginLoadRequest;
  plugin: ResolvedPlugin;
  /** The browser name of the wrapper device that suits the plug-in's kind */
  wrapperName: string;
}

/**
 * Work out what to tell a wrapper to load, before touching anything: look the
 * name up in Live's plug-in database.
 * @param name - Plug-in name as Live's browser shows it
 * @returns The wrapper request, the plug-in it loads, and the wrapper to use
 * @throws When the name doesn't resolve
 */
export async function resolvePluginPlan(name: string): Promise<PluginPlan> {
  const plugin = await resolvePluginName(name);

  return {
    request: {
      format: plugin.format === "VST" ? "VST2" : plugin.format,
      file: loadFile(plugin),
      ...(plugin.format !== "AU" && {
        path: plugin.file.replaceAll("\\", "/"),
      }),
      ...(plugin.format === "VST3" && plugin.shared && { sub: plugin.name }),
      ...(plugin.siblings != null && { siblings: plugin.siblings }),
      ...(plugin.ids != null && { ids: plugin.ids }),
      name: plugin.name,
      synth: plugin.category === "instrument",
    },
    plugin,
    wrapperName:
      plugin.category === "instrument"
        ? WRAPPER_NAMES.instrument
        : WRAPPER_NAMES.effect,
  };
}

/**
 * Work out what to tell an existing wrapper to load, before touching it: look
 * the name up and check the plug-in suits the wrapper.
 * @param deviceId - Live id of the wrapper device
 * @param name - Plug-in name as Live's browser shows it
 * @returns The wrapper request, and the plug-in it loads
 * @throws When the name doesn't resolve, or suits the other kind of wrapper
 */
export async function planPluginLoad(
  deviceId: string,
  name: string,
): Promise<{ request: PluginLoadRequest; plugin: ResolvedPlugin }> {
  const { request, plugin } = await resolvePluginPlan(name);

  checkWrapperKind(deviceId, plugin);

  return { request, plugin };
}

/**
 * Tell a wrapper to load its plug-in, and wait for it.
 * @param deviceId - Live id of the wrapper device
 * @param plan - What to load
 * @param maxWaitMs - Wait at most this long, when that is less than a load's usual wait
 * @returns `failure` when the plug-in didn't load; `unsaved` when it loaded
 *   but the wrapper didn't save its state
 */
export async function loadPluginInto(
  deviceId: string,
  plan: PluginPlan,
  maxWaitMs?: number,
): Promise<{ failure?: string; unsaved?: string }> {
  const name = plan.plugin.name;
  const reply = await requestPluginHost(
    deviceId,
    "load",
    plan.request,
    maxWaitMs,
  );

  if (reply.success) {
    const unsaved = unsavedPluginState(reply);

    return unsaved == null ? {} : { unsaved };
  }

  if (reply.error?.startsWith(NO_ANSWER)) {
    return {
      failure: `could not load "${name}": it didn't finish loading in time`,
    };
  }

  const error = reply.error ?? "no answer";

  return {
    failure: error.startsWith("could not load")
      ? error
      : `could not load "${name}": ${error}`,
  };
}

/**
 * Ask Node's copy of Live's plug-in database for the plug-in.
 * @param name - Plug-in name
 * @returns The plug-in
 */
async function resolvePluginName(name: string): Promise<ResolvedPlugin> {
  // Node needs the running Live version to pick the right database.
  const liveVersion = String(
    LiveAPI.from("live_app").call("get_version_string"),
  );
  const response = await requestNode<ResolvedPlugin>("library.resolvePlugin", {
    name,
    liveVersion,
  });

  if (!response.success || response.result == null) {
    throw new Error(response.error ?? "could not look up the plug-in");
  }

  return response.result;
}

/**
 * Refuse an instrument in an effect wrapper and the other way round. The
 * wrapper reports its kind as the Live device type.
 * @param deviceId - Live id of the wrapper device
 * @param plugin - The plug-in to load
 */
function checkWrapperKind(deviceId: string, plugin: ResolvedPlugin): void {
  const device = LiveAPI.from(deviceId);

  if (!device.exists()) {
    throw new Error(`no device with id ${deviceId}`);
  }

  const wanted = wrapperType(plugin.category);

  if (device.getProperty("type") !== wanted.type) {
    throw new Error(
      `"${plugin.name}" is ${wanted.plugin}: load it into a PPal Plug-in ${wanted.wrapper} wrapper, not device ${deviceId}`,
    );
  }
}

/**
 * @param category - The plug-in's category
 * @returns The Live device type of the wrapper it needs, and wording for errors
 */
function wrapperType(category: PluginCategory): {
  type: number;
  plugin: string;
  wrapper: string;
} {
  return category === "instrument"
    ? {
        type: LIVE_API_DEVICE_TYPE_INSTRUMENT,
        plugin: "an instrument",
        wrapper: "Instrument",
      }
    : {
        type: LIVE_API_DEVICE_TYPE_AUDIO_EFFECT,
        plugin: "an audio effect",
        wrapper: "Effect",
      };
}

/**
 * @param plugin - The plug-in to load
 * @returns What `vst~` loads it by
 */
function loadFile(plugin: ResolvedPlugin): string {
  if (plugin.format === "AU") {
    return plugin.name;
  }

  const leaf = plugin.file.replace(/^.*[\\/]/, "");

  // A VST2 is a .vst bundle on macOS and a .dll on Windows.
  return leaf.replace(
    plugin.format === "VST3" ? /\.vst3$/i : /\.(vst|dll)$/i,
    "",
  );
}
