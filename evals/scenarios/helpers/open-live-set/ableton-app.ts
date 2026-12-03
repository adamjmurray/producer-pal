// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * The Live the harness opens Sets with: an app name ("Ableton Live 12 Suite"),
 * or the absolute path to its macOS bundle or Windows .exe. Override it to test
 * a side-by-side install.
 */
export const ABLETON_APP = process.env.ABLETON_APP ?? "Ableton Live 12 Suite";
