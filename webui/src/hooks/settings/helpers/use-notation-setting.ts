// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useCallback, useState } from "preact/hooks";
import { DEFAULT_NOTATION, type Notation } from "#src/shared/notation";
import {
  loadBrowserNotation,
  saveBrowserNotation,
} from "./browser-only-settings";

export interface UseNotationSettingReturn {
  notation: Notation;
  notationDirty: boolean;
  notationKnown: boolean;
  /** A user edit: marks dirty. */
  setNotation: (notation: Notation) => void;
  /** A value from the device: leaves dirty false. */
  seedNotation: (notation: Notation) => void;
  /** After a successful Save. */
  commit: () => void;
  /** On Cancel. */
  revert: () => void;
}

/**
 * The Settings copy of the device's notation, synced from useRemoteConfig in
 * App.tsx. On another device it's kept in this browser instead (see
 * browser-only-settings).
 * @returns The notation state and its setters
 */
export function useNotationSetting(): UseNotationSettingReturn {
  const [notation, setNotationState] = useState<Notation>(
    () => loadBrowserNotation() ?? DEFAULT_NOTATION,
  );
  const [notationDirty, setNotationDirty] = useState<boolean>(false);
  // Whether `notation` is a real answer (server-seeded or user-chosen) rather
  // than the provisional mount-time default. A new conversation locks the
  // notation at its first send, so the chat has to be able to tell the two
  // apart — DEFAULT_NOTATION is itself a valid choice, so the value can't say.
  // Set in the same update as the value so any render that sees this true also
  // sees the notation it refers to; a flag derived further upstream would lag a
  // render behind and defeat the point.
  const [notationKnown, setNotationKnown] = useState<boolean>(
    () => loadBrowserNotation() != null,
  );

  const setNotation = useCallback((value: Notation) => {
    setNotationState(value);
    setNotationDirty(true);
    setNotationKnown(true);
  }, []);

  const seedNotation = useCallback((value: Notation) => {
    setNotationState(value);
    setNotationDirty(false);
    setNotationKnown(true);
  }, []);

  // A provisional default isn't kept: it would stop the device's real
  // notation from ever seeding.
  const commit = useCallback(() => {
    if (notationKnown) {
      saveBrowserNotation(notation);
    }

    setNotationDirty(false);
  }, [notation, notationKnown]);

  // Clearing dirty lets the next device sync re-seed the value. A browser-kept
  // notation is never re-seeded, so restore it here.
  const revert = useCallback(() => {
    setNotationDirty(false);
    const browserNotation = loadBrowserNotation();

    if (browserNotation != null) {
      setNotationState(browserNotation);
    }
  }, []);

  return {
    notation,
    notationDirty,
    notationKnown,
    setNotation,
    seedNotation,
    commit,
    revert,
  };
}
