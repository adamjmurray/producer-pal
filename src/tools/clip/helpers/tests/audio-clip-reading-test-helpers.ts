// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { vi } from "vitest";

/**
 * A stand-in audio clip that reads the given values and records what is set.
 * @param read - What each property reads
 * @returns The clip
 */
export function clipReading(read: Record<string, unknown> = {}): LiveAPI {
  return {
    set: vi.fn(),
    getProperty: (name: string) => read[name],
  } as unknown as LiveAPI;
}
