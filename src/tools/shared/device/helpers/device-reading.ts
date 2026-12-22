// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { DEVICE_TYPE } from "#src/tools/constants.ts";
import {
  formatParamName,
  readParameter,
  readParameterBasic,
  trimmedParamName,
} from "./param-reading.ts";
import { isUnusedHiddenMacro } from "./params/hidden-macros.ts";
import { processDrumPads } from "./pads/drum-pads-from-chains.ts";
import { MAX_READ_PARAMS } from "./params/param-read-cap.ts";
import { buildChainInfo } from "./chain-info.ts";
import { buildChainPath, buildReturnChainPath } from "./path/insertion-path.ts";
import {
  noteAutomationUnknown,
  owningTrackFollowsArrangement,
} from "#src/tools/shared/arrangement/tracks/follows-arrangement.ts";

// Re-export for external use
export { buildChainInfo };

type ReadDeviceFn = (
  device: LiveAPI,
  options: Record<string, unknown>,
) => Record<string, unknown>;

export interface ProcessChainsOptions {
  includeChains: boolean;
  includeReturnChains: boolean;
  includeDrumPads: boolean;
  /** Passed to nested devices so a rack scan returns each Simpler's sample */
  includeSample?: boolean;
  /** See ReadDeviceOptions.chainsHidden */
  chainsHidden?: boolean;
  /** See ReadDeviceOptions.chainAutomation */
  chainAutomation?: boolean;
  depth: number;
  maxDepth: number;
  readDeviceFn: ReadDeviceFn;
  devicePath?: string;
}

export interface ReadDeviceParametersOptions {
  includeValues?: boolean;
  search?: string;
  /** Matches to skip before the page. */
  offset?: number;
  /** False when the device's track plays from Session; no `automation` flags. */
  showAutomation?: boolean;
  /** Leave out the macros beyond this number (a rack with nothing mapped). */
  hideMacrosAbove?: number;
}

/**
 * Check if device className is redundant (matches the rack type name)
 * @param deviceType - Device type string
 * @param className - Class display name
 * @returns True if className is redundant
 */
export function isRedundantDeviceClassName(
  deviceType: string,
  className: string,
): boolean {
  if (deviceType === DEVICE_TYPE.INSTRUMENT_RACK) {
    return className === "Instrument Rack";
  }

  if (deviceType === DEVICE_TYPE.DRUM_RACK) {
    return className === "Drum Rack";
  }

  if (deviceType === DEVICE_TYPE.AUDIO_EFFECT_RACK) {
    return className === "Audio Effect Rack";
  }

  if (deviceType === DEVICE_TYPE.MIDI_EFFECT_RACK) {
    return className === "MIDI Effect Rack";
  }

  return false;
}

/**
 * Build chain info with depth-controlled device expansion
 * At depth limit, shows deviceCount instead of expanding devices
 * @param chain - Chain LiveAPI object
 * @param chainPath - Resolved chain path
 * @param depth - Current depth
 * @param maxDepth - Max depth for device expansion
 * @param readDeviceFn - readDevice function for recursive expansion
 * @param deviceOptions - Options passed to readDeviceFn for nested devices
 * @param showAutomation - Whether to name the chain's automated mixer fields
 * @returns Chain info object
 */
function buildChainAtDepth(
  chain: LiveAPI,
  chainPath: string | null,
  depth: number,
  maxDepth: number,
  readDeviceFn: ReadDeviceFn,
  deviceOptions: Record<string, unknown>,
  showAutomation: boolean,
): Record<string, unknown> {
  if (depth >= maxDepth) {
    const deviceCount = chain.getChildCount("devices");

    return buildChainInfo(chain, {
      path: chainPath,
      deviceCount,
      showAutomation,
    });
  }

  const devices = chain.getChildren("devices").map((d, deviceIndex) => {
    const nestedDevicePath = chainPath ? `${chainPath}/d${deviceIndex}` : null;

    return readDeviceFn(d, { ...deviceOptions, parentPath: nestedDevicePath });
  });

  return buildChainInfo(chain, { path: chainPath, devices, showAutomation });
}

/**
 * Process regular (non-drum) rack chains
 * @param device - Device object
 * @param deviceInfo - Device info to update
 * @param options - Processing options
 */
function processRegularChains(
  device: LiveAPI,
  deviceInfo: Record<string, unknown>,
  options: ProcessChainsOptions,
): void {
  const {
    includeChains,
    includeDrumPads,
    includeSample = false,
    chainsHidden = false,
    chainAutomation = false,
    depth,
    maxDepth,
    readDeviceFn,
    devicePath,
  } = options;
  const chains = device.getChildren("chains");
  const hasSoloedChain = chains.some(
    (chain) => (chain.getProperty("solo") as number) > 0,
  );

  if (includeChains) {
    // Param flags are deliberately not forwarded: nested params can dwarf the
    // response (a layered kit is chains × devices × ~30 params), and they'd
    // hand out ids for devices the caller never addressed.
    const deviceOptions = {
      includeChains,
      includeDrumPads,
      includeSample,
      chainsHidden,
      chainAutomation,
      depth: depth + 1,
      maxDepth,
    };

    deviceInfo.chains = chains.map((chain, index) =>
      chainsHidden
        ? hiddenChainInfo(
            chain,
            devicePath ? buildChainPath(devicePath, index) : null,
            depth,
            maxDepth,
            readDeviceFn,
            deviceOptions,
          )
        : buildChainAtDepth(
            chain,
            devicePath ? buildChainPath(devicePath, index) : null,
            depth,
            maxDepth,
            readDeviceFn,
            deviceOptions,
            chainAutomation,
          ),
    );
  }

  if (hasSoloedChain) {
    deviceInfo.hasSoloedChain = hasSoloedChain;
  }
}

/**
 * A chain the caller will throw away, carrying only the devices the drum-rack
 * search descends into. Skipping buildChainInfo skips the chain mixer, which
 * is a mixer, a volume, a pan and one send per return chain, per chain.
 * @param chain - Chain LiveAPI object
 * @param chainPath - Resolved chain path
 * @param depth - Current depth
 * @param maxDepth - Max depth for device expansion
 * @param readDeviceFn - readDevice function for recursive expansion
 * @param deviceOptions - Options passed to readDeviceFn for nested devices
 * @returns Chain info holding devices, or nothing at the depth limit
 */
function hiddenChainInfo(
  chain: LiveAPI,
  chainPath: string | null,
  depth: number,
  maxDepth: number,
  readDeviceFn: ReadDeviceFn,
  deviceOptions: Record<string, unknown>,
): Record<string, unknown> {
  if (depth >= maxDepth) {
    return {};
  }

  // Thread the path down, as a shown chain does: a kit found below is named
  // by it, and leaving a device to spell its own costs a build per chain
  // above it.
  return {
    devices: chain.getChildren("devices").map((device, deviceIndex) =>
      readDeviceFn(device, {
        ...deviceOptions,
        parentPath: chainPath ? `${chainPath}/d${deviceIndex}` : null,
      }),
    ),
  };
}

/**
 * Process all chain types for rack devices
 * @param device - Device object
 * @param deviceInfo - Device info to update
 * @param deviceType - Device type
 * @param options - Processing options
 */
export function processDeviceChains(
  device: LiveAPI,
  deviceInfo: Record<string, unknown>,
  deviceType: string,
  options: ProcessChainsOptions,
): void {
  const {
    includeChains,
    includeReturnChains,
    includeDrumPads,
    includeSample = false,
    depth,
    maxDepth,
    readDeviceFn,
    devicePath,
  } = options;

  const isRack = deviceType.includes("rack");

  if (!isRack) {
    return;
  }

  // The track is checked once, by the rack the read started at; racks nested in
  // its chains are told the answer.
  // A drum rack shows its chains under its pads, and only when both are asked for.
  const chainsShown =
    deviceType === DEVICE_TYPE.DRUM_RACK
      ? includeDrumPads && includeChains
      : includeChains && !options.chainsHidden;
  const mixersShown = chainsShown || includeReturnChains;
  const chainAutomation =
    options.chainAutomation ??
    (mixersShown && owningTrackFollowsArrangement(device));
  const chainOptions = { ...options, chainAutomation };

  // Process regular chains or drum pads
  if (includeChains || includeDrumPads) {
    if (deviceType === DEVICE_TYPE.DRUM_RACK) {
      processDrumPads(
        device,
        deviceInfo,
        includeChains,
        includeDrumPads,
        depth,
        maxDepth,
        readDeviceFn,
        devicePath,
        includeSample,
        chainAutomation,
      );
    } else {
      processRegularChains(device, deviceInfo, chainOptions);
    }
  }

  // Process return chains (works for all rack types when requested)
  if (includeReturnChains) {
    processReturnChains(
      device,
      deviceInfo,
      includeChains,
      includeReturnChains,
      depth,
      maxDepth,
      readDeviceFn,
      devicePath,
      includeSample,
      chainAutomation,
    );
  }

  if (options.chainAutomation == null && mixersShown && !chainAutomation) {
    noteChainAutomationUnknown(deviceInfo, chainsShown);
  }
}

/**
 * Say the rack's chains can't report automation, when it holds any chain with
 * a mixer to report.
 * @param deviceInfo - The rack's entry, with its chains built
 * @param chainsShown - Whether the rack's `chains` carry their mixers
 */
function noteChainAutomationUnknown(
  deviceInfo: Record<string, unknown>,
  chainsShown: boolean,
): void {
  const drumPads = (deviceInfo.drumPads ?? []) as Array<{ chains?: unknown[] }>;
  const hasChains =
    (chainsShown && hasEntries(deviceInfo.chains)) ||
    hasEntries(deviceInfo.returnChains) ||
    drumPads.some((pad) => hasEntries(pad.chains));

  if (hasChains) {
    noteAutomationUnknown(deviceInfo);
  }
}

/**
 * @param value - Any entry field
 * @returns Whether it is a non-empty array
 */
function hasEntries(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0;
}

/**
 * Process return chains for rack devices (internal helper)
 * @param device - Device object
 * @param deviceInfo - Device info to update
 * @param includeChains - Include chains
 * @param includeReturnChains - Include return chains
 * @param depth - Current depth
 * @param maxDepth - Max depth
 * @param readDeviceFn - readDevice function
 * @param devicePath - Device path for building nested paths
 * @param includeSample - Pass the sample include to nested devices
 * @param chainAutomation - Whether the chains can report their automation
 */
function processReturnChains(
  device: LiveAPI,
  deviceInfo: Record<string, unknown>,
  includeChains: boolean,
  includeReturnChains: boolean,
  depth: number,
  maxDepth: number,
  readDeviceFn: ReadDeviceFn,
  devicePath: string | undefined,
  includeSample: boolean,
  chainAutomation: boolean,
): void {
  const returnChains = device.getChildren("return_chains");

  if (returnChains.length === 0) {
    return;
  }

  const deviceOptions = {
    includeChains,
    includeReturnChains,
    includeSample,
    chainAutomation,
    depth: depth + 1,
    maxDepth,
  };

  deviceInfo.returnChains = returnChains.map((chain, index) => {
    const chainPath = devicePath
      ? buildReturnChainPath(devicePath, index)
      : null;

    return buildChainAtDepth(
      chain,
      chainPath,
      depth,
      maxDepth,
      readDeviceFn,
      deviceOptions,
      chainAutomation,
    );
  });
}

/**
 * Read macro variation and macro info for rack devices
 * @param device - LiveAPI device object
 * @returns Object with variations and/or macros properties if applicable, empty object otherwise
 */
export function readMacroVariations(device: LiveAPI): Record<string, unknown> {
  const canHaveChains = device.getProperty("can_have_chains");

  if (!canHaveChains) {
    return {};
  }

  const result: Record<string, unknown> = {};

  // Variation info
  const variationCount = device.getProperty("variation_count");

  if (variationCount) {
    result.variations = {
      count: variationCount,
      selected: device.getProperty("selected_variation_index"),
    };
  }

  // Macro info
  const visibleMacroCount = device.getProperty("visible_macro_count") as number;

  if (visibleMacroCount > 0) {
    result.macros = {
      count: visibleMacroCount,
      hasMappings: (device.getProperty("has_macro_mappings") as number) > 0,
    };
  }

  return result;
}

/**
 * Read A/B Compare state for devices that support it
 * @param device - LiveAPI device object
 * @returns Object with abCompare property if supported, empty object otherwise
 */
export function readABCompare(device: LiveAPI): Record<string, unknown> {
  const canCompareAB = device.getProperty("can_compare_ab");

  if (!canCompareAB) {
    return {};
  }

  const isUsingB =
    (device.getProperty("is_using_compare_preset_b") as number) > 0;

  return {
    abCompare: isUsingB ? "b" : "a",
  };
}

/**
 * Read a page of a device's parameters, at most `MAX_READ_PARAMS` of them
 * @param device - LiveAPI device object
 * @param options - Reading options
 * @returns The parameter info objects, and how many parameters matched
 */
export function readDeviceParameters(
  device: LiveAPI,
  options: ReadDeviceParametersOptions = {},
): { parameters: Record<string, unknown>[]; total: number } {
  const {
    includeValues = false,
    search,
    offset = 0,
    showAutomation = true,
    hideMacrosAbove,
  } = options;

  let parameters = device.getChildren("parameters");

  if (hideMacrosAbove != null) {
    parameters = parameters.filter(
      (p) => !isUnusedHiddenMacro(formatParamName(p), hideMacrosAbove),
    );
  }

  // Filter by search string if provided
  if (search) {
    const searchLower = search.toLowerCase().trim();

    parameters = parameters.filter((p) =>
      trimmedParamName(p).toLowerCase().includes(searchLower),
    );
  }

  // Cut before the values are read: reading them is the cost.
  const total = parameters.length;

  parameters = parameters.slice(offset, offset + MAX_READ_PARAMS);

  if (!includeValues) {
    return { parameters: parameters.map(readParameterBasic), total };
  }

  // Read once per device: it only names the device for the recorded-unit
  // lookup. Not `.map(readParameter)` — map passes the index as the second
  // argument, which readParameter would read as the device name.
  const deviceName = device.getProperty("class_display_name") as string;

  return {
    parameters: parameters.map((param) =>
      readParameter(param, deviceName, showAutomation),
    ),
    total,
  };
}
