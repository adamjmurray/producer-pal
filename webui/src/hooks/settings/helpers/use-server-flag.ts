// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { useCallback, useState } from "preact/hooks";

export interface UseServerFlagReturn {
  enabled: boolean;
  dirty: boolean;
  /** A user edit: marks dirty. */
  set: (enabled: boolean) => void;
  /** A value from the server: leaves dirty false. */
  seed: (enabled: boolean) => void;
  /** After a Save, or on Cancel so the next server sync re-seeds the value. */
  clearDirty: () => void;
}

/**
 * The Settings copy of an on/off setting the server owns, synced from
 * useRemoteConfig in App.tsx. Not kept in localStorage: it can change on the
 * server while the page is open.
 * @returns The flag's state and its setters
 */
export function useServerFlag(): UseServerFlagReturn {
  const [enabled, setEnabled] = useState<boolean>(false);
  const [dirty, setDirty] = useState<boolean>(false);

  const set = useCallback((value: boolean) => {
    setEnabled(value);
    setDirty(true);
  }, []);

  const seed = useCallback((value: boolean) => {
    setEnabled(value);
    setDirty(false);
  }, []);

  const clearDirty = useCallback(() => setDirty(false), []);

  return { enabled, dirty, set, seed, clearDirty };
}
