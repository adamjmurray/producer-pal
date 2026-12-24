// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Check if viewport is below Tailwind's md breakpoint (768px)
 * @returns true on mobile-width screens
 */
export function isMobile(): boolean {
  return window.matchMedia("(max-width: 767px)").matches;
}
