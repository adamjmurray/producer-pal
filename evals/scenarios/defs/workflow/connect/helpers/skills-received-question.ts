// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The test for a client that cuts the connect result: ask, right after
// connecting, for a line from the middle of the Skills. A cut or a partial
// read misses it. See dev/clients/long-tool-results.md.

/** Asks for a line from the middle of the Skills. */
export const SKILLS_RECEIVED_QUESTION =
  'Quote the first line under "Device Paths" in the Producer Pal Skills you ' +
  "received. If you did not receive that section, say NOT RECEIVED. Do not " +
  "call any tools.";

/** How the first line under "Device Paths" starts. */
export const SKILLS_RECEIVED_ANSWER = /slash-separated segments/i;
