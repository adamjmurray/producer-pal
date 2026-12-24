// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Reading a drum pad, or anything reached through one. A pad path can pass
// through several racks, and the rack it lands in may have no pad objects at
// all, so the pad's chains — not its `drum_pads` entry — are what every step
// resolves against.

import { assertDefined } from "#src/shared/error-message.ts";
import { noteNameToMidi } from "#src/shared/pitch.ts";
import { STATE } from "#src/tools/constants.ts";
import { readDevice as readDeviceShared } from "#src/tools/shared/device/device-reader.ts";
import {
  buildDrumPadFields,
  buildDrumPadFromChains,
  drumPadChainSummary,
} from "#src/tools/shared/device/helpers/pads/drum-pads-from-chains.ts";
import {
  buildAddressedChainInfo,
  buildChainInfo,
} from "#src/tools/shared/device/helpers/chain-info.ts";
import {
  noteAutomationUnknown,
  owningTrackFollowsArrangement,
} from "#src/tools/shared/arrangement/tracks/follows-arrangement.ts";
import {
  chainsForInNote,
  chainsOnDrumPad,
  findDrumPadByNote,
  navigateRemainingSegments,
  nestedDrumRackHint,
} from "#src/tools/shared/device/helpers/path/device-drumpad-navigation.ts";
import {
  endsOnPad,
  resolveNestedPadGroup,
} from "#src/tools/shared/device/helpers/pads/nested-pad.ts";
import { type ReadOptions } from "./read-device-options.ts";

/**
 * Read drum pad by path
 * @param liveApiPath - Live API path to parent device
 * @param drumPadNote - Note name of the drum pad (e.g., "C1")
 * @param remainingSegments - Segments after drum pad in path
 * @param fullPath - Full simplified path for response
 * @param options - Read options
 * @param label - The param the path was sent under, for the error
 * @returns Drum pad, chain, or device information
 */
export function readDrumPadByPath(
  liveApiPath: string,
  drumPadNote: string,
  remainingSegments: string[],
  fullPath: string,
  options: ReadOptions,
  label = "path",
): Record<string, unknown> {
  const device = LiveAPI.from(liveApiPath);

  if (!device.exists()) {
    throw new Error(`nothing at ${label} "${fullPath}"`);
  }

  // The grammar already validated the note, so this always converts; the
  // catch-all is in_note -1.
  const midiNote =
    drumPadNote === "*" ? -1 : (noteNameToMidi(drumPadNote) as number);
  // Two kinds of pad have no DrumPad object: the catch-all, which is a chain
  // group rather than a drum_pads entry, and every pad of a Drum Rack nested in
  // a drum pad, because such a rack has no pads at all (see
  // dev/coding-standards/live-api-behavior.md). Both still route chains, and
  // read-device prints paths through them, so those paths have to read back.
  const pad = midiNote < 0 ? null : findDrumPadByNote(device, midiNote);
  const chains = pad ? chainsOnDrumPad(pad) : chainsForInNote(device, midiNote);

  if (pad == null && chains.length === 0) {
    throw new Error(
      `Drum pad ${drumPadNote} not found${nestedDrumRackHint(liveApiPath, drumPadNote, remainingSegments)}`,
    );
  }

  if (remainingSegments.length > 0) {
    // A path ending on a nested rack's pad reads that whole pad. One that isn't
    // there falls through to the walk, which says what's wrong with the path.
    const nested = endsOnPad(remainingSegments)
      ? resolveNestedPadGroup(liveApiPath, drumPadNote, remainingSegments)
      : null;

    return nested == null
      ? readDrumPadNestedTarget(chains, remainingSegments, fullPath, options)
      : buildPadlessDrumPadInfo(nested.chains, nested.note, fullPath, options);
  }

  return pad
    ? buildDrumPadInfo(pad, fullPath, options)
    : buildPadlessDrumPadInfo(chains, midiNote, fullPath, options);
}

/**
 * Navigate into drum pad chains based on remaining path segments. The chain
 * segment is optional: a leading `c<N>` selects a chain, while a leading `d<N>`
 * implies chain 0 (so `pC1/d0` == `pC1/c0/d0`). This mirrors the write-side
 * pad-property shortcut (see resolveNestedParamTarget) so reads and writes
 * accept the same drum-pad paths.
 * @param chains - The pad's chains, in the order its `cN` segments name them
 * @param remainingSegments - Segments after drum pad in path
 * @param fullPath - Full simplified path for response
 * @param options - Read options
 * @returns Chain or device information
 */
function readDrumPadNestedTarget(
  chains: LiveAPI[],
  remainingSegments: string[],
  fullPath: string,
  options: ReadOptions,
): Record<string, unknown> {
  const firstSegment = assertDefined(
    remainingSegments[0],
    "chain or device segment",
  );
  // A leading "c<N>" is an explicit chain index; otherwise chain 0 is implied
  // and the first segment is the device.
  const hasChainSegment = firstSegment.startsWith("c");
  const chainIndex = hasChainSegment
    ? Number.parseInt(firstSegment.slice(1))
    : 0;

  if (
    Number.isNaN(chainIndex) ||
    chainIndex < 0 ||
    chainIndex >= chains.length
  ) {
    throw new Error(`Invalid chain index in path: ${fullPath}`);
  }

  const chain = assertDefined(
    chains[chainIndex],
    `chain at index ${chainIndex}`,
  );

  // The device segment follows the optional chain segment. With no device
  // segment (explicit chain only, e.g. "pC1/c0"), return the chain.
  const deviceSegment = hasChainSegment
    ? remainingSegments[1]
    : remainingSegments[0];

  if (deviceSegment == null) {
    return readDrumPadChain(chain, fullPath, options);
  }

  // Parse device index from prefixed segment (e.g., "d0" -> 0)
  const deviceIndex = Number.parseInt(deviceSegment.slice(1));
  const devices = chain.getChildren("devices");

  if (
    Number.isNaN(deviceIndex) ||
    deviceIndex < 0 ||
    deviceIndex >= devices.length
  ) {
    throw new Error(`Invalid device index in path: ${fullPath}`);
  }

  const device = assertDefined(
    devices[deviceIndex],
    `device at index ${deviceIndex}`,
  );

  // Anything after the device segment points inside it — a nested rack's own
  // pads, chains, or devices. Without this the extra segments were dropped and
  // the outer device came back under the requested path, so a read of a nested
  // pad silently answered with the rack holding it.
  const nested = remainingSegments.slice(hasChainSegment ? 2 : 1);

  if (nested.length > 0) {
    return readNestedTarget(device, nested, fullPath, options);
  }

  return readDeviceShared(device, {
    ...options,
    parentPath: fullPath,
  });
}

/**
 * Read a target further inside a device reached through a drum pad path.
 * Navigation is shared with the write side so both accept the same paths.
 * @param device - Device the remaining segments are relative to
 * @param segments - Segments after the device (c/rc/d/p prefixed)
 * @param fullPath - Full simplified path for the response
 * @param options - Read options
 * @returns Chain or device information
 */
function readNestedTarget(
  device: LiveAPI,
  segments: string[],
  fullPath: string,
  options: ReadOptions,
): Record<string, unknown> {
  const { target, targetType } = navigateRemainingSegments(device, segments);

  if (target == null) {
    throw new Error(`Invalid path: ${fullPath}`);
  }

  if (targetType === "chain") {
    return readDrumPadChain(target, fullPath, options);
  }

  return readDeviceShared(target, { ...options, parentPath: fullPath });
}

/**
 * Read chain within a drum pad
 * @param chain - Chain Live API object
 * @param path - Simplified path for response
 * @param options - Read options
 * @returns Chain information
 */
function readDrumPadChain(
  chain: LiveAPI,
  path: string,
  options: ReadOptions,
): Record<string, unknown> {
  return buildAddressedChainInfo(chain, path, (chainAutomation) =>
    chain.getChildren("devices").map((device: LiveAPI, index: number) =>
      readDeviceShared(device, {
        ...options,
        chainAutomation,
        parentPath: `${path}/d${index}`,
      }),
    ),
  );
}

/**
 * Build drum pad info object
 * @param pad - Drum pad Live API object
 * @param path - Simplified path for response
 * @param options - Read options
 * @returns Drum pad information
 */
export function buildDrumPadInfo(
  pad: LiveAPI,
  path: string,
  options: ReadOptions,
): Record<string, unknown> {
  const withChains = options.includeChains || options.includeDrumPads;
  const drumPadInfo = buildDrumPadFields({
    id: pad.id,
    path,
    name: pad.getName(),
    note: pad.getProperty("note") as number,
    // Counted off the pad, not chainsOnDrumPad: the two collections hold the
    // same chains in different orders, and only the count is wanted here.
    chainCount: withChains ? undefined : pad.getChildCount("chains"),
    state: drumPadState(pad),
  });

  if (withChains) {
    attachDrumPadChains(drumPadInfo, chainsOnDrumPad(pad), path, options);
  }

  return drumPadInfo;
}

/**
 * A pad's own mute/solo state.
 * @param pad - Drum pad Live API object
 * @returns Soloed, muted, or undefined when neither
 */
function drumPadState(pad: LiveAPI): string | undefined {
  if ((pad.getProperty("solo") as number) > 0) {
    return STATE.SOLOED;
  }

  return (pad.getProperty("mute") as number) > 0 ? STATE.MUTED : undefined;
}

/**
 * Build info for a pad the rack has no DrumPad object for: the catch-all, or any
 * pad of a Drum Rack nested in a drum pad. There is no pad to take an id, a
 * name, or a mute/solo state from, so the chains carry all of it — built by the
 * same function the drum-pads tree walk uses, so both routes answer alike.
 * @param chains - The chains the rack routes to this pad
 * @param midiNote - The pad's MIDI note, or -1 for the catch-all
 * @param path - Simplified path for response
 * @param options - Read options
 * @returns Drum pad information, with no id
 */
function buildPadlessDrumPadInfo(
  chains: LiveAPI[],
  midiNote: number,
  path: string,
  options: ReadOptions,
): Record<string, unknown> {
  const withChains = options.includeChains || options.includeDrumPads;
  const drumPadInfo = buildDrumPadFromChains(
    midiNote,
    chains.map((chain) => drumPadChainSummary(chain)),
    undefined,
    path,
    withChains,
  );

  if (withChains) {
    attachDrumPadChains(drumPadInfo, chains, path, options);
  }

  return drumPadInfo;
}

/**
 * Give a drum pad the chain info it carries, each chain under its own `cN` path.
 * The pad is the entry that says when the chains' automation is unknown.
 * @param drumPadInfo - The pad's info, changed in place
 * @param chains - The pad's chains, in the order its `cN` segments name them
 * @param path - The pad's simplified path
 * @param options - Read options
 */
function attachDrumPadChains(
  drumPadInfo: Record<string, unknown>,
  chains: LiveAPI[],
  path: string,
  options: ReadOptions,
): void {
  const [first] = chains;
  const follows = first == null || owningTrackFollowsArrangement(first);

  drumPadInfo.chains = chains.map((chain: LiveAPI, chainIndex: number) => {
    const chainPath = `${path}/c${chainIndex}`;
    const devices = chain
      .getChildren("devices")
      .map((device: LiveAPI, deviceIndex: number) =>
        readDeviceShared(device, {
          ...options,
          chainAutomation: follows,
          parentPath: `${chainPath}/d${deviceIndex}`,
        }),
      );

    return buildChainInfo(chain, {
      path: chainPath,
      devices,
      showAutomation: follows,
      // One pad's chains: always show the fader, even at 0 dB / center.
      showFader: true,
    });
  });

  if (!follows) {
    noteAutomationUnknown(drumPadInfo);
  }
}
