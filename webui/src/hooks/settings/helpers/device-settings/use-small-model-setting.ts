// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { useCallback, useState } from "preact/hooks";
import {
  loadSmallModelMode,
  saveSmallModelMode,
} from "#webui/hooks/settings/helpers/chat-settings-storage";

export interface UseSmallModelSettingReturn {
  smallModelMode: boolean;
  /** A user edit, undone by revert. */
  setSmallModelMode: (enabled: boolean) => void;
  /** A value from the device: what revert goes back to. */
  seedSmallModelMode: (enabled: boolean) => void;
  /** After a successful Save. */
  commit: () => void;
  /** On Cancel. */
  revert: () => void;
}

/**
 * The Settings copy of small model mode. It starts from this browser's saved
 * value, then follows the device (see useSyncSmallModelMode). Cancel must not
 * re-read the browser's value: the device's may have replaced it.
 * @returns The small model mode state and its setters
 */
export function useSmallModelSetting(): UseSmallModelSettingReturn {
  const [{ current }, setState] = useState(() => {
    const initial = loadSmallModelMode();

    return { current: initial, inEffect: initial };
  });

  const setSmallModelMode = useCallback((enabled: boolean) => {
    setState((prev) => ({ ...prev, current: enabled }));
  }, []);

  const seedSmallModelMode = useCallback((enabled: boolean) => {
    setState({ current: enabled, inEffect: enabled });
  }, []);

  const commit = useCallback(() => {
    saveSmallModelMode(current);
    setState((prev) => ({ ...prev, inEffect: current }));
  }, [current]);

  const revert = useCallback(() => {
    setState((prev) => ({ ...prev, current: prev.inEffect }));
  }, []);

  return {
    smallModelMode: current,
    setSmallModelMode,
    seedSmallModelMode,
    commit,
    revert,
  };
}
