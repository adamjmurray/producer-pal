// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  type ParamEntry,
  paramEntryKey,
} from "#src/tools/device/update/device-params-schema.ts";
import {
  type ParamOutcome,
  supersededParam,
} from "#src/tools/shared/device/helpers/param-reading.ts";
import { linkReplacer } from "#src/tools/shared/helpers/entry-details.ts";
import { isSpecializedParamKey } from "#src/tools/shared/device/specialized/specialized-device-registry.ts";
import { namedAgain } from "#src/shared/max/named-again-wording.ts";
import { lastWins } from "#src/tools/shared/write-pipeline/plans/last-wins.ts";
import { matchParamsByName } from "../param-name-resolution.ts";
import { paramWriteOrder } from "./param-write-order.ts";

/** An entry a later one overrides: what it says, and the later entry. */
interface Overridden {
  detail: string;
  /** Position of the entry that overrides it */
  by: number;
  /** The overriding entry as the caller spelled it */
  label: string;
}

/**
 * One outcome per param entry, in the order sent. They are written in that
 * order too, apart from those that go first (`paramWriteOrder`).
 *
 * An entry a later one overrides isn't written: its outcome says which entry
 * overrides it, and is linked to that entry's outcome, so `refreshParamValues`
 * can fail it if the later one landed nothing. Every other entry's outcome
 * comes from `outcomesFor`, which must give it at least one.
 *
 * Entries match when their keys are the same text (any case), or when they
 * reach the same parameter on `device` (an id and a name, or a macro's two
 * names). Only writing the last one matters: values are read back once after
 * every write lands, so an earlier entry would report a value it never wrote.
 * @param device - The device the entries are looked up on; null compares the
 *   keys alone
 * @param params - The params list as the caller sent it
 * @param outcomesFor - Writes one entry that nothing overrides
 * @param applies - Whether an entry competes at all; one that doesn't is never
 *   overridden and overrides no one
 * @param afterFirst - Runs once the entries that go first are written, before
 *   the rest, with what those came to
 * @returns The outcomes, in the order the entries were named
 */
export function paramOutcomes(
  device: LiveAPI | null,
  params: ParamEntry[],
  outcomesFor: (entry: ParamEntry, index: number) => ParamOutcome[],
  applies: (entry: ParamEntry) => boolean = () => true,
  afterFirst?: (written: ParamOutcome[]) => void,
): ParamOutcome[] {
  const overridden = overriddenParams(device, params, applies);
  const { first, rest } = paramWriteOrder(device, params);
  const outcomes = new Map<number, ParamOutcome[]>();

  const write = (indexes: number[]): void => {
    for (const index of indexes) {
      const entry = params[index] as ParamEntry;
      const skip = overridden.get(index);

      if (skip == null) {
        outcomes.set(index, outcomesFor(entry, index));
        continue;
      }

      const { key, byId } = paramEntryKey(entry);

      outcomes.set(index, [supersededParam(key, byId, skip.detail)]);
    }
  };

  write(first);
  afterFirst?.([...outcomes.values()].flat());
  write(rest);

  const outcomesOf = (index: number): ParamOutcome[] =>
    outcomes.get(index) as ParamOutcome[];

  for (const [index, { by, label }] of overridden) {
    linkReplacer(outcomesOf(index)[0] as ParamOutcome, {
      entry: outcomesOf(by)[0] as ParamOutcome,
      by: label,
    });
  }

  return params.flatMap((_, index) => outcomesOf(index));
}

/**
 * @param device - The device the entries are looked up on, or null
 * @param params - The params list as the caller sent it
 * @param applies - Whether an entry competes at all
 * @returns For each overridden entry by position, what it says and who
 *   overrides it
 */
function overriddenParams(
  device: LiveAPI | null,
  params: ParamEntry[],
  applies: (entry: ParamEntry) => boolean,
): Map<number, Overridden> {
  if (params.length < 2) {
    return new Map();
  }

  // The lookup builds an object per parameter, so skip it when the keys alone
  // decide. A hosted plug-in's wrapper would otherwise walk its slots for
  // entries it has already settled.
  const lookup =
    device != null && mayReachOneParamTwice(device, params) ? device : null;
  // Read once for the whole list: every entry matches against these.
  const parameters = lookup?.getChildren("parameters") ?? [];
  const overriddenBy = lastWins(
    params.map((entry) =>
      applies(entry) ? entryClaims(parameters, lookup, entry) : [],
    ),
  );

  return new Map(
    [...overriddenBy].map(([index, by]) => {
      const { key, byId } = paramEntryKey(params[by] as ParamEntry);
      const label = byId ? `id ${key}` : `"${key}"`;

      return [index, { detail: namedAgain(label), by, label }];
    }),
  );
}

/**
 * Whether two entries with different keys could reach one parameter, which
 * only looking them up on the device can tell. Keys arrive trimmed and not
 * blank, so a name reaches a parameter only by its name in any case or by
 * "name (original_name)". Two different names meet only as a name and that
 * name plus " (...)"; an id or all-digit name only if the device lists it.
 * Keep in step with {@link paramForEntry}.
 * @param device - The device the entries are looked up on
 * @param params - The params list as the caller sent it
 * @returns false when the keys alone decide which entries override which
 */
function mayReachOneParamTwice(device: LiveAPI, params: ParamEntry[]): boolean {
  let ids: Set<string> | undefined;
  const names = new Set<string>();

  for (const entry of params) {
    const { key, byId } = paramEntryKey(entry);

    if (byId || /^\d+$/.test(key)) {
      ids ??= new Set(device.getChildIds("parameters"));

      if (ids.has(`id ${key}`)) {
        return true;
      }
    }

    if (!byId) {
      names.add(key.toLowerCase());
    }
  }

  return [...names].some((name) => extendsName(name, names));
}

/**
 * @param name - A name as sent, lowercased
 * @param names - Every name sent, lowercased
 * @returns Whether it is another name plus " (...)", as "Reverb (Macro 1)" is
 *   to "Reverb"
 */
function extendsName(name: string, names: Set<string>): boolean {
  for (
    let at = name.indexOf(" (");
    at !== -1;
    at = name.indexOf(" (", at + 1)
  ) {
    if (names.has(name.slice(0, at))) {
      return true;
    }
  }

  return false;
}

/**
 * @param parameters - The device's parameters
 * @param device - The device the entries are looked up on, or null
 * @param entry - One validated param entry
 * @returns The entry's key, plus the param it reaches when it reaches one
 */
function entryClaims(
  parameters: LiveAPI[],
  device: LiveAPI | null,
  entry: ParamEntry,
): string[] {
  const { key, byId } = paramEntryKey(entry);
  const claims = [`${byId ? "id" : "name"}:${key.toLowerCase()}`];

  if (device == null) {
    return claims;
  }

  const param = byId
    ? (parameters.find((candidate) => candidate.id === key) ?? null)
    : paramForEntry(parameters, device, key);

  if (param != null) {
    claims.push(`param:${param.id}`);
  }

  return claims;
}

/**
 * The parameter an entry reaches, by the lookups the write path uses that
 * change nothing. A nested path isn't resolved here: resolving one can create
 * the chain it names.
 * @param parameters - The device's parameters
 * @param device - The device the entries are looked up on
 * @param key - The trimmed param name
 * @returns The parameter, or null when the key reaches none of this device's
 */
function paramForEntry(
  parameters: LiveAPI[],
  device: LiveAPI,
  key: string,
): LiveAPI | null {
  // A pseudo-param is dispatched ahead of the parameters, so a device property
  // wins the name even where a parameter shares it.
  if (isSpecializedParamKey(device, key)) {
    return null;
  }

  const matches = matchParamsByName(parameters, key);

  // An ambiguous name is written nowhere, so it reaches no one param.
  if (matches.length > 1) {
    return null;
  }

  const named = matches[0];

  if (named?.exists()) {
    return named;
  }

  // An all-digit key is a Live object id, and the device's own parameters are
  // exactly the ids it owns — one belonging to another device is not written
  // here either.
  return /^\d+$/.test(key)
    ? (parameters.find((param) => param.id === key) ?? null)
    : null;
}
