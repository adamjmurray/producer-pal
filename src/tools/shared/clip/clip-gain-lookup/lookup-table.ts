// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Lookup table from Ableton Live clip gain (528 samples; count locked by
// gain-conversion.test.ts so this comment can't silently drift again).
// Extended 2026-02-03 with low-range samples (-69.7 to -65.7 dB)
// Data lives in the sibling .json file so table diffs stay readable.

import lookupTableData from "./lookup-table.json" with { type: "json" };

export interface LookupEntry {
  gain: number;
  dB: number | null;
}

export const LOOKUP_TABLE: LookupEntry[] = lookupTableData;
