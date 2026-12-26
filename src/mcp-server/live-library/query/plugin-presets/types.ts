// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

export interface PluginPreset {
  /** Discovered file path, optionally followed by NUL and a bank entry. */
  key: string;
  name: string;
  bank: string;
  tags?: string[];
  category?: string;
  /** Searchable author and description, omitted from results. */
  searchTerms?: string[];
  /** Replace the AU data field or VST3 state on demand. */
  load: (state: Buffer) => Promise<Buffer>;
}
