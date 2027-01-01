// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  type ParamEntry,
  paramEntryKey,
} from "#src/tools/device/update/device-params-schema.ts";
import { isWriteFirstParam } from "#src/tools/shared/device/specialized/specialized-device-registry.ts";

/** Entry positions, in the order to write them. */
export interface ParamWriteOrder {
  first: number[];
  rest: number[];
}

/**
 * Split entries into those to write first (`PseudoParam.writeFirst`) and the
 * rest, each in the order sent. A path-prefixed name (`pC1/d0/voices`) keeps its
 * place: a param written that way isn't undone.
 * @param device - The device the entries are written to; null keeps the order
 *   sent
 * @param params - The params list as the caller sent it
 * @returns Every entry's position, once
 */
export function paramWriteOrder(
  device: LiveAPI | null,
  params: ParamEntry[],
): ParamWriteOrder {
  const order: ParamWriteOrder = { first: [], rest: [] };

  for (const [index, entry] of params.entries()) {
    const { key, byId } = paramEntryKey(entry);
    const goesFirst = device != null && !byId && isWriteFirstParam(device, key);

    (goesFirst ? order.first : order.rest).push(index);
  }

  return order;
}
