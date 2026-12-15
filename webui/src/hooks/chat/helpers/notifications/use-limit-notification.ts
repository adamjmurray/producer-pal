// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useCallback, useRef } from "preact/hooks";
import { type TransferNotificationData } from "#webui/components/chat/TransferNotification";
import {
  type EnforceLimitResult,
  MAX_CONVERSATIONS,
} from "#webui/lib/conversation-db";
import { useTimedNotification } from "#webui/hooks/chat/helpers/notifications/use-timed-notification";
import { errorMessage } from "#src/shared/error-message";

/**
 * Hook managing the notification banner for conversation persistence events
 * (limit enforcement and save failures).
 * @returns Notification state, dismiss handler, functions to show
 *   limit-enforcement results, save errors and refused saves, and a retire
 *   handler for when the refused conversation is left
 */
export function useLimitNotification(): {
  limitNotification: TransferNotificationData | null;
  dismissLimitNotification: () => void;
  showLimitNotification: (result: EnforceLimitResult) => void;
  showSaveError: (error: unknown) => void;
  showSaveRefused: () => void;
  retireSaveRefused: () => void;
} {
  const { notification, showTimed, showStanding, dismiss } =
    useTimedNotification();
  // True while the standing refusal is the banner on screen, so leaving that
  // conversation can retire it without wiping an unrelated banner.
  const refusedRef = useRef(false);

  const dismissBanner = useCallback(() => {
    refusedRef.current = false;
    dismiss();
  }, [dismiss]);

  const showWarning = useCallback(
    (data: TransferNotificationData) => {
      refusedRef.current = false;
      showTimed(data);
    },
    [showTimed],
  );

  const show = useCallback(
    (result: EnforceLimitResult) => {
      if (result.deletedCount === 0 && !result.limitReached) {
        return;
      }

      const message = result.limitReached
        ? `Conversation limit (${MAX_CONVERSATIONS}) reached — unbookmark or delete conversations to free space`
        : `Removed ${result.deletedCount} old conversation${result.deletedCount === 1 ? "" : "s"} (${MAX_CONVERSATIONS} limit)`;

      showWarning({ message, type: "warning" });
    },
    [showWarning],
  );

  const showError = useCallback(
    (error: unknown) => {
      showWarning({ message: formatSaveErrorMessage(error), type: "error" });
    },
    [showWarning],
  );

  // The write was refused, not failed: the row this conversation belongs to is
  // gone, and writing it back would resurrect something a delete took away.
  // Nothing more will be saved to it, ever — that is a standing condition, not
  // an event, so this banner does not auto-dismiss the way a limit warning does.
  // A four-second flash the user blinks past leaves them typing into nothing.
  const showRefused = useCallback(() => {
    refusedRef.current = true;
    showStanding({
      message:
        "This conversation is no longer in storage — it was deleted, so nothing more will be saved to it.",
      type: "error",
    });
  }, [showStanding]);

  // The condition is about one conversation, so it ends when the user leaves
  // it — otherwise the banner hangs over a new conversation that saves fine.
  // Only retires the refusal: any other banner on screen is left alone.
  const retireRefused = useCallback(() => {
    if (!refusedRef.current) {
      return;
    }

    refusedRef.current = false;
    dismiss();
  }, [dismiss]);

  return {
    limitNotification: notification,
    dismissLimitNotification: dismissBanner,
    showLimitNotification: show,
    showSaveError: showError,
    showSaveRefused: showRefused,
    retireSaveRefused: retireRefused,
  };
}

/**
 * Build a user-facing message for an IndexedDB save failure, with a
 * targeted hint when the browser's storage quota is exhausted. Shared with the
 * undo-delete banner, which re-saves a restored record.
 * @param error - The thrown error
 * @returns Display message
 */
export function formatSaveErrorMessage(error: unknown): string {
  const isQuota =
    (error instanceof DOMException && error.name === "QuotaExceededError") ||
    (error instanceof Error && /quota/i.test(error.message));

  if (isQuota) {
    return "Couldn't save conversation: browser storage is full. Delete or export old conversations to free space.";
  }

  const detail = errorMessage(error);

  return `Couldn't save conversation: ${detail}`;
}
