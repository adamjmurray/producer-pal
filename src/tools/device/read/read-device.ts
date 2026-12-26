// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { addHostedPresets } from "#src/tools/shared/device/helpers/params/hosted-presets.ts";
import {
  idDoesNotExist,
  idOrPathRequired,
} from "#src/tools/shared/validation/id-validation.ts";
import {
  cleanupInternalDrumPads,
  readDevice as readDeviceShared,
} from "#src/tools/shared/device/device-reader.ts";
import {
  isDeviceTreeType,
  wrongTargetTypeMessage,
} from "#src/tools/shared/device/device-target-types.ts";
import { buildAddressedChainInfo } from "#src/tools/shared/device/helpers/chain-info.ts";
import { drumPadPath } from "#src/tools/shared/device/helpers/path/device-drumpad-navigation.ts";
import { nothingAtPath } from "#src/tools/shared/device/helpers/path/device-path-to-live-api.ts";
import { resolvePathToLiveApi } from "#src/tools/shared/device/helpers/path/insertion-path.ts";
import { type TargetNames } from "#src/tools/shared/validation/lists/target-lists.ts";
import { objectPathForApi } from "#src/tools/shared/validation/object-path-for-api.ts";
import {
  namedIdParam,
  namedParam,
} from "#src/tools/shared/helpers/param-presence.ts";
import {
  readFanOut,
  type ReadResult,
} from "#src/tools/shared/validation/lists/read-fan-out.ts";
import {
  drumMapReadDepth,
  postProcessDrumMap,
} from "./helpers/drum-map-post-processing.ts";
import {
  buildDrumPadInfo,
  readDrumPadByPath,
} from "./helpers/drum-pad-reading.ts";
import { addCcControlBasics } from "./helpers/read-cc-control-basics.ts";
import { addMappedMacros } from "./helpers/read-mapped-macros.ts";
import { addSimplerSettings } from "./helpers/read-simpler-settings.ts";
import { type ReadOptions } from "./helpers/read-device-options.ts";

// ============================================================================
// Helper functions (placed after main export per code organization rules)
// ============================================================================

interface ReadDeviceArgs {
  id?: string;
  /** Hidden alias for id */
  ids?: string;
  /** Hidden alias for id */
  deviceId?: string;
  path?: string;
  /** Hidden alias for path */
  paths?: string;
  /** @internal The names `id` and `path` were sent under, set by the fan-out */
  targetNames?: TargetNames;
  include?: string[];
  maxDepth?: number;
  presetSearch?: string;
  presetOffset?: number;
  paramSearch?: string;
  paramOffset?: number;
}

/**
 * Read information about the device(s), chain(s), or drum pad(s) a call names
 * @param args - The parameters
 * @param args.id - Comma-separated device or drum pad IDs to read
 * @param args.ids - Hidden alias for id
 * @param args.path - Comma-separated device/chain/drum-pad paths
 * @param args.paths - Hidden alias for path
 * @param context - Internal context object (supplies the active notation)
 * @returns One device, or one entry per target named; a promise, because a
 *   rack's mapped macros, a CC Control's name and on/off state (before Live
 *   12.4.15), and a Simpler's pitch bend ranges come from the remote script
 */
export async function readDevice(
  args: ReadDeviceArgs,
  context: Partial<ToolContext> = {},
): Promise<ReadResult<Record<string, unknown>>> {
  const result = readFanOut(
    args,
    { object: "device", idAlias: "deviceId", deadline: context.deadline },
    (one) => readOneDevice(one, context),
  );

  // Which macros are mapped, a CC Control's name and on/off state (before Live
  // 12.4.15), and a Simpler's pitch bend ranges, are the parts of a device read
  // that wait on the remote script, so each is added after the fan-out, once,
  // for every device read. One after the other: awaits never overlap. A remote
  // script that stalled on one would stall on the next.
  const results = Array.isArray(result) ? result : [result];
  const stalled =
    (await addMappedMacros(results, context.deadline)) ||
    (await addCcControlBasics(results, context.deadline));

  if (!stalled) {
    await addSimplerSettings(
      results,
      context.deadline,
      args.paramSearch,
      args.paramOffset,
    );
  }

  if (args.presetSearch != null || args.presetOffset != null) {
    await addHostedPresets(
      results,
      args.presetSearch ?? "",
      args.presetOffset ?? 0,
      context.deadline,
    );
  }

  return result;
}

/**
 * Read information about a specific device by ID or path
 * @param args - The parameters
 * @param args.id - Device ID to read
 * @param args.deviceId - Hidden alias for id
 * @param args.path - Device/chain/drum-pad path
 * @param args.include - Array of data to include in the response
 * @param args.maxDepth - Device tree depth for chains/drum-pads
 * @param args.paramSearch - Filter parameters by substring match on name
 * @param args.paramOffset - Matches to skip before the page of parameters
 * @param args.targetNames - The names the id and path were sent under
 * @param context - Internal context object (supplies the active notation)
 * @returns Device, chain, or drum pad information
 */
export function readOneDevice(
  {
    id,
    deviceId,
    path,
    targetNames,
    include = [],
    maxDepth = 0,
    paramSearch,
    paramOffset,
  }: ReadDeviceArgs,
  context: Partial<ToolContext> = {},
): Record<string, unknown> {
  // A value the schema coerced from a JSON null names nothing, so it must not
  // count as the caller having sent both addressing params.
  deviceId = namedIdParam(id, deviceId, "deviceId");
  path = namedParam(path, "path");

  if (deviceId == null && path == null) {
    throw new Error(idOrPathRequired("device"));
  }

  const includeAll = include.includes("*");
  const includeChains = includeAll || include.includes("chains");
  const includeReturnChains = includeAll || include.includes("return-chains");
  // A Drum Rack's chains live under its pads, so asking for chains means the
  // pads with their layers. Small-model mode has no `drum-pads` to ask for.
  const includeDrumPads =
    includeAll || include.includes("drum-pads") || include.includes("chains");
  const includeDrumMap = includeAll || include.includes("drum-map");
  const includeParamValues = includeAll || include.includes("param-values");
  // A search or a page past the first names the params to show, so it needs
  // them on.
  const includeParams =
    includeParamValues ||
    include.includes("params") ||
    namesParams(paramSearch, paramOffset);
  const includeSample = includeAll || include.includes("sample");
  const includeOptions = includeAll || include.includes("options");
  const includeActions = includeAll || include.includes("actions");

  // Force chain processing internally when drum-map is requested (needed for getDrumMap)
  const chainsForDrumMap = includeDrumMap && !includeChains;

  const readOptions: ReadOptions = {
    includeChains: includeChains || includeDrumMap,
    includeReturnChains,
    includeDrumPads,
    includeDrumMap,
    includeParams,
    includeParamValues,
    includeSample,
    includeOptions,
    includeActions,
    chainsHidden: chainsForDrumMap,
    maxDepth: drumMapReadDepth(maxDepth, includeDrumMap, chainsForDrumMap),
    paramSearch,
    paramOffset,
    // Only a device read pays the wrapper probe; a track read doesn't.
    includeParamCount: true,
  };

  const result = readDeviceTarget(deviceId, path, readOptions, targetNames);
  const processed = postProcessDrumMap(result, {
    includeDrumMap,
    drumMapExplicit: include.includes("drum-map"),
    chainsForDrumMap,
    includeDrumPads,
    notation: context.notation,
  });

  // Cleanup after drum-map processing (getDrumMap needs _processedDrumPads)
  return cleanupInternalDrumPads(processed) as Record<string, unknown>;
}

/**
 * Route to the appropriate reader based on deviceId or path
 * @param deviceId - Device ID to read
 * @param path - Device/chain/drum-pad path
 * @param options - Read options
 * @param names - The names the id and path were sent under
 * @returns Device, chain, or drum pad information
 */
function readDeviceTarget(
  deviceId: string | undefined,
  path: string | undefined,
  options: ReadOptions,
  names?: TargetNames,
): Record<string, unknown> {
  if (deviceId) {
    return readDeviceById(deviceId, options, names?.idParam ?? "id");
  }

  // readOneDevice already refused a call naming neither, so a missing deviceId
  // means the path is present.
  const devicePath = path as string;
  const label = names?.pathParam ?? "path";
  const resolved = resolvePathToLiveApi(devicePath, label);

  // A type segment that named no device says what the container holds instead,
  // whatever the substituted position would have resolved to.
  if (resolved.namesNothing != null) {
    throw new Error(nothingAtPath(devicePath, resolved.namesNothing, label));
  }

  switch (resolved.targetType) {
    case "device":
      return readDeviceByLiveApiPath(
        resolved.liveApiPath,
        devicePath,
        options,
        label,
      );

    case "chain":
    case "return-chain":
      return readChain(resolved.liveApiPath, resolved.path, options, label);

    case "drum-pad":
      return readDrumPadByPath(
        resolved.liveApiPath,
        resolved.drumPadNote as string,
        resolved.remainingSegments,
        resolved.path,
        options,
        label,
      );

    // Unreachable: every TargetType is handled above, and the `never` keeps it
    // that way if a new one is added.
    /* v8 ignore start -- exhaustive switch: all TargetType values handled above */
    default: {
      const exhaustive: never = resolved.targetType;

      return exhaustive;
    }
    /* v8 ignore stop */
  }
}

/**
 * Read a device, chain, or drum pad by ID
 * @param deviceId - Device, chain or DrumPad ID to read
 * @param options - Read options
 * @param label - The param the id was sent under
 * @returns Device or drum pad information
 */
function readDeviceById(
  deviceId: string,
  options: ReadOptions,
  label: string,
): Record<string, unknown> {
  const device = LiveAPI.from(`id ${deviceId}`);

  if (!device.exists()) {
    throw new Error(idDoesNotExist(deviceId, undefined, label));
  }

  // duplicate and delete both hand back pad ids, so reading one has to answer
  // the same shape the path form does. A DrumPad has none of the properties the
  // shared reader wants, and comes back describing nothing.
  if (device.type === "DrumPad") {
    return buildDrumPadInfo(device, drumPadPath(device), options);
  }

  // Chain ids come out of `chains` reads, so they read back like a chain path.
  if (device.type === "Chain" || device.type === "DrumChain") {
    return readChainObject(device, objectPathForApi(device) ?? null, options);
  }

  if (!isDeviceTreeType(device.type)) {
    throw new Error(wrongTargetTypeMessage("read", device));
  }

  return readDeviceShared(device, options);
}

/**
 * Read device by Live API path
 * @param liveApiPath - Live API canonical path
 * @param path - The path as the caller wrote it, for the error
 * @param options - Read options
 * @param label - The param the path was sent under, for the error
 * @returns Device information
 */
function readDeviceByLiveApiPath(
  liveApiPath: string,
  path: string,
  options: ReadOptions,
  label: string,
): Record<string, unknown> {
  const device = LiveAPI.from(liveApiPath);

  if (!device.exists()) {
    throw new Error(nothingAtPath(path, undefined, label));
  }

  return readDeviceShared(device, options);
}

/**
 * Read chain information
 * @param liveApiPath - Live API canonical path to the chain
 * @param path - Simplified path for response
 * @param options - Read options
 * @param label - The param the path was sent under, for the error
 * @returns Chain information
 */
function readChain(
  liveApiPath: string,
  path: string,
  options: ReadOptions,
  label: string,
): Record<string, unknown> {
  const chain = LiveAPI.from(liveApiPath);

  if (!chain.exists()) {
    throw new Error(`Chain not found at ${label}: ${path}`);
  }

  return readChainObject(chain, path, options);
}

/**
 * Read a chain that is already in hand
 * @param chain - The chain
 * @param path - Simplified path for response, or null when it has none
 * @param options - Read options
 * @returns Chain information
 */
function readChainObject(
  chain: LiveAPI,
  path: string | null,
  options: ReadOptions,
): Record<string, unknown> {
  return buildAddressedChainInfo(chain, path, (chainAutomation) =>
    chain
      .getChildren("devices")
      .map((device) =>
        readDeviceShared(device, { ...options, chainAutomation }),
      ),
  );
}

/**
 * Whether a call names params to show. A blank search is ignored by the
 * filter, so it must not switch the params on either, and an offset of 0 asks
 * for nothing.
 * @param paramSearch - The search as sent
 * @param paramOffset - The offset as sent
 * @returns True when there is a search or an offset to apply
 */
function namesParams(
  paramSearch: string | undefined,
  paramOffset: number | undefined,
): boolean {
  return (paramSearch?.trim() ?? "") !== "" || (paramOffset ?? 0) > 0;
}
