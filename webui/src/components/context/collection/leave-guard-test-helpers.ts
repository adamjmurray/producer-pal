// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type LeaveGuard } from "#webui/components/context/collection/leave-guard";

/**
 * A real ref-backed leave guard (matching `useLeaveGuard`), so the editor that
 * registers a discard-confirm and whatever calls confirmLeave share one
 * registry — the same wiring ContextTabs provides in the app.
 * @returns A leave guard for a test provider
 */
export function makeManualGuard(): LeaveGuard {
  let registered: (() => boolean) | null = null;

  return {
    register: (guard) => {
      registered = guard;
    },
    confirmLeave: () => registered == null || registered(),
  };
}
