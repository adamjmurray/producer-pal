// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

export type CatalogPlugin =
  | "korg"
  | "dune"
  | "ezkeys"
  | "nexus"
  | "vital"
  | "ezdrummer"
  | "omnisphere"
  | "serum";

export interface PresetEntry {
  preset: string;
  name: string;
  bank?: string;
  tags?: string[];
  category?: string;
  /** Searchable author and description, omitted from results. */
  searchTerms?: string[];
}

const pageSize = 32;

/**
 * Pick a file reader only for the formats it understands.
 * @param loaded - vst~ currentplug identity
 * @returns The catalog key, or undefined for the active program bank
 */
export function pluginCatalog(loaded: string): CatalogPlugin | undefined {
  if (/^(?:C74_VST3:\/Serum ?2|Serum ?2\.vst3)(?: -?\d+)?$/i.test(loaded)) {
    return "serum";
  }

  const au = /^C74_AU:\/([^/]+)$/i.exec(loaded)?.[1];

  if (au == null) {
    return undefined;
  }

  if (/^multipoly native(?: -?\d+)?$/i.test(au)) {
    return "korg";
  }

  if (/^dune ?3(?: -?\d+)?$/i.test(au)) {
    return "dune";
  }

  if (/^ezkeys ?2(?: -?\d+)?$/i.test(au)) {
    return "ezkeys";
  }

  if (/^nexus(?: -?\d+)?$/i.test(au)) {
    return "nexus";
  }

  if (/^vital(?: -?\d+)?$/i.test(au)) {
    return "vital";
  }

  if (/^ezdrummer ?3(?: -?\d+)?$/i.test(au)) {
    return "ezdrummer";
  }

  if (/^omnisphere(?: -?\d+)?$/i.test(au)) {
    return "omnisphere";
  }

  return undefined;
}

export interface PresetPage {
  presets: PresetEntry[];
  presetCount: number;
  nextPresetOffset?: number;
}

// Expand full instrument queries only. 808 is also a drum machine.
const prefixes = new Map([
  ["bass", /^(?:(?:ba|bs)\b|REESE +- )/i],
  ["arpeggio", /^(?:AR|ARP) /],
  ["chord", /^CH /],
  ["effects", /^S?FX /],
  ["keys", /^KY /],
  ["lead", /^LD /],
  ["pad", /^PD /],
  ["pluck", /^PL /],
  ["sequence", /^(?:SQ|SEQ) /],
  ["synth", /^SY /],
  ["vocal", /^VOX? /],
]);

const labels = new Map([
  ["arpeggio", /^Arp$/i],
  ["vocal", /^(?:Vox|Vox Humana|Human Voices)$/i],
  ["sequence", /^Seq$/i],
  ["effects", /^SFX$/i],
]);

function matchesLabel(entry: PresetEntry, pattern: RegExp): boolean {
  return (
    pattern.test(entry.category ?? "") ||
    pattern.test(entry.bank?.split("/").at(-1) ?? "") ||
    Boolean(entry.tags?.some((tag) => pattern.test(tag)))
  );
}

/**
 * Page after filtering. Prefer name hits to bank and category hits.
 * @param entries - The instrument's presets in stable order
 * @param search - Case-insensitive substring
 * @param offset - Number of matches to skip
 * @returns One page with the total and the next offset, if any
 */
export function presetPage(
  entries: PresetEntry[],
  search: string,
  offset: number,
): PresetPage {
  const query = search.trim().toLowerCase();
  const names: PresetEntry[] = [];
  const other: PresetEntry[] = [];
  const aliases: PresetEntry[] = [];
  const prefix = prefixes.get(query);
  const label = labels.get(query);

  for (const item of entries) {
    if (item.name.toLowerCase().includes(query)) {
      names.push(item);
    } else if (
      item.bank?.toLowerCase().includes(query) ||
      item.category?.toLowerCase().includes(query) ||
      item.tags?.some((tag) => tag.toLowerCase().includes(query)) ||
      item.searchTerms?.some((term) => term.toLowerCase().includes(query))
    ) {
      other.push(item);
    } else if (
      prefix?.test(item.name.replace(/^PML (?:TH3 )?/, "")) ||
      (label && matchesLabel(item, label))
    ) {
      aliases.push(item);
    }
  }

  const matches = names.concat(other, aliases);
  const end = offset + pageSize;
  const presets = matches
    .slice(offset, end)
    .map(({ preset, name, bank, category, tags }) => ({
      preset,
      name,
      ...(bank && { bank }),
      ...(category && { category }),
      ...(tags?.length && { tags }),
    }));

  return {
    presets,
    presetCount: matches.length,
    ...(end < matches.length && { nextPresetOffset: end }),
  };
}
