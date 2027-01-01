// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { act } from "@testing-library/preact";

/**
 * Flush the post-mount async decrypt-load so it can't clobber later edits.
 * The load chain is several microtask hops (loadAllProviderSettingsAsync →
 * Promise.all → applyLoadedSettings), so yield several rounds inside act.
 * Shared by the useSettings tests.
 */
export async function flushLoad(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 5; i++) {
      await Promise.resolve();
    }
  });
}
