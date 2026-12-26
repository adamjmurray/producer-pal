// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { SILENT_CHANGES } from "./call/unheard-device-write.ts";
import { paramEntryKey } from "#src/tools/device/update/device-params-schema.ts";
import {
  type ParamResult,
  skippedParam,
} from "#src/tools/shared/device/helpers/param-reading.ts";
import {
  ambiguousLayerReason,
  isSampleParam,
} from "#src/tools/shared/device/pad-sample-messages.ts";
import { midiToNoteName } from "#src/shared/pitch.ts";
import {
  type CreatedChains,
  resolveOrCreateDrumPadChain,
} from "#src/tools/shared/device/helpers/chain-auto-creation.ts";
import {
  type DrumPadGroup,
  drumRackOfPad,
} from "#src/tools/shared/device/helpers/path/device-drumpad-navigation.ts";
import { createdCount } from "#src/tools/shared/helpers/created-range.ts";
import { pathTargetLabel } from "#src/tools/shared/validation/object-path-for-api.ts";
import {
  type TargetNotes,
  askedAnythingElse,
  newTargetNotes,
  noteLanded,
  noteSetAltered,
  refuseTargetWork,
  reportTargetNotes,
} from "#src/tools/shared/helpers/target-notes.ts";
import { stripReturnChainLetter } from "./strip-return-chain-letter.ts";
import {
  type NonDeviceWrites,
  type UpdateTargetOptions,
  refuseIfNoParamLanded,
  updateNonDeviceProperties,
} from "./update-device-properties.ts";
import { type PadLanding, moveDrumChainToPath } from "./move-drum-chain.ts";

// Settings that belong to one layer. Writing one absolute value to every layer
// of a stacked pad flattens the balance between them, and `name` has no pad-wide
// meaning at all — Live just shows "Multi".
const PER_LAYER_PROPS = [
  "name",
  "gainDb",
  "pan",
  "sendGainDb",
  "sendReturn",
  "sends",
] as const;

// Anything that lands on a chain rather than on the DrumPad object.
const CHAIN_WRITE_PROPS = [
  "toPath",
  "mute",
  "solo",
  "color",
  "chokeGroup",
  "mappedPitch",
  ...PER_LAYER_PROPS,
] as const;

/** One dropped `sample` entry, and where the call sent it. */
interface SkippedSample {
  index: number;
  result: ParamResult;
}

export interface DrumPadUpdateResult extends NonDeviceWrites {
  /** The DrumPad's id, absent on a virtual pad that has no DrumPad object */
  id?: string;
  /** The pad's path, filled in by the caller once every target has run */
  path?: string;
  /** The chains written to, absent when only the pad itself was touched. The
   * caller takes off the ones that aren't on the pad once the call is done. */
  chainIds?: string[];
}

/**
 * Update a whole drum pad: the DrumPad object and every chain on it. Pad-wide
 * properties broadcast to the chains; the per-layer ones are skipped, on the
 * pad's entry, once a pad is stacked. A single-chain pad takes everything.
 * @param group - The pad and its chains
 * @param padPath - The pad path as written, e.g. "t0/d0/pC1"
 * @param options - Update options
 * @param landed - Told what has changed as it does, for a throw to say so
 * @param onLanding - Told where the chains landed, when they move
 * @returns The pad's entry, and whether any setting reached its chains
 * @throws Error for a pad with no chains, which Live ignores every write to
 */
export function updateDrumPadGroup(
  group: DrumPadGroup,
  padPath: string,
  options: UpdateTargetOptions,
  landed?: (phrase: string) => void,
  onLanding?: (landing: PadLanding) => void,
): { entry: DrumPadUpdateResult; reachedChains: boolean } {
  const { pad } = group;
  const padLabel = pathTargetLabel(pad, padPath);
  const notes = newTargetNotes(landed);
  // A sample write makes the pad's chain, exactly as the rack's `pC1/sample`
  // shortcut does — the pad is the address either way. The new chain then takes
  // the whole call: a one-layer pad is what the pad now is.
  const { chains, chainsMade } =
    group.chains.length === 0
      ? createChainForSample(pad, options, notes)
      : { chains: group.chains, chainsMade: 0 };

  // Live drops every write to a pad with no chains — `set` returns 1 and the
  // read-back stays 0 — so there is nothing here to write, and saying the
  // write landed would be a lie.
  if (chains.length === 0) {
    throw new Error(
      `drum pad ${padLabel} has no chains, so there is nothing ` +
        `to update — Live ignores writes to an empty pad`,
    );
  }

  const layered =
    chains.length > 1
      ? dropPerLayerProps(options, padPath, chains, notes)
      : options;
  // A sample belongs to one layer, so a stacked pad has to say which — the
  // same ambiguity the rack's `pC1/sample` shortcut refuses. Left in place on a
  // single-layer pad, where naming the pad names the layer.
  const ambiguous =
    chains.length > 1 ? dropAmbiguousSamples(layered, padPath, chains) : null;
  const applicable = ambiguous?.options ?? layered;

  // mute/solo go to the DrumPad where there is one: Live broadcasts them to the
  // pad's chains itself, and reads them back aggregated.
  const muteSoloOnPad =
    pad != null && (applicable.mute != null || applicable.solo != null);

  if (muteSoloOnPad) {
    updateNonDeviceProperties(
      pad,
      "DrumPad",
      { mute: applicable.mute, solo: applicable.solo },
      newTargetNotes(landed),
    );
  }

  const chainOptions = muteSoloOnPad
    ? { ...applicable, mute: undefined, solo: undefined }
    : applicable;

  // Only a single-layer pad reaches the chain mixer — the per-layer settings
  // are dropped above once a pad is stacked — so this is one chain's read-back.
  const mixer = applyToChains(
    chains,
    chainOptions,
    notes,
    chainsMade,
    onLanding,
  );

  const result: DrumPadUpdateResult = { ...mixer };

  if (ambiguous != null) {
    result.params = inRequestOrder(ambiguous.skipped, mixer.params ?? []);
  }

  // The caller fills the path in once every target in the call has run.
  Object.assign(result, pad != null && { id: pad.id }, { path: undefined });

  if (CHAIN_WRITE_PROPS.some((key) => chainOptions[key] != null)) {
    result.chainIds = chains.map((chain) => chain.id);
  }

  refuseIfNoParamLanded(notes, result.params);

  return {
    entry: reportTargetNotes(result, notes, options),
    // A mute or solo on the DrumPad is out of chainOptions: it never reaches a
    // chain that has left the pad.
    reachedChains: askedAnythingElse(chainOptions, notes.refused),
  };
}

/**
 * The entries in the order the call sent its params. The ambiguous samples were
 * taken out before the rest were written, so put each back at the index it was
 * sent at; the written entries are already in request order.
 * @param skipped - The dropped samples, each with the index it was sent at
 * @param written - The entries the write produced, in request order
 * @returns Every entry, in request order
 */
function inRequestOrder(
  skipped: SkippedSample[],
  written: ParamResult[],
): ParamResult[] {
  const merged = [...written];

  for (const { index, result } of skipped) {
    merged.splice(index, 0, result);
  }

  return merged;
}

/**
 * Make the chain a `sample` write needs on an empty pad. Only a sample creates
 * one — every other setting would land on a chain the caller never asked for.
 * @param pad - The DrumPad, or null on a virtual pad that has none
 * @param options - Update options
 * @param notes - What the pad's entry has to say, marked when a chain is made
 * @returns The new chain as the pad's only layer (none when nothing was made),
 *   and how many chains the call made
 */
function createChainForSample(
  pad: LiveAPI | null,
  options: UpdateTargetOptions,
  notes: TargetNotes,
): { chains: LiveAPI[]; chainsMade: number } {
  const wantsSample = (options.params ?? []).some((entry) =>
    isSampleParam(paramEntryKey(entry).key),
  );

  const note =
    wantsSample && pad != null
      ? midiToNoteName(pad.getProperty("note") as number)
      : null;

  if (pad == null || note == null) {
    return { chains: [], chainsMade: 0 };
  }

  const created: CreatedChains = [];
  const chain = resolveOrCreateDrumPadChain(
    drumRackOfPad(pad),
    note,
    [],
    created,
  );

  const chainsMade = createdCount(created);

  if (chainsMade > 0) {
    noteSetAltered(notes, "pad chain made");
  }

  return { chains: chain?.exists() ? [chain] : [], chainsMade };
}

/**
 * Write the pad's properties to its chains.
 * @param chains - The pad's chains, in rack order
 * @param options - Update options, already filtered for this pad
 * @param notes - What the pad's entry has to say, added to
 * @param chainsMade - How many chains the call made on the pad for its sample
 * @param onLanding - Told where the chains landed, when they move
 * @returns The first chain's mixer read-back; the rest only take pad-wide props
 */
function applyToChains(
  chains: LiveAPI[],
  options: UpdateTargetOptions,
  notes: TargetNotes,
  chainsMade: number,
  onLanding?: (landing: PadLanding) => void,
): NonDeviceWrites {
  const first = chains[0] as LiveAPI;

  // Moves the chains the pad held when the call began, not whatever shares the
  // note now: an earlier move in the same call may have landed on this pad.
  if (options.toPath != null) {
    moveDrumChainToPath(chains, options.toPath, notes, onLanding);
  }

  // Only reachable on a single-chain pad; a stacked pad drops `name` above.
  if (options.name != null) {
    first.set("name", stripReturnChainLetter(first, options.name));
    noteLanded(notes, SILENT_CHANGES.name);
  }

  let mixer: NonDeviceWrites = {};

  for (const [index, chain] of chains.entries()) {
    // The first chain carries the full options, so the params a DrumChain has
    // no use for are reported once rather than once per layer.
    const applied = updateNonDeviceProperties(
      chain,
      "DrumChain",
      index === 0 ? options : broadcastOnly(options),
      index === 0 ? notes : undefined,
      index === 0 ? chainsMade : 0,
    );

    if (index === 0) {
      mixer = applied;
    }
  }

  return mixer;
}

/**
 * The subset every chain on a pad should receive.
 * @param options - Update options
 * @returns Options holding only the pad-wide properties
 */
function broadcastOnly(options: UpdateTargetOptions): UpdateTargetOptions {
  return {
    mute: options.mute,
    solo: options.solo,
    color: options.color,
    chokeGroup: options.chokeGroup,
    mappedPitch: options.mappedPitch,
  };
}

/**
 * Drop a stacked pad's per-layer properties, naming the chain paths instead.
 * @param options - Update options
 * @param padPath - The pad path as written, e.g. "t0/d0/pC1"
 * @param chains - The pad's chains
 * @param notes - What the pad's entry has to say, added to
 * @returns Options with the per-layer properties removed
 */
function dropPerLayerProps(
  options: UpdateTargetOptions,
  padPath: string,
  chains: LiveAPI[],
  notes: TargetNotes,
): UpdateTargetOptions {
  const skipped = PER_LAYER_PROPS.filter((key) => options[key] != null);

  if (skipped.length === 0) {
    return options;
  }

  const chainPaths = chains
    .map((_, index) => `${padPath}/c${index}`)
    .join(", ");

  refuseTargetWork(
    notes,
    skipped,
    `the pad has ${chains.length} layers, so per-layer ` +
      `settings (${skipped.join(", ")}) were skipped. ` +
      `Set them on ${chainPaths}.`,
  );

  const remaining: UpdateTargetOptions = { ...options };

  for (const key of skipped) {
    delete remaining[key];
  }

  return remaining;
}

/**
 * Drop the `sample` entries of a stacked pad's `params` write and say which
 * layer to address instead. Which layer to load is the caller's to settle:
 * writing "the pad" would load whichever layer is first, and under `force`
 * replace an instrument nobody named.
 * @param options - Update options
 * @param padPath - The pad path as written, e.g. "t0/d0/pC1"
 * @param chains - The pad's chains
 * @returns The remaining options and the skipped entries, or null when the
 *   write named no sample
 */
function dropAmbiguousSamples(
  options: UpdateTargetOptions,
  padPath: string,
  chains: LiveAPI[],
): { options: UpdateTargetOptions; skipped: SkippedSample[] } | null {
  const params = options.params ?? [];
  const samples = params
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => isSampleParam(paramEntryKey(entry).key));

  if (samples.length === 0) {
    return null;
  }

  // The retries are paths, not param names: a path is what this caller sends.
  const reason = ambiguousLayerReason(
    padPath,
    chains.map((_, index) => `${padPath}/c${index}`),
  );

  const sampleEntries = new Set(samples.map(({ entry }) => entry));

  return {
    options: {
      ...options,
      params: params.filter((entry) => !sampleEntries.has(entry)),
    },
    skipped: samples.map(({ entry, index }) => ({
      index,
      result: skippedParam(paramEntryKey(entry).key, reason),
    })),
  };
}
