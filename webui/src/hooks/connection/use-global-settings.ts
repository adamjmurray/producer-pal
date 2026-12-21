// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useCallback, useState } from "preact/hooks";
import { useAbortableLoad } from "#webui/hooks/connection/use-abortable-load";
import { fetchJsonOrNull } from "#webui/utils/fetch-json";
import { getSettingsUrl } from "#webui/utils/mcp-url";

export interface GlobalSettings {
  autoUpdateCheck: boolean;
  dismissedUpdateVersion: string | null;
  warnIfInstallIncomplete: boolean;
}

export interface UseGlobalSettingsReturn {
  /** Whether the server may check GitHub for a newer release. */
  autoUpdateCheck: boolean;
  /** Persist a new value immediately; reverts on a failed write. */
  setAutoUpdateCheck: (enabled: boolean) => void;
  /** Whether the device may show its "Finish installation" notice. */
  warnIfInstallIncomplete: boolean;
  /** Persist a new value immediately; reverts on a failed write. */
  setWarnIfInstallIncomplete: (enabled: boolean) => void;
  /** Why the last change wasn't saved; empty when it was. */
  saveError: string;
}

/**
 * PUT a partial patch to the machine-global settings file
 * (~/.producer-pal/settings.json).
 *
 * Not a hook — the update-check badge dismisses from outside any settings
 * screen, so both callers share this one writer.
 *
 * @param patch - Fields to change
 * @returns Nothing when the write succeeded, or why it failed
 */
export async function patchGlobalSettings(
  patch: Partial<GlobalSettings>,
): Promise<string | null> {
  try {
    const response = await fetch(getSettingsUrl(), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });

    if (response.ok) {
      return null;
    }

    console.error(`PUT /settings returned ${response.status}`);

    // The server says what is wrong with the file and how to fix it.
    const body = (await response.json().catch(() => null)) as {
      error?: unknown;
    } | null;

    return typeof body?.error === "string" && body.error !== ""
      ? body.error
      : `Couldn't save the setting (HTTP ${response.status}).`;
  } catch (err) {
    console.error("PUT /settings failed:", err);

    return "Couldn't save the setting: the server didn't answer.";
  }
}

/**
 * Reads the machine-global settings on mount and writes changes back.
 *
 * These are machine-wide preferences that also govern the Max for Live device,
 * not per-conversation settings, so they apply on change rather than waiting
 * for the settings modal's Save button.
 *
 * @returns The current settings and their setters
 */
export function useGlobalSettings(): UseGlobalSettingsReturn {
  // Starts at the server-side default and is corrected when the fetch lands.
  // Guessing wrong here is harmless: the checkbox is the only reader, and a
  // stale render is replaced before the user can act on it.
  const [autoUpdateCheck, setLocalAutoUpdateCheck] = useState(true);
  const [warnIfInstallIncomplete, setLocalWarn] = useState(true);
  const [saveError, setSaveError] = useState("");

  const loadSettings = useCallback(async (signal: AbortSignal) => {
    // Nothing came back (server down, or the read aborted on unmount) — keep
    // the default. A settings screen that can't reach the server can't save
    // either, so there's nothing better to show.
    const settings = await fetchJsonOrNull<Partial<GlobalSettings>>(
      getSettingsUrl(),
      signal,
    );

    if (settings) {
      setLocalAutoUpdateCheck(settings.autoUpdateCheck !== false);
      setLocalWarn(settings.warnIfInstallIncomplete !== false);
    }
  }, []);

  useAbortableLoad(loadSettings);

  const setAutoUpdateCheck = useCallback(
    (enabled: boolean) =>
      saveSetting(
        { autoUpdateCheck: enabled },
        enabled,
        setLocalAutoUpdateCheck,
        setSaveError,
      ),
    [],
  );
  const setWarnIfInstallIncomplete = useCallback(
    (enabled: boolean) =>
      saveSetting(
        { warnIfInstallIncomplete: enabled },
        enabled,
        setLocalWarn,
        setSaveError,
      ),
    [],
  );

  return {
    autoUpdateCheck,
    setAutoUpdateCheck,
    warnIfInstallIncomplete,
    setWarnIfInstallIncomplete,
    saveError,
  };
}

// --- Helpers below main export ---

/**
 * Show a checkbox's new value now, write it, and on a failed write put the old
 * value back and say why.
 * @param patch - The setting to write
 * @param enabled - Its new value
 * @param setLocal - Updates what the checkbox shows
 * @param setSaveError - Updates the reason shown, empty for none
 */
function saveSetting(
  patch: Partial<GlobalSettings>,
  enabled: boolean,
  setLocal: (enabled: boolean) => void,
  setSaveError: (why: string) => void,
): void {
  setLocal(enabled);
  setSaveError("");
  void patchGlobalSettings(patch).then((failure) => {
    if (failure != null) {
      setLocal(!enabled);
      setSaveError(failure);
    }
  });
}
