// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { parse } from "@plist/binary.parse";
import { serialize } from "@plist/binary.serialize";
import { type CatalogPlugin } from "#src/shared/max/contracts/plugin-presets.ts";
import { decodeJuce, encodeJuce } from "./juce.ts";
import { type PluginPreset } from "./types.ts";

const fields = {
  korg: ["KORG", "NTMP", "jucePluginState"],
  nexus: ["reFX", "NEXU", "data"],
  vital: ["Tyte", "Vita", "jucePluginState"],
  ezdrummer: ["Toon", "EZd3", "jucePluginState"],
  omnisphere: ["GOSW", "Ambr", "data0"],
  dune: ["Syna", "DNE3", "data"],
  ezkeys: ["Toon", "EZk2", "jucePluginState"],
} as const;

/**
 * Change the plug-in's payload, preserving its host and AU metadata.
 * @param plugin - Format selected from the loaded device
 * @param preset - Catalog entry selected by id
 * @param blob - Fresh vst~ snapshot
 * @returns Encoded state for the same instance
 */
export async function presetState(
  plugin: CatalogPlugin,
  preset: PluginPreset,
  blob: string,
): Promise<string> {
  const state = decodeJuce(blob);

  if (plugin === "serum") {
    return encodeJuce(await preset.load(state));
  }

  const info = parse(Uint8Array.from(state).buffer);
  const [maker, subtype, field] = fields[plugin];

  if (
    info == null ||
    typeof info !== "object" ||
    Array.isArray(info) ||
    info instanceof ArrayBuffer ||
    info instanceof Date ||
    info.manufacturer !== Buffer.from(maker).readUInt32BE() ||
    info.subtype !== Buffer.from(subtype).readUInt32BE() ||
    !(info[field] instanceof ArrayBuffer)
  ) {
    throw new Error("Missing AU preset data for this plug-in");
  }

  const replacement = await preset.load(Buffer.from(info[field]));

  info[field] = Uint8Array.from(replacement).buffer;

  return encodeJuce(Buffer.from(serialize(info)));
}
