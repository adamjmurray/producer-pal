// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { type TransferNotificationData } from "#webui/components/chat/TransferNotification";

const AUTO_DISMISS_MS = 4000;

/**
 * One banner that replaces whatever was showing before it. A timed banner
 * clears itself after a few seconds; a standing one stays until dismissed.
 * @returns The banner, and handlers to show a timed or standing one or dismiss
 */
export function useTimedNotification(): {
  notification: TransferNotificationData | null;
  showTimed: (data: TransferNotificationData) => void;
  showStanding: (data: TransferNotificationData) => void;
  dismiss: () => void;
} {
  const [notification, setNotification] =
    useState<TransferNotificationData | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
  }, []);

  const showTimed = useCallback(
    (data: TransferNotificationData) => {
      clearTimer();
      setNotification(data);
      timerRef.current = setTimeout(
        () => setNotification(null),
        AUTO_DISMISS_MS,
      );
    },
    [clearTimer],
  );

  const showStanding = useCallback(
    (data: TransferNotificationData) => {
      clearTimer();
      setNotification(data);
    },
    [clearTimer],
  );

  const dismiss = useCallback(() => {
    clearTimer();
    setNotification(null);
  }, [clearTimer]);

  useEffect(() => clearTimer, [clearTimer]);

  return { notification, showTimed, showStanding, dismiss };
}
