// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import Max from "max-api";
import { z } from "zod";
import {
  pluginCatalog,
  presetPage,
  type PresetPage,
} from "#src/shared/max/contracts/plugin-presets.ts";
import { presetCatalog } from "./preset-catalog.ts";
import { presetState } from "./preset-state.ts";

const query = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("search"),
    loaded: z.string(),
    search: z.string(),
    offset: z.number().int().nonnegative(),
  }),
  z.object({
    action: z.literal("check"),
    loaded: z.string(),
    preset: z.string(),
  }),
  z.object({
    action: z.literal("prepare"),
    loaded: z.string(),
    preset: z.string(),
    dict: z.string().regex(/^ppal-preset-\d+-\d+$/),
  }),
]);

/**
 * Resolve only catalog ids. Large snapshots stay in a private Max dictionary.
 * @param request - Search, validate an id, or prepare state for one wrapper
 * @returns A page of results or confirmation
 */
export async function pluginPresetRoute(
  request: unknown,
): Promise<PresetPage | true> {
  const args = query.parse(request);
  const plugin = pluginCatalog(args.loaded);

  if (plugin == null) {
    throw new Error("Unsupported plug-in format for this preset");
  }

  const catalog = await presetCatalog(plugin);

  if (args.action === "search") {
    return presetPage(catalog.entries, args.search, args.offset);
  }

  const patch = await catalog.resolve(args.preset);

  if (args.action === "check") {
    return true;
  }

  const { blob } = await Max.getDict(args.dict);

  if (typeof blob !== "string") {
    throw new Error("Could not read the plug-in state");
  }

  const next = await presetState(plugin, patch, blob).catch(() => {
    throw new Error(
      "Could not read this preset or it is incompatible with the loaded plug-in",
    );
  });

  // A library update can race the file read.
  await catalog.resolve(args.preset);
  await Max.setDict(args.dict, { blob: next });

  return true;
}
