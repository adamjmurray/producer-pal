// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { MIDI_TO_DRUM_NAME } from "#src/notation/stark/stark-config.ts";
import { type Notation } from "#src/shared/notation.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import {
  DEVICE_TYPE,
  LIVE_API_DEVICE_TYPE_AUDIO_EFFECT,
  LIVE_API_DEVICE_TYPE_INSTRUMENT,
  LIVE_API_DEVICE_TYPE_MIDI_EFFECT,
} from "#src/tools/constants.ts";
import {
  processDeviceChains,
  readABCompare,
  readMacroVariations,
} from "./helpers/device-reading.ts";
import {
  countHostedParams,
  detectHostedPlugin,
  type HostedPlugin,
} from "./helpers/params/hosted-plugin-reading.ts";
import {
  appendHostedParameters,
  appendParameters,
} from "./helpers/params/param-listing.ts";
import { describeDevice, deviceClassName } from "./helpers/device-identity.ts";
import { fixedChainLimit } from "./helpers/path/rack-chain-limit.ts";
import { probeSimplerSample } from "./simpler-sample.ts";
import {
  readSpecializedActions,
  readSpecializedModulations,
  readSpecializedOptions,
} from "./specialized/specialized-device-registry.ts";
import { objectPathForApi } from "#src/tools/shared/validation/object-path-for-api.ts";

/** How deep readDevice walks a rack tree when the caller doesn't say. */
export const DEFAULT_MAX_DEPTH = 4;

export interface ReadDeviceOptions {
  includeChains?: boolean;
  includeReturnChains?: boolean;
  includeDrumPads?: boolean;
  includeParams?: boolean;
  includeParamValues?: boolean;
  includeSample?: boolean;
  includeOptions?: boolean;
  includeActions?: boolean;
  paramSearch?: string;
  /** Matches to skip before the page of params. */
  paramOffset?: number;
  /**
   * Give a hosted plug-in's `paramCount` even when listing no params. Costs a
   * wrapper probe, so a track read leaves it off.
   */
  includeParamCount?: boolean;
  depth?: number;
  maxDepth?: number;
  parentPath?: string | null;
  /**
   * The caller drops the chains afterwards and is walking only to find a drum
   * rack. Chain identity and the chain mixer are then pure cost, so the walk
   * reads devices and nothing else. See processDeviceChains.
   */
  chainsHidden?: boolean;
  /**
   * Whether the chains' track follows the arrangement, so a chain can name its
   * automated mixer fields. Left out, the rack checks and says so itself when it
   * doesn't; set by a caller that already checked, so a rack inside a chain
   * neither checks again nor says it again.
   */
  chainAutomation?: boolean;
}

interface DeviceWithChains {
  chains?: Array<{ devices?: unknown[] }>;
  drumPads?: unknown[];
  _processedDrumPads?: unknown;
}

interface DrumPadInfo {
  /** The pad's MIDI note, -1 for the catch-all. Internal: never output. */
  _note?: number;
  pitch: string;
  name: string;
  hasInstrument?: boolean;
}

export interface DeviceWithDrumPads {
  type: string;
  path?: string;
  _processedDrumPads?: DrumPadInfo[];
  chains?: Array<{ devices?: DeviceWithDrumPads[] }>;
}

/** A drum rack that has been read, so its pads are there to map. */
export type DrumRackDevice = DeviceWithDrumPads & {
  _processedDrumPads: DrumPadInfo[];
};

/**
 * Determine device type from Live API properties
 * @param device - Live API device object
 * @returns Combined device type string
 */
export function getDeviceType(device: LiveAPI): string {
  const typeValue = device.getProperty("type");
  const canHaveChains = device.getProperty("can_have_chains");
  const canHaveDrumPads = device.getProperty("can_have_drum_pads");

  if (typeValue === LIVE_API_DEVICE_TYPE_INSTRUMENT) {
    if (canHaveDrumPads) {
      return DEVICE_TYPE.DRUM_RACK;
    }

    if (canHaveChains) {
      return DEVICE_TYPE.INSTRUMENT_RACK;
    }

    return DEVICE_TYPE.INSTRUMENT;
  } else if (typeValue === LIVE_API_DEVICE_TYPE_AUDIO_EFFECT) {
    if (canHaveChains) {
      return DEVICE_TYPE.AUDIO_EFFECT_RACK;
    }

    return DEVICE_TYPE.AUDIO_EFFECT;
  } else if (typeValue === LIVE_API_DEVICE_TYPE_MIDI_EFFECT) {
    if (canHaveChains) {
      return DEVICE_TYPE.MIDI_EFFECT_RACK;
    }

    return DEVICE_TYPE.MIDI_EFFECT;
  }

  return "unknown";
}

/**
 * Clean up internal _processedDrumPads property from device objects
 * @param obj - Device object or array of devices to clean
 * @returns Cleaned object/array
 */
export function cleanupInternalDrumPads(obj: unknown): unknown {
  if (!obj || typeof obj !== "object") {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(cleanupInternalDrumPads);
  }

  const deviceObj = obj as DeviceWithChains & Record<string, unknown>;
  const { _processedDrumPads, chains, drumPads, ...rest } = deviceObj;
  const result: Record<string, unknown> = { ...rest };

  if (Array.isArray(chains)) {
    result.chains = chains.map(cleanupChain);
  }

  // A chain read stands at the top of its own result, so its devices hang off
  // `devices` rather than under `chains` — walk them too.
  if (Array.isArray(rest.devices)) {
    result.devices = cleanupInternalDrumPads(rest.devices);
  }

  // A nested drum rack carries its own drumPads, each holding chains that can
  // hold further racks — so the walk has to descend both branches, not just
  // chains, or the internal bookkeeping surfaces in the response.
  if (Array.isArray(drumPads)) {
    result.drumPads = drumPads.map((drumPad) => {
      if (drumPad == null || typeof drumPad !== "object") {
        return drumPad;
      }

      const {
        _processedChains,
        _note,
        chains: padChains,
        ...padRest
      } = drumPad as {
        _processedChains?: unknown;
        _note?: unknown;
        chains?: unknown[];
      } & Record<string, unknown>;

      return Array.isArray(padChains)
        ? { ...padRest, chains: padChains.map(cleanupChain) }
        : padRest;
    });
  }

  return result;
}

/**
 * Strip internal bookkeeping from one chain and recurse into its devices
 * @param chain - Chain info object from the reader
 * @returns Cleaned chain
 */
function cleanupChain(chain: unknown): unknown {
  if (chain == null || typeof chain !== "object") {
    return chain;
  }

  const { _inNote, _hasInstrument, ...rest } = chain as {
    _inNote?: number;
    _hasInstrument?: boolean;
    devices?: unknown;
  } & Record<string, unknown>;

  if (rest.devices) {
    rest.devices = cleanupInternalDrumPads(rest.devices);
  }

  return rest;
}

/**
 * Find the drum rack whose pads a track or device plays.
 *
 * Every chain is searched, not just the first, so a kit nested in any rack
 * chain is found. Searching `chains` alone is also what stops the walk at a
 * drum rack: a drum rack keeps its chains under drum pads, so racks nested
 * inside the kit are deliberately not collected — the track plays the outer
 * kit, and its pads are the drum map.
 * @param devices - Array of processed device objects
 * @returns The first drum rack found, or null if there is none
 */
export function findDrumRack(
  devices: DeviceWithDrumPads[],
): DrumRackDevice | null {
  for (const device of devices) {
    if (
      device.type.startsWith(DEVICE_TYPE.DRUM_RACK) &&
      device._processedDrumPads
    ) {
      return device as DrumRackDevice;
    }

    for (const chain of device.chains ?? []) {
      const nested = findDrumRack(chain.devices ?? []);

      if (nested != null) {
        return nested;
      }
    }
  }

  return null;
}

/**
 * Extract track-level drum map from the processed device structure.
 *
 * Keys match how the active notation addresses drum pads (see drumMapKey):
 * pitch names by default, drum names for "stark", MIDI numbers for
 * "midi-json". Values (the Live-configured pad names) are unchanged.
 * @param devices - Array of processed device objects
 * @param notation - Active notation; controls the drum-map key form
 * @returns Object mapping drum keys to drum pad names, or null if none found
 */
export function getDrumMap(
  devices: DeviceWithDrumPads[],
  notation?: Notation,
): Record<string, string> | null {
  const drumRack = findDrumRack(devices);

  if (drumRack == null) {
    return null;
  }

  const drumMap: Record<string, string> = {};

  for (const drumPad of drumRack._processedDrumPads) {
    if (drumPad.hasInstrument !== false) {
      drumMap[drumMapKey(drumPad, notation)] = drumPad.name;
    }
  }

  return drumMap;
}

/**
 * Pick the drum-map key for a pad given the active notation, matching how that
 * notation addresses drum pads: drum names for stark (mirroring the stark
 * serializer's MIDI_TO_DRUM_NAME), MIDI numbers for midi-json, pitch names
 * otherwise. The catch-all pad (note -1) and pads outside the drum-name range
 * fall back to the pitch name.
 * @param drumPad - Processed drum pad
 * @param notation - Active notation
 * @returns The drum-map key for this pad
 */
function drumMapKey(drumPad: DrumPadInfo, notation?: Notation): string {
  const midi = drumPad._note ?? -1;

  if (midi < 0) {
    return drumPad.pitch;
  }

  if (notation === "stark") {
    return MIDI_TO_DRUM_NAME[midi] ?? drumPad.pitch;
  }

  if (notation === "midi-json") {
    return String(midi);
  }

  return drumPad.pitch;
}

/**
 * Read device information including nested chains for rack devices
 * @param device - Live API device object
 * @param options - Options for reading device
 * @returns Device object with nested structure
 */
export function readDevice(
  device: LiveAPI,
  options: ReadDeviceOptions = {},
): Record<string, unknown> {
  const {
    includeChains = true,
    includeReturnChains = false,
    includeDrumPads = false,
    includeParams = false,
    includeParamValues = false,
    includeSample = false,
    includeOptions = false,
    includeActions = false,
    paramSearch,
    paramOffset,
    depth = 0,
    maxDepth = DEFAULT_MAX_DEPTH,
    parentPath,
    chainsHidden = false,
    chainAutomation,
  } = options;

  if (depth > maxDepth) {
    emitWarning(`Maximum recursion depth (${maxDepth}) exceeded`);

    return {};
  }

  const deviceType = getDeviceType(device);
  const hosted = detectHostedPlugin(device);
  const className = deviceClassName(device, hosted);
  // A walk threads its path down, or null when it shows none. A device read on
  // its own is spelled the way results spell it: pad-relative under a drum
  // chain, which costs a build per chain above it.
  const path =
    parentPath === undefined ? (objectPathForApi(device) ?? null) : parentPath;
  const deviceInfo = describeDevice(device, {
    deviceType,
    className,
    path,
    hosted,
  });

  addDeactivated(device, deviceInfo);

  // Drum racks never have fixed chains, and a hidden walk drops its racks, so
  // neither is worth the version check and the read.
  if (
    deviceType.includes("rack") &&
    deviceType !== DEVICE_TYPE.DRUM_RACK &&
    !chainsHidden
  ) {
    addMaxChains(device, deviceInfo);
  }

  // collapsed — kept for potential future use
  // const deviceView = LiveAPI.from(`${device.path} view`);
  // if (
  //   deviceView.exists() &&
  //   (deviceView.getProperty("is_collapsed") as number) > 0
  // ) {
  //   deviceInfo.collapsed = true;
  // }

  // Process chains for rack devices
  processDeviceChains(device, deviceInfo, deviceType, {
    includeChains,
    includeReturnChains,
    includeDrumPads,
    includeSample,
    chainsHidden,
    chainAutomation,
    depth,
    maxDepth,
    readDeviceFn: readDevice,
    devicePath: path ?? undefined,
  });

  appendDeviceDetails(device, deviceInfo, {
    className,
    hosted,
    includeParams,
    includeParamValues,
    includeSample,
    includeOptions,
    includeActions,
    paramSearch,
    paramOffset,
    includeParamCount: options.includeParamCount,
  });

  return deviceInfo;
}

/**
 * Add `deactivated` when the device is off. An on/off state Live won't give
 * (CC Control before Live 12.4.15) is left out: an unreadable on/off is not
 * off.
 * @param device - LiveAPI device object
 * @param deviceInfo - Device info object to mutate
 */
function addDeactivated(
  device: LiveAPI,
  deviceInfo: Record<string, unknown>,
): void {
  const isActive = device.getProperty("is_active") as number | undefined;

  if (isActive != null && isActive <= 0) {
    deviceInfo.deactivated = true;
  }
}

/**
 * Add `maxChains` to a rack whose chains are fixed (Live 13's Mid-Side and
 * Multiband racks), so a caller knows before trying to add one.
 * @param device - LiveAPI rack device
 * @param deviceInfo - Device info object to mutate
 */
function addMaxChains(
  device: LiveAPI,
  deviceInfo: Record<string, unknown>,
): void {
  const limit = fixedChainLimit(device);

  if (limit != null) {
    deviceInfo.maxChains = limit;
  }
}

interface DeviceDetailOptions {
  className: string;
  hosted: HostedPlugin | null;
  includeParams: boolean;
  includeParamValues: boolean;
  includeSample: boolean;
  includeOptions: boolean;
  includeActions: boolean;
  paramSearch: string | undefined;
  paramOffset: number | undefined;
  includeParamCount: boolean | undefined;
}

/**
 * Append optional detail sections (macro/AB state, parameters, the focused
 * Simpler sample file path, and dynamic catalogs) to a device info object, per
 * the requested includes.
 * @param device - LiveAPI device object
 * @param deviceInfo - Device info object to mutate
 * @param opts - Which detail sections to include
 */
function appendDeviceDetails(
  device: LiveAPI,
  deviceInfo: Record<string, unknown>,
  opts: DeviceDetailOptions,
): void {
  if (opts.includeParams) {
    // Variation/macro info for racks; A/B Compare state (each spreads an empty
    // object when not applicable).
    Object.assign(deviceInfo, readMacroVariations(device));
    Object.assign(deviceInfo, readABCompare(device));
    const append = opts.hosted ? appendHostedParameters : appendParameters;

    // A wrapper with no plug-in has no params to list; its `detail` says why.
    if (opts.hosted == null || opts.hosted.label != null) {
      append(
        device,
        deviceInfo,
        opts.includeParamValues,
        opts.paramSearch,
        opts.paramOffset,
      );
    }
  } else if (opts.includeParamCount && opts.hosted?.label != null) {
    addHostedParamCount(device, deviceInfo);
  }

  if (opts.includeSample) {
    // Focused discovery view: the Simpler sample file path as a flat top-level
    // `sample` field, optimized for scanning many devices at once (e.g. every
    // pad in a drum rack). gainDb, multi-sample state, and the other Simpler
    // params live in the full `params` set, not here. Independent of
    // includeParams so include:["*"] (and explicitly requesting both) still
    // emits the top-level field — redundant with the `sample` param entry, but
    // least-surprising.
    const probe = probeSimplerSample(device, opts.className);

    if (probe.kind === "single") {
      deviceInfo.sample = probe.path;
    }
  }

  // Dynamic catalogs (opt-in; only devices that contribute add anything).
  if (opts.includeOptions) {
    appendOptions(device, deviceInfo);
  }

  // Available actions for the device's specialized class (opt-in discovery).
  if (opts.includeActions) {
    const actions = readSpecializedActions(device);

    if (actions.length > 0) {
      deviceInfo.actions = actions;
    }
  }
}

/**
 * Add a hosted plug-in's `paramCount`, left out when the wrapper gives none.
 * @param device - The wrapper device
 * @param deviceInfo - Device info object to mutate
 */
function addHostedParamCount(
  device: LiveAPI,
  deviceInfo: Record<string, unknown>,
): void {
  const paramCount = countHostedParams(device.id);

  if (paramCount != null) {
    deviceInfo.paramCount = paramCount;
  }
}

/**
 * Append dynamic catalog data and modulation-matrix state (the `options`
 * include) to a device info object. Both are opt-in because the matrix scan
 * costs many Live API calls; only request it when working the mod matrix.
 * @param device - LiveAPI device object
 * @param deviceInfo - Device info object to mutate
 */
function appendOptions(
  device: LiveAPI,
  deviceInfo: Record<string, unknown>,
): void {
  const deviceOptions = readSpecializedOptions(device);

  if (Object.keys(deviceOptions).length > 0) {
    deviceInfo.options = deviceOptions;
  }

  // Current modulation-matrix routes (Wavetable only; undefined otherwise).
  const modulations = readSpecializedModulations(device);

  if (modulations != null) {
    deviceInfo.modulations = modulations;
  }
}
