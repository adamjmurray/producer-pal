// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type LiveObjectType } from "#src/types/live-object-types.ts";
import { isDeviceClass } from "#src/tools/shared/device/is-device-class.ts";
import { targetLabel } from "./object-path-for-api.ts";
import { parseObjectPath } from "./object-path.ts";

/** What the tools call each Live class a path or id can reach. */
const TYPE_WORDS: Partial<Record<LiveObjectType, string>> = {
  Track: "track",
  Scene: "scene",
  Clip: "clip",
  ClipSlot: "clip slot",
  TakeLane: "take lane",
  CuePoint: "locator",
  Chain: "chain",
  DrumChain: "chain",
  DrumPad: "drum-pad",
  DeviceParameter: "device parameter",
  MixerDevice: "mixer",
  ChainMixerDevice: "mixer",
};

/**
 * Validates a single ID matches expected type
 * @param id - The ID to validate
 * @param expectedType - Tool-level type (e.g., "track", "device", "drum-pad")
 * @param label - The param the id was sent under, when not `id` ("trackId")
 * @returns The LiveAPI instance for the validated ID
 * @throws If ID doesn't exist or type doesn't match
 */
export function validateIdType(
  id: string,
  expectedType: string,
  label = "id",
): LiveAPI {
  const object = LiveAPI.from(id);

  if (!object.exists()) {
    throw new Error(idDoesNotExist(id, undefined, label));
  }

  const mismatch = typeMismatch(object, expectedType);

  if (mismatch != null) {
    throw new Error(mismatch);
  }

  return object;
}

/**
 * The reason an `id` names nothing. Ids are numbers, so one that parses as a
 * path ("t0/d1") says to send it as `path` instead.
 * @param id - The id as the caller wrote it
 * @param noun - What the id was meant to name, when the caller knows
 * @param label - The param the id was sent under, when not `id` ("trackId")
 * @returns The reason
 */
export function idDoesNotExist(
  id: string,
  noun?: string,
  label = "id",
): string {
  const what = noun == null ? label : `${noun} with ${label}`;

  return `${what} "${id}" does not exist${pathAsIdHint(id, label)}`;
}

/** An example path and where to find paths, for each kind of target. */
const ADDRESS_HINTS: Record<string, string> = {
  track: 'path: "t0"; ppal-read-live-set (include tracks) lists them',
  scene: 'path: "s0"; ppal-read-live-set (include scenes) lists them',
  clip: 'path: "t0/s0"; ppal-read-track (include session-clips or arrangement-clips) lists them',
  device: 'path: "t0/d0"; ppal-read-track (include devices) lists them',
  "drum-pad":
    'path: "t0/d0/pC1"; ppal-read-track (include drum-map) lists them',
  chain: 'path: "t0/d0/c0"; ppal-read-device (include chains) lists them',
};

/**
 * The refusal for a call that names no target. Shared so every tool words it
 * the same way, and teaches the address: an example path for what the tool
 * takes, and which read lists the real ones.
 * @param target - What the tool takes: track, scene, clip, device, drum-pad or
 *   chain. Anything else gets no example.
 * @param action - The action that needs a target, for tools with several
 * @returns The reason
 */
export function idOrPathRequired(target: string, action?: string): string {
  const reason =
    action == null
      ? "id or path is required"
      : `id or path is required for action "${action}"`;
  const hint = ADDRESS_HINTS[target];

  return hint == null ? reason : `${reason}, e.g. ${hint}`;
}

/**
 * Why an object isn't the type a call asked for, or null when it is. Shared so
 * a tool reporting the mismatch in a result entry says it the same way as one
 * throwing it.
 * @param object - The object a call named
 * @param expectedType - Tool-level type (e.g., "track", "device", "drum-pad")
 * @returns The reason, or null when the type matches
 */
export function typeMismatch(
  object: LiveAPI,
  expectedType: string,
): string | null {
  if (isTypeMatch(object.type, expectedType)) {
    return null;
  }

  const found = publishedType(object.type);

  return found == null
    ? `${targetLabel(object)} is not a ${expectedType}`
    : `${targetLabel(object)} is not a ${expectedType} (found ${found})`;
}

/**
 * The word the tools publish for what an object is, so a message never spells
 * a Live class name the caller could not have written.
 * @param type - The Live API class name
 * @returns The published word, or null for a class the tools never name
 */
export function publishedType(type: LiveObjectType): string | null {
  return isDeviceClass(type) ? "device" : (TYPE_WORDS[type] ?? null);
}

/**
 * Checks if the Live API type matches the expected tool-level type.
 * Handles device subclasses (e.g., "HybridReverbDevice" matches "device").
 * @param actualType - The Live API object type (e.g., "Track", "Eq8Device")
 * @param expectedType - The tool-level type (e.g., "track", "device", "drum-pad")
 * @returns True if types match
 */
function isTypeMatch(
  actualType: LiveObjectType,
  expectedType: string,
): boolean {
  switch (expectedType) {
    case "track":
      return actualType === "Track";
    case "scene":
      return actualType === "Scene";
    case "clip":
      return actualType === "Clip";
    case "device":
      return isDeviceClass(actualType);
    case "chain":
      return actualType === "Chain" || actualType === "DrumChain";
    case "drum-pad":
      // DrumChain passes so a tool can reject it with advice about the pad it
      // sits on, rather than the generic type mismatch. A pad-level Live call
      // aimed at a chain is a silent no-op, so any tool letting one through
      // here must handle it — see delete's isRackChain and duplicate's
      // padTargetFromPad.
      return actualType === "DrumPad" || actualType === "DrumChain";
    default:
      return false;
  }
}

/**
 * The advice for an id that is really a path, or "" for anything else.
 * @param id - The id as the caller wrote it
 * @param label - The param the id was sent under
 * @returns The advice, or ""
 */
function pathAsIdHint(id: string, label: string): string {
  // A real id is all digits. The letter test also keeps the legacy numeric
  // path spellings ("2", "2/3") out of the parser.
  if (!/[a-z]/i.test(id)) {
    return "";
  }

  try {
    parseObjectPath(id, label, true);
  } catch {
    return "";
  }

  return `; "${id.trim()}" is a path, so send it as path, not ${label}`;
}

/**
 * Refuses an id naming an object other than the one a location param names:
 * the id would win and the location be dropped without a word. An id naming
 * nothing is validateIdType's error to report, not this one's.
 * @param named - The object the id names
 * @param atPath - The Live API path of the object the location names
 * @param names - The params involved, and what they name
 * @param names.param - Which location param named it, for the error
 * @param names.idParam - The param the id was sent under, for the error
 * @param names.noun - What they name, singular ("track")
 * @throws Error when the id names an object somewhere else
 */
export function refuseIdElsewhere(
  named: LiveAPI,
  atPath: string,
  { param, idParam, noun }: { param: string; idParam: string; noun: string },
): void {
  if (named.exists() && named.path !== atPath) {
    throw new Error(`${param} and ${idParam} name different ${noun}s; use one`);
  }
}
