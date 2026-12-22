// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { assertDefined } from "#src/shared/error-message.ts";
import { midiToNoteName } from "#src/shared/pitch.ts";
import { STATE } from "#src/tools/constants.ts";
import { drumPadIdsByNote } from "../path/device-drumpad-navigation.ts";
import {
  buildChainInfo,
  computeState,
  deviceHasInstrument,
} from "../chain-info.ts";
import { buildDrumPadPath } from "../path/device-path-builders.ts";
import { objectPathForApi } from "#src/tools/shared/validation/object-path-for-api.ts";

// A drum pad is reached three ways — as a read target with its DrumPad object,
// as a target the rack has no DrumPad for, and in a rack's `drumPads` list.
// buildDrumPadFields is the one place all three assemble their fields.

export interface DrumPadFields {
  /** Absent when the rack has no DrumPad for this note: the catch-all, and
   * every pad of a Drum Rack nested in a drum pad. Its absence says the pad
   * can't be named by id, which is why `path` has to be there. */
  id?: string | undefined;
  /** Absent only when the caller had no rack path to build from */
  path?: string | null;
  note: number;
  name?: unknown;
  /** Omitted when the pad's `chains` array will be right there to count */
  chainCount?: number | undefined;
  state?: string | undefined;
  /** Only ever false: nothing in the pad makes sound */
  hasInstrument?: boolean;
}

/**
 * Build a drum pad's fields, minus its chains.
 * @param fields - What the caller resolved about the pad
 * @returns Drum pad info
 */
export function buildDrumPadFields(
  fields: DrumPadFields,
): Record<string, unknown> {
  const { id, path, note, name, chainCount, state, hasInstrument } = fields;

  return {
    ...(id == null ? {} : { id }),
    ...(path == null ? {} : { path }),
    name,
    // No numeric `note`: it repeats `pitch`, which is what pads are addressed by.
    pitch: drumPadPitch(note),
    // Stands in for the `chains` array when it isn't being sent: `name` alone
    // can't tell a layered pad from a single-chain one, since Live labels both
    // "Multi" once a chain is named that.
    ...(chainCount == null ? {} : { chainCount }),
    ...(state == null ? {} : { state }),
    ...(hasInstrument === false ? { hasInstrument: false } : {}),
  };
}

/**
 * The pitch a pad reports: `*` for the catch-all, null for a note outside
 * 0-127. Live never routes to one, but nothing here proves that.
 * @param note - The pad's MIDI note, or -1 for the catch-all
 * @returns Note name, `*`, or null
 */
export function drumPadPitch(note: number): string | null {
  return note < 0 ? "*" : midiToNoteName(note);
}

/**
 * The path a rack's pad sits at.
 * @param rackPath - The rack's own path, or null when it has none
 * @param note - The pad's MIDI note, or -1 for the catch-all
 * @returns The pad path, or null when the rack has none
 */
export function drumPadPathForNote(
  rackPath: string | null,
  note: number,
): string | null {
  // A note that doesn't name gets the catch-all spelling, so the path is at
  // least a path.
  return rackPath == null
    ? null
    : buildDrumPadPath(rackPath, drumPadPitch(note) ?? "*");
}

export interface DrumChainOptions {
  includeDrumPads: boolean;
  includeChains: boolean;
  depth: number;
  maxDepth: number;
  readDeviceFn: (
    device: LiveAPI,
    options: Record<string, unknown>,
  ) => Record<string, unknown>;
  /** The pad's own path, or null when the rack has none to build from */
  padPath: string | null;
  includeSample?: boolean;
  /** Whether the chains can name their automated mixer fields */
  chainAutomation?: boolean;
}

export interface ProcessedChain {
  name?: string;
  state?: string;
  _hasInstrument?: boolean;
  _inNote?: number;
}

export interface DrumPadInfo {
  id?: string;
  path?: string;
  pitch: string | null;
  name?: string;
  state?: string;
  hasInstrument?: boolean;
  chains?: Record<string, unknown>[];
  _processedChains?: ProcessedChain[];
}

/**
 * Process a single drum rack chain
 * @param chain - Chain object from drum rack
 * @param inNote - Chain's in_note property
 * @param indexWithinNote - Index within chains having the same in_note
 * @param options - Processing options
 * @returns Processed chain info
 */
function processDrumRackChain(
  chain: LiveAPI,
  inNote: number,
  indexWithinNote: number,
  options: DrumChainOptions,
): Record<string, unknown> {
  const { includeDrumPads, includeChains, padPath } = options;
  const chainPath = padPath == null ? null : `${padPath}/c${indexWithinNote}`;

  // A pad carries its chains only when both were asked for. Otherwise the whole
  // chain info is dropped and only the pad reads it, so build the short form.
  const chainInfo =
    includeDrumPads && includeChains
      ? shownDrumChainInfo(chain, chainPath, options)
      : drumPadChainSummary(chain);

  // Internal tracking for drum map building
  chainInfo._inNote = inNote;

  return chainInfo;
}

/**
 * A drum chain as the caller sees it: id, path, mixer, devices or their count.
 * @param chain - Chain object from drum rack
 * @param chainPath - The chain's path in Producer Pal's grammar
 * @param options - Processing options
 * @returns Chain info, with _hasInstrument for the drum map
 */
function shownDrumChainInfo(
  chain: LiveAPI,
  chainPath: string | null,
  options: DrumChainOptions,
): Record<string, unknown> {
  const {
    includeDrumPads,
    includeChains,
    includeSample = false,
    chainAutomation = false,
    depth,
    maxDepth,
    readDeviceFn,
  } = options;

  // At the depth limit, count the devices rather than building them.
  if (depth >= maxDepth) {
    const chainInfo = buildChainInfo(chain, {
      path: chainPath,
      deviceCount: chain.getChildCount("devices"),
      showAutomation: chainAutomation,
    });

    chainInfo._hasInstrument = hasInstrumentLazily(chain);

    return chainInfo;
  }

  const chainDevices = chain.getChildren("devices");
  const chainInfo = buildChainInfo(chain, {
    path: chainPath,
    devices: chainDevices.map((chainDevice, deviceIndex) =>
      readDeviceFn(chainDevice, {
        includeChains: includeDrumPads && includeChains,
        includeDrumPads: includeDrumPads && includeChains,
        includeSample,
        chainAutomation,
        depth: depth + 1,
        maxDepth,
        parentPath: chainPath ? `${chainPath}/d${deviceIndex}` : null,
      }),
    ),
    showAutomation: chainAutomation,
  });

  chainInfo._hasInstrument = chainDevices.some(deviceHasInstrument);

  return chainInfo;
}

/**
 * The three things a drum pad takes from a chain. Doubles as the whole chain
 * info when the pad won't be showing its chains: the rest of buildChainInfo is
 * pure cost then — the chain mixer alone is a mixer, a volume, a pan and one
 * send per return chain, per pad.
 * @param chain - Chain object from drum rack
 * @returns Chain info holding only what the pad reads
 */
export function drumPadChainSummary(chain: LiveAPI): Record<string, unknown> {
  const state = computeState(chain);

  return {
    name: chain.getName(),
    ...(state === STATE.ACTIVE ? {} : { state }),
    _hasInstrument: hasInstrumentLazily(chain),
  };
}

/**
 * Whether anything in a chain makes sound. Asked of Live, not of the processed
 * tree, so a chain left unexpanded answers the same as an expanded one —
 * reporting false at the depth limit used to drop every pad of a nested rack
 * from the drum map.
 * @param chain - Chain object from drum rack
 * @returns True when the chain holds an instrument
 */
function hasInstrumentLazily(chain: LiveAPI): boolean {
  // Stops at the first instrument instead of building every device in the pad.
  return chain.someChild("devices", deviceHasInstrument);
}

/**
 * Group chains by their in_note property
 * @param chains - Array of chain objects
 * @returns Map of in_note -> array of chains with indices
 */
function groupChainsByNote(chains: LiveAPI[]): Map<number, LiveAPI[]> {
  const noteGroups = new Map<number, LiveAPI[]>();

  for (const chain of chains) {
    const inNote = chain.getProperty("in_note") as number;
    const group = noteGroups.get(inNote);

    if (group) {
      group.push(chain);
    } else {
      noteGroups.set(inNote, [chain]);
    }
  }

  return noteGroups;
}

/**
 * Build drum pad info from the chains routed to its note.
 * @param inNote - MIDI note or -1 for catch-all
 * @param chains - What each chain contributes to the pad
 * @param padId - The pad's ID, absent when the rack has no pad for this note
 * @param padPath - The pad's path, absent when the rack has none
 * @param withChains - Whether the caller will attach the pad's `chains` array
 * @returns Drum pad info object
 */
export function buildDrumPadFromChains(
  inNote: number,
  chains: ProcessedChain[],
  padId: string | undefined,
  padPath: string | null,
  withChains: boolean,
): Record<string, unknown> {
  const firstChain = assertDefined(chains[0], "first chain");

  return buildDrumPadFields({
    id: padId,
    path: padPath,
    note: inNote,
    name: firstChain.name,
    chainCount: withChains ? undefined : chains.length,
    state: aggregateChainState(chains),
    hasInstrument: chains.some((chain) => chain._hasInstrument),
  });
}

/**
 * The state a pad shows for the chains under it. Soloed wins over muted, and
 * chains that are neither say nothing.
 * @param chains - The pad's chains
 * @returns Soloed, muted, or undefined
 */
function aggregateChainState(chains: ProcessedChain[]): string | undefined {
  const states = new Set(chains.map((chain) => chain.state));

  if (states.has(STATE.SOLOED)) {
    return STATE.SOLOED;
  }

  return states.has(STATE.MUTED) ? STATE.MUTED : undefined;
}

/**
 * Update drum pad solo states based on which pads are soloed
 * @param processedDrumPads - Drum pads to update
 */
export function updateDrumPadSoloStates(
  processedDrumPads: DrumPadInfo[],
): void {
  const hasSoloedDrumPad = processedDrumPads.some(
    (drumPadInfo) => drumPadInfo.state === STATE.SOLOED,
  );

  if (!hasSoloedDrumPad) {
    return;
  }

  for (const drumPadInfo of processedDrumPads) {
    if (drumPadInfo.state === STATE.SOLOED) {
      // Keep soloed state as-is
    } else if (drumPadInfo.state === STATE.MUTED) {
      drumPadInfo.state = STATE.MUTED_ALSO_VIA_SOLO;
    } else {
      drumPadInfo.state ??= STATE.MUTED_VIA_SOLO;
    }
  }
}

/**
 * Build a rack's drum pads by grouping its chains on in_note rather than
 * reading drum_pads, which follows the real hierarchy a nested rack has.
 * @param device - Device object
 * @param deviceInfo - Device info to update
 * @param includeChains - Include chains data in drum pads
 * @param includeDrumPads - Include drum pads in output
 * @param depth - Current depth
 * @param maxDepth - Max depth
 * @param readDeviceFn - readDevice function
 * @param devicePath - The rack's own path in Producer Pal's grammar
 * @param includeSample - Pass the sample include to nested devices
 * @param chainAutomation - Whether the chains can name their automated mixer
 *   fields
 */
export function processDrumPads(
  device: LiveAPI,
  deviceInfo: Record<string, unknown>,
  includeChains: boolean,
  includeDrumPads: boolean,
  depth: number,
  maxDepth: number,
  readDeviceFn: DrumChainOptions["readDeviceFn"],
  devicePath?: string,
  includeSample = false,
  chainAutomation = false,
): void {
  const chains = device.getChildren("chains");
  // Prefer the path the caller walked in on: a Live path spells a nested rack's
  // position with raw chain indexes, which loses the pad notation the rest of
  // the tree uses (pF1/c0/d0, not c3/d0).
  const parentPath = devicePath ?? objectPathForApi(device) ?? null;
  // Read the rack's pads once: pads are grouped from chains below, so there is
  // no pad object in hand to take an id from. Only when the pads are being
  // returned — a drum-map walk would build a LiveAPI per pad for an id it
  // never shows.
  const padIdsByNote = includeDrumPads
    ? drumPadIdsByNote(device)
    : new Map<number, string>();

  // Group chains by in_note
  const noteGroups = groupChainsByNote(chains);

  // Process each group
  const processedDrumPads: Record<string, unknown>[] = [];

  for (const [inNote, chainsForNote] of noteGroups) {
    const padPath = drumPadPathForNote(parentPath, inNote);
    // Process each chain in the group
    const processedChains = chainsForNote.map((chain, indexWithinNote) =>
      processDrumRackChain(chain, inNote, indexWithinNote, {
        includeDrumPads,
        includeChains,
        depth,
        maxDepth,
        readDeviceFn,
        padPath,
        includeSample,
        chainAutomation,
      }),
    );

    // Build drum pad info from the chains
    const drumPadInfo = buildDrumPadFromChains(
      inNote,
      processedChains,
      padIdsByNote.get(inNote),
      padPath,
      includeDrumPads && includeChains,
    );

    // Add chains if requested
    if (includeDrumPads && includeChains) {
      // Clean up internal properties before adding to output
      drumPadInfo.chains = processedChains.map(
        ({ _inNote, _hasInstrument, ...chainInfo }) => chainInfo,
      );
    }

    // Store for internal use (drum map building, sorting)
    drumPadInfo._processedChains = processedChains;
    drumPadInfo._note = inNote;

    processedDrumPads.push(drumPadInfo);
  }

  // Note pads in note order, then the catch-all — grouping by note above
  // leaves one pad per note, so there is only ever one catch-all.
  processedDrumPads.sort((a, b) => {
    const aNote = a._note as number;
    const bNote = b._note as number;

    if (aNote === -1) {
      return 1;
    }

    if (bNote === -1) {
      return -1;
    }

    return aNote - bNote;
  });

  updateDrumPadSoloStates(processedDrumPads as unknown as DrumPadInfo[]);

  if (includeDrumPads) {
    deviceInfo.drumPads = processedDrumPads.map(
      ({ _processedChains, _note, ...drumPadInfo }) => drumPadInfo,
    );
  }

  // Store for drum map building (with internal properties intact)
  deviceInfo._processedDrumPads = processedDrumPads;
}
