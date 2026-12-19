// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Settings lists every model a local server has downloaded, but LM Studio and
// Unsloth refuse a chat with one that isn't loaded unless their own auto-load
// setting is on. Matched on the server's wording, not the provider setting, so
// a Custom provider pointed at either app gets the same help.
const NOT_LOADED = /\bno models? (?:are )?loaded\b/i;

const SERVERS = [
  {
    marker: /\blms load\b|\bdeveloper page\b/i,
    message:
      "The model isn't loaded. Load it in Bionic / LM Studio, or turn on " +
      "Just-in-time model loading under Settings → Local Model API so the " +
      "model loads when you send a message.",
  },
  {
    marker: /\/inference\/load\b|\bauto-switch\b/i,
    message:
      "The model isn't loaded. Load it in Unsloth Desktop, or turn on Model " +
      "auto-switch under Settings → API & Deploy so the model loads when you " +
      "send a message.",
  },
];

/**
 * A plain explanation for a local server's "no model loaded" error, naming
 * the fix for that app.
 * @param description - The error's text
 * @returns The explanation, or undefined when the error isn't one of these
 */
export function unloadedModelError(description: string): string | undefined {
  if (!NOT_LOADED.test(description)) {
    return undefined;
  }

  return SERVERS.find(({ marker }) => marker.test(description))?.message;
}
