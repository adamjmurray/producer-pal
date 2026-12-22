// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A hosted plug-in lives inside a Producer Pal wrapper device (a Max for Live
// device around `vst~`). It reads as the plug-in it hosts, with its real params
// addressed as `h<number>`.

import {
  type PluginHostResponse,
  probePluginHost,
} from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import { type PluginFormat } from "#src/mcp-server/live-library/library-types.ts";
import { MAX_READ_PARAMS } from "#src/tools/shared/device/helpers/params/param-read-cap.ts";

/** The Max device classes a wrapper can have. Users can rename a device, so the class is the only fixed thing to go by. */
export const WRAPPER_CLASSES = new Set([
  "MxDeviceAudioEffect",
  "MxDeviceInstrument",
]);

/** What the two wrappers are called, in Live's browser and until renamed. */
export const WRAPPER_NAMES = {
  effect: "PPal Plug-in Effect",
  instrument: "PPal Plug-in Instrument",
} as const;

const DEFAULT_WRAPPER_NAMES: ReadonlySet<string> = new Set(
  Object.values(WRAPPER_NAMES),
);

/**
 * The format each spelling in a wrapper's `loaded` stands for: its `C74_<format>`
 * prefix, or the file's extension when the plug-in was loaded by path.
 */
const LOADED_FORMATS: ReadonlyMap<string, PluginFormat> = new Map([
  ["vst3", "VST3"],
  ["au", "AU"],
  ["vst", "VST"],
  ["dll", "VST"],
]);

/** Why a wrapper with a saved plug-in has none loaded. */
export const PLUGIN_NOT_LOADED =
  "plug-in not loaded (not installed on this computer?); its saved state is kept for when it is";

/** Why, while the wrapper is still bringing its saved plug-in back. */
export const PLUGIN_LOADING = "plug-in still loading; try again in a moment";

/** Said of a wrapper that never had a plug-in. */
export const NO_PLUGIN_LOADED = "no plug-in loaded";

/** A device that hosts a plug-in. */
export interface HostedPlugin {
  /** The plug-in's name, or null when the wrapper has none loaded. */
  label: string | null;
  /** The loaded plug-in's format, when the wrapper says enough to tell. */
  format?: PluginFormat;
  /** With no plug-in loaded: the name of the one it was saved with, if any. */
  missing: string | null;
  /** The saved plug-in isn't loaded yet, after a Set load or a duplicate. */
  loading?: true;
}

/** One param of a hosted plug-in, as a read lists it. */
export interface HostedParamRead {
  id: string;
  name: string;
  value?: string;
}

/** A page of a hosted plug-in's params, and how many matched in all. */
export interface HostedParams {
  parameters: HostedParamRead[];
  total: number;
}

/** What the wrapper sends for one param. */
interface WrapperParam {
  index: number;
  name: string;
  display?: string;
}

/**
 * Whether a device is a plug-in host wrapper. Only Max audio effects and
 * instruments are asked, and a device that isn't a wrapper doesn't answer, so
 * the check costs nothing for it.
 * @param device - A device
 * @returns The hosted plug-in, or null for any other device
 */
export function detectHostedPlugin(device: LiveAPI): HostedPlugin | null {
  const className = device.getProperty("class_name");

  if (typeof className !== "string" || !WRAPPER_CLASSES.has(className)) {
    return null;
  }

  return hostedPluginFromInfo(device.id);
}

/**
 * Ask a wrapper which plug-in it hosts.
 * @param deviceId - Live id of the wrapper device
 * @returns The hosted plug-in, or null when no wrapper answers
 */
export function hostedPluginFromInfo(deviceId: string): HostedPlugin | null {
  const reply = probePluginHost(deviceId, "info");

  if (reply == null) {
    return null;
  }

  const label = pluginLabel(reply);

  const missing = label == null ? missingName(reply) : null;
  const format = label == null ? undefined : loadedFormat(reply);

  return {
    label,
    ...(format != null && { format }),
    missing,
    ...(missing != null && reply.loading === true && { loading: true }),
  };
}

/**
 * Why a wrapper has no plug-in to read or write.
 * @param hosted - The plug-in the device hosts
 * @returns The reason, or null when a plug-in is loaded
 */
export function noPluginDetail(hosted: HostedPlugin): string | null {
  if (hosted.label != null) {
    return null;
  }

  if (hosted.missing == null) {
    return NO_PLUGIN_LOADED;
  }

  return hosted.loading ? PLUGIN_LOADING : PLUGIN_NOT_LOADED;
}

/**
 * Whether a wrapper still has its default name, so it adds nothing to the
 * plug-in it reads as.
 * @param name - The device's name
 * @returns True for a wrapper's default name
 */
export function isDefaultWrapperName(name: string): boolean {
  return DEFAULT_WRAPPER_NAMES.has(name);
}

/**
 * The id a hosted plug-in's param is addressed by.
 * @param index - The param's number in the plug-in (the first is 1)
 * @returns The id, like `h56`
 */
export function hostedParamId(index: number): string {
  return `h${index}`;
}

/**
 * @param id - A param id a call sent
 * @returns The plug-in's number for the param when the id is an `h` id, else null
 */
export function parseHostedParamId(id: string): number | null {
  const match = /^h(\d+)$/i.exec(id.trim());

  return match ? Number(match[1]) : null;
}

/**
 * Read a page of a hosted plug-in's params, never more than a read lists.
 * @param device - The wrapper device
 * @param includeValues - Whether to add each param's value as the plug-in
 *   displays it
 * @param search - Case-insensitive name filter
 * @param offset - Matches to skip before the page
 * @returns The params and how many matched, or null when the plug-in can't be
 *   read
 */
export function readHostedParams(
  device: LiveAPI,
  includeValues: boolean,
  search?: string,
  offset = 0,
): HostedParams | null {
  const needle = search?.trim();
  const reply = probePluginHost(device.id, "params", {
    ...(needle && { search: needle }),
    ...(offset > 0 && { offset }),
    limit: MAX_READ_PARAMS,
  });

  if (reply?.success !== true) {
    return null;
  }

  const params = (reply.params ?? []) as WrapperParam[];

  return {
    parameters: params.map((param) => ({
      id: hostedParamId(param.index),
      name: param.name,
      ...(includeValues &&
        param.display != null && { value: param.display.trim() }),
    })),
    total: Number(reply.total ?? params.length),
  };
}

/**
 * How many params a read matches for a hosted plug-in: the wrapper hides some,
 * so this is not the plug-in's own count.
 * @param deviceId - Live id of the wrapper device
 * @returns The count, or null when the wrapper gives none
 */
export function countHostedParams(deviceId: string): number | null {
  // A zero-size page: only the total is wanted.
  const reply = probePluginHost(deviceId, "params", { limit: 0 });
  const total = reply?.success === true ? reply.total : null;

  return typeof total === "number" && Number.isFinite(total) ? total : null;
}

/**
 * @param reply - The wrapper's reply about itself
 * @returns The name of the plug-in saved in a wrapper that has none loaded
 */
function missingName(reply: PluginHostResponse): string | null {
  return typeof reply.missing === "string" && reply.missing !== ""
    ? reply.missing
    : null;
}

/**
 * @param reply - The wrapper's reply about itself
 * @returns The loaded plug-in's format, or undefined when `loaded` doesn't tell
 */
function loadedFormat(reply: PluginHostResponse): PluginFormat | undefined {
  const loaded = typeof reply.loaded === "string" ? reply.loaded : "";
  const match =
    /^C74_([A-Z0-9]+):\//i.exec(loaded) ??
    /\.(vst3|vst|dll)(?: -?\d+)?$/i.exec(loaded);

  return LOADED_FORMATS.get(match?.[1]?.toLowerCase() ?? "");
}

/**
 * The plug-in's name. A wrapper that has been through a Set reload knows its
 * plug-in only by file, as `C74_VST3:/Serum2 123456`, so the bundle name stands
 * in for it.
 * @param reply - The wrapper's reply about itself
 * @returns The name, or null when no plug-in is loaded
 */
function pluginLabel(reply: PluginHostResponse): string | null {
  const name = typeof reply.plugin === "string" ? reply.plugin : null;

  if (name == null || name === "") {
    return null;
  }

  const file = /^C74_[A-Z0-9]+:\/(.*)$/i.exec(name);

  return file ? (file[1] as string).replace(/ -?\d+$/, "") : name;
}
