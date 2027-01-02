// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { requestMemo } from "#src/live-api-adapter/live-api-release.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { compressorSpec } from "./devices/compressor.ts";
import { driftSpec } from "./devices/drift.ts";
import { drumSynthSpec } from "./devices/live-13/drum-synth.ts";
import { eqEightSpec } from "./devices/eq-eight.ts";
import { hybridReverbSpec } from "./devices/hybrid-reverb.ts";
import { meldSpec } from "./devices/meld.ts";
import {
  autoFilterSpec,
  autoPanTremoloSpec,
  phaserFlangerSpec,
} from "./devices/modulation-rate-effects.ts";
import { roarSpec } from "./devices/roar.ts";
import { simplerSpec } from "./devices/simpler/simpler.ts";
import { spectralResonatorSpec } from "./devices/spectral-resonator.ts";
import { transientShaperSpec } from "./devices/live-13/transient-shaper.ts";
import { wavetableSpec } from "./devices/wavetable.ts";
import {
  type UnresolvedParam,
  type WrittenPseudoParam,
  skippedParam,
} from "../helpers/param-reading.ts";
import { markSuperseded } from "#src/tools/shared/helpers/entry-details.ts";
import { namedAgain } from "#src/shared/max/named-again-wording.ts";
import { failUnreplacedEntries } from "#src/tools/shared/write-pipeline/plans/replaced-entries.ts";
import { lastWins } from "#src/tools/shared/write-pipeline/plans/last-wins.ts";
import { parseAction } from "./specialized-device-action-parser.ts";
import { readControllerValue } from "./specialized-controller-value.ts";
import {
  applyInactiveStates,
  ruleMarksInactive,
} from "./specialized-device-inactive.ts";
import {
  type ActionDef,
  type ActionResult,
  type PseudoParam,
  type SpecializedDeviceSpec,
} from "./specialized-device-types.ts";

// Central registry of specialized-device specs and the dispatch entry points
// used by the device read/update plumbing. Devices are matched by
// `class_display_name` (consistent with the existing Simpler handling). See
// dev/live-api/specialized-devices/README.md.

/** Every specialized-device spec. */
export const SPECS: SpecializedDeviceSpec[] = [
  // Instruments
  driftSpec,
  drumSynthSpec,
  meldSpec,
  simplerSpec,
  wavetableSpec,
  // Audio effects
  autoFilterSpec,
  autoPanTremoloSpec,
  compressorSpec,
  eqEightSpec,
  hybridReverbSpec,
  phaserFlangerSpec,
  roarSpec,
  spectralResonatorSpec,
  transientShaperSpec,
];

const SPEC_BY_DISPLAY_NAME = new Map<string, SpecializedDeviceSpec>();
const SPEC_BY_CLASS_NAME = new Map<string, SpecializedDeviceSpec>();

for (const spec of SPECS) {
  for (const displayName of spec.displayNames) {
    SPEC_BY_DISPLAY_NAME.set(displayName, spec);
  }

  for (const className of spec.classNames ?? []) {
    SPEC_BY_CLASS_NAME.set(className, spec);
  }
}

/**
 * Look up the specialized spec for a device by its class_display_name, then by
 * its class_name (read only when the display name matched nothing). Callers ask
 * several times per device per call, so the answer is kept for the request,
 * keyed by device id: a generic device costs its two reads once, not on every
 * ask.
 * @param device - LiveAPI device object
 * @returns The matching spec, or undefined for a generic device
 */
export function getSpecForDevice(
  device: LiveAPI,
): SpecializedDeviceSpec | undefined {
  return requestMemo(`specialized-spec ${device.id}`, () => {
    const displayName = device.getProperty("class_display_name") as string;
    const byDisplayName = SPEC_BY_DISPLAY_NAME.get(displayName);

    if (byDisplayName != null) {
      return byDisplayName;
    }

    return SPEC_BY_CLASS_NAME.get(device.getProperty("class_name") as string);
  });
}

/**
 * Attempt to apply a pseudo-param write for a specialized device. Null means
 * the key is not a pseudo-param, so the caller falls through to DeviceParameter
 * resolution. Otherwise the return is what the key contributes to the `params`
 * result: how to read the written value back (and, for a param a device can
 * silently ignore, how to tell that read-back from the value it replaced), or
 * why nothing was written.
 * @param device - LiveAPI device object
 * @param key - Param name from the `params` input
 * @param value - Coerced value
 * @returns The param's entries, or null when the key matched no pseudo-param
 */
export function applySpecializedParamWrite(
  device: LiveAPI,
  key: string,
  value: string | number,
): (WrittenPseudoParam | UnresolvedParam)[] | null {
  const spec = getSpecForDevice(device);

  if (!spec?.params) {
    return null;
  }

  const param = findParam(spec.params, key);

  if (!param) {
    return null;
  }

  if (!param.write) {
    // Named as the call spelled it, since matching is case-insensitive: that is
    // what the caller has to match the entry on. The entry is where they read
    // what happened to this param, so it warns nowhere.
    return [skippedParam(key, "read-only")];
  }

  const { writeFailed } = param;
  // Only a param that can be silently ignored needs its old value kept, and
  // it has to be read before the write overwrites it.
  const before = writeFailed ? param.read(device) : undefined;

  // A refused write reports the reason in place of a value: reporting one here
  // would report the unchanged value as the value the call wrote. Named as the
  // call spelled it, like the read-only skip above.
  const refused = param.write(device, value);

  if (refused != null) {
    return [skippedParam(key, refused)];
  }

  // Read at the end of the call, not here: a later write in the same call can
  // change this value (replacing a Simpler's sample resets its gain).
  return [
    {
      name: param.name,
      read: () => param.read(device),
      ...(writeFailed && {
        writeFailed: (after: unknown) =>
          writeFailed({ before, after, requested: value }),
      }),
    },
  ];
}

/**
 * Whether a `params` key names a pseudo-param of this device. A pseudo-param is
 * a device property, so it has no DeviceParameter and no id — a caller that
 * needs to know which parameter a key reaches has to leave these out.
 * @param device - LiveAPI device object
 * @param key - Param name from the `params` input
 * @returns True when the key is one of this device's pseudo-params
 */
export function isSpecializedParamKey(device: LiveAPI, key: string): boolean {
  const spec = getSpecForDevice(device);

  return spec?.params != null && findParam(spec.params, key) != null;
}

/**
 * Whether a `params` key names a pseudo-param of this device that has to be
 * written ahead of its other params.
 * @param device - LiveAPI device object
 * @param key - Param name from the `params` input
 * @returns True when it goes first
 */
export function isWriteFirstParam(device: LiveAPI, key: string): boolean {
  return (
    findParam(getSpecForDevice(device)?.params ?? [], key)?.writeFirst === true
  );
}

/**
 * Read the specialized read-pseudo-params for a device (returned alongside
 * DeviceParameters in the `parameters` output).
 * @param device - LiveAPI device object
 * @param search - Optional case-insensitive name filter
 * @returns Array of {name, value} entries
 */
export function readSpecializedParams(
  device: LiveAPI,
  search?: string,
): Record<string, unknown>[] {
  const spec = getSpecForDevice(device);

  if (!spec?.params) {
    return [];
  }

  const entries: Record<string, unknown>[] = [];

  for (const param of spec.params) {
    const value = param.read(device);

    // !== undefined (not != null): a meaningful null — e.g. Compressor's "No
    // Input" sidechain source — must still be emitted; only an absent/N/A param
    // (undefined) is skipped.
    if (value !== undefined) {
      entries.push({ name: param.name, value });
    }
  }

  return filterBySearch(entries, search);
}

/**
 * Parse and dispatch the `actions` arg for a specialized device. Every action
 * keeps its slot, and nothing warns: its entry is where the caller reads what
 * happened to it. An action named again later runs only at its last mention; if
 * that one is refused, the earlier mention is too.
 * @param device - LiveAPI device object
 * @param actions - Raw action strings
 * @returns One entry per action sent, in order
 */
export function applySpecializedActions(
  device: LiveAPI,
  actions: string[],
): ActionResult[] {
  const spec = getSpecForDevice(device);
  // Only the last mention runs, like any other target named twice — even an
  // action that would change more on a second run (warpDouble, reverse).
  const overridden = lastWins(actions.map((raw) => [actionKey(raw)]));
  const results = actions.map((raw, index): ActionResult => {
    if (overridden.has(index)) {
      return markSuperseded({ action: raw, detail: namedAgain() });
    }

    const parsed = parseAction(raw);

    if (!parsed) {
      return refusedAction(raw, "could not parse: expected name or name(args)");
    }

    const action = findAction(spec, parsed.name);

    if (!action) {
      return refusedAction(raw, "unknown action for this device");
    }

    // Isolate each action: a throw in one handler must not abort the rest of
    // the call, so it becomes that action's own skip entry.
    try {
      const outcome = action.handler(device, parsed.args);

      if (typeof outcome === "string") {
        return refusedAction(raw, outcome);
      }

      // A no-op ran, so it keeps a normal entry rather than a skip.
      return outcome == null ? { action: raw } : { action: raw, ...outcome };
    } catch (e) {
      return refusedAction(raw, errorMessage(e));
    }
  });

  // An earlier mention that gave way to a last one that failed wasn't run.
  return failUnreplacedEntries(
    results,
    new Map(
      [...overridden].map(([index, later]) => [
        index,
        { index: later, by: `"${actions[later]}"` },
      ]),
    ),
    (result) => "ok" in result,
    (result, detail) => refusedAction(result.action, detail),
  );
}

/**
 * What makes two action strings the same action: the same name (any case) with
 * the same args, however they were spaced. A string that doesn't parse stands
 * for itself.
 * @param raw - The action as the caller wrote it
 * @returns The key two spellings of one action share
 */
function actionKey(raw: string): string {
  const parsed = parseAction(raw);

  return parsed == null
    ? `raw:${raw.trim()}`
    : `${parsed.name.toLowerCase()}:${JSON.stringify(parsed.args)}`;
}

/**
 * Read the available actions for a device's specialized class (for
 * `include: ["actions"]`). Lets the model discover what it can do to a device
 * at runtime instead of relying on the skills prompt.
 * @param device - LiveAPI device object
 * @returns Array of {name, signature, description} entries (empty when none)
 */
export function readSpecializedActions(
  device: LiveAPI,
): Record<string, unknown>[] {
  const spec = getSpecForDevice(device);

  if (!spec?.actions) {
    return [];
  }

  return Object.entries(spec.actions).map(([name, def]) => ({
    name,
    signature: def.signature,
    description: def.description,
  }));
}

/**
 * Read the `options` catalogs for a device (for `include: ["options"]`):
 * `paramOptions` (each writable pseudo-param's static valid values) plus any
 * dynamic catalogs the device contributes via `readOptions` (IR files,
 * wavetables, sidechain sources). Lets the model discover accepted values
 * without a failed write.
 * @param device - LiveAPI device object
 * @returns Catalog object (empty when the device contributes none)
 */
export function readSpecializedOptions(
  device: LiveAPI,
): Record<string, unknown> {
  const spec = getSpecForDevice(device);

  if (!spec) {
    return {};
  }

  const dynamic = spec.readOptions ? spec.readOptions(device) : {};
  const paramOptions = collectParamOptions(spec);

  // paramOptions first (the valid-values reference), then dynamic catalogs.
  return Object.keys(paramOptions).length > 0
    ? { paramOptions, ...dynamic }
    : dynamic;
}

/**
 * Build the static `paramOptions` catalog: each writable pseudo-param's declared
 * valid values, keyed by param name. State-independent — it lists what a param
 * accepts, not its current value. Params without `options` (booleans, free-form
 * values, read-only, or dynamic-choice params) are omitted.
 * @param spec - Device spec
 * @returns Map of param name → valid values (array or constraint string)
 */
function collectParamOptions(
  spec: SpecializedDeviceSpec,
): Record<string, readonly (string | number)[] | string> {
  const result: Record<string, readonly (string | number)[] | string> = {};

  for (const param of spec.params) {
    if (param.options != null) {
      result[param.name] = param.options;
    }
  }

  return result;
}

/**
 * Mark a device's parameters inactive per its specialized `inactiveWhen` rules
 * (no-op for generic devices or specs without rules). Mutates `parameters` in
 * place; call only when reading param values, since `state` is value-level.
 *
 * After a param search a rule's controller may not be in `parameters`. Then it
 * is read from the device, only when a listed param depends on it, and is not
 * added to the list.
 * @param device - LiveAPI device object
 * @param parameters - Parameter entries to annotate (mutated in place)
 * @param searched - Whether a param search filtered `parameters`
 */
export function applySpecializedInactiveStates(
  device: LiveAPI,
  parameters: Record<string, unknown>[],
  searched = false,
): void {
  const spec = getSpecForDevice(device);

  if (spec?.inactiveWhen) {
    applyInactiveStates(
      spec.inactiveWhen,
      parameters,
      searched
        ? (controller) => readControllerValue(device, spec.params, controller)
        : undefined,
    );
  }
}

/**
 * Whether a device's specialized `inactiveWhen` rules mark one of its params
 * inactive right now. Reads a controller param only when a rule names the
 * param, so a generic device costs no Live API calls.
 * @param device - LiveAPI device object
 * @param paramName - Display name of the param, as read-device reports it
 * @returns True when a rule makes the param inactive
 */
export function isParamInactiveBySpecialized(
  device: LiveAPI,
  paramName: string,
): boolean {
  const spec = getSpecForDevice(device);

  return (
    spec?.inactiveWhen != null &&
    ruleMarksInactive(spec.inactiveWhen, paramName, (controller) =>
      readControllerValue(device, spec.params, controller),
    )
  );
}

/**
 * Read the modulation-matrix state for a device (the `modulations` output
 * field; Wavetable only).
 * @param device - LiveAPI device object
 * @returns Array of modulation entries, or undefined when not applicable
 */
export function readSpecializedModulations(
  device: LiveAPI,
): unknown[] | undefined {
  const spec = getSpecForDevice(device);

  return spec?.readModulations ? spec.readModulations(device) : undefined;
}

/**
 * Find a pseudo-param by name (case-insensitive).
 * @param params - Spec's param list
 * @param key - Name to find
 * @returns The matching param, or undefined
 */
function findParam(
  params: PseudoParam[],
  key: string,
): PseudoParam | undefined {
  const keyLower = key.toLowerCase();

  return params.find((p) => p.name.toLowerCase() === keyLower);
}

/**
 * The entry for an action nothing was done for.
 * @param action - The action as the call wrote it
 * @param detail - Why nothing was done
 * @returns The skip entry
 */
function refusedAction(action: string, detail: string): ActionResult {
  return { action, ok: false, detail };
}

/**
 * Find an action definition by name (case-insensitive).
 * @param spec - Device spec
 * @param name - Action name to find
 * @returns The matching action definition, or undefined
 */
function findAction(
  spec: SpecializedDeviceSpec | undefined,
  name: string,
): ActionDef | undefined {
  if (!spec?.actions) {
    return undefined;
  }

  const nameLower = name.toLowerCase();
  const key = Object.keys(spec.actions).find(
    (k) => k.toLowerCase() === nameLower,
  );

  return key == null ? undefined : spec.actions[key];
}

/**
 * Filter pseudo-param entries by a case-insensitive substring on the name.
 * @param entries - Param entries
 * @param search - Optional search term
 * @returns Filtered entries (or all when no search)
 */
function filterBySearch(
  entries: Record<string, unknown>[],
  search: string | undefined,
): Record<string, unknown>[] {
  if (!search) {
    return entries;
  }

  const searchLower = search.toLowerCase().trim();

  return entries.filter((entry) =>
    String(entry.name).toLowerCase().includes(searchLower),
  );
}
