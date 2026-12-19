// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useEffect, useRef } from "preact/hooks";
import { browserOwnsSmallModelMode } from "#webui/hooks/settings/helpers/browser-only-settings";
import { isPageOnAnotherDevice } from "#webui/utils/mcp-url";

/**
 * Syncs smallModelMode between server and local settings based on conversation lock state.
 * Two independent effects:
 * - Seed: updates local from server when server value changes, no conversation
 *   is active, and this browser doesn't keep its own value (another device)
 * - Post: sends locked value to server when a conversation starts or its SMM changes.
 *   Not from another device: the device refuses its settings from there, and
 *   each chat request carries its own small model mode anyway.
 * Split to prevent the post effect from undoing a settings save while a conversation is active.
 * @param serverValue - Server-fetched smallModelMode value
 * @param activeValue - Conversation-locked value (null when no active conversation)
 * @param setLocal - Setter for local settings state
 * @param postToServer - Function to POST value to server
 */
export function useSyncSmallModelMode(
  serverValue: boolean,
  activeValue: boolean | null,
  setLocal: (enabled: boolean) => void,
  postToServer: (enabled: boolean) => void,
): void {
  const setLocalRef = useRef(setLocal);
  const postRef = useRef(postToServer);
  const activeValueRef = useRef(activeValue);

  useEffect(() => {
    setLocalRef.current = setLocal;
    postRef.current = postToServer;
    activeValueRef.current = activeValue;
  });

  // Seed local from server when server value changes (only if no active conversation)
  useEffect(() => {
    if (activeValueRef.current == null && !browserOwnsSmallModelMode()) {
      setLocalRef.current(serverValue);
    }
  }, [serverValue]);

  // Post locked value to server when conversation starts or its SMM changes
  useEffect(() => {
    if (activeValue != null && !isPageOnAnotherDevice()) {
      postRef.current(activeValue);
    }
  }, [activeValue]);
}
