// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * The V8 → Node route the device answers a link check on. Node asks with the
 * `linkCheck` config key, so one round trip proves messages flow both ways.
 */
export const LINK_CHECK_ROUTE = "link.check";

/** How long V8 waits for Node to acknowledge its answer. */
export const LINK_CHECK_ACK_TIMEOUT_MS = 5000;
