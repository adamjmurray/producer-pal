// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { vi } from "vitest";

/**
 * Default ChatInput props with fresh mock callbacks.
 * @returns Props for rendering ChatInput
 */
export function chatInputProps() {
  return {
    handleSend: vi.fn(),
    onEnqueue: vi.fn(),
    isAssistantResponding: false,
    hasError: false,
    onStop: vi.fn(),
    thinking: "Default",
    onThinkingChange: vi.fn(),
    thinkingLevels: ["off", "low", "medium", "high"] as const,
  };
}
