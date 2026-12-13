// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Per-call overrides exposed to callers of `callLiveApi`. These are caller-
 * driven (e.g. REST query params) and override adapter-level defaults for a
 * single request. Adapter-internal data like `silenceWavPath` is NOT here —
 * it's automatically injected by the adapter and not the caller's concern.
 *
 * Lives in its own module (no `max-api` import) so consumers like
 * create-mcp-server.ts can pull in the type without dragging the Max runtime
 * into typecheck graphs that don't need it (e.g. e2e tests).
 */

import { type Notation } from "#src/shared/notation.ts";

export interface RequestOverrides {
  /** Override the global compactOutput config for this call. */
  compactOutput?: boolean;
  /** Override the configured timeout for this call, up to MAX_TIMEOUT_MS. */
  timeoutMs?: number;
  /**
   * Override the V8 session's notation for this call, so the clip tools parse
   * and format notes in the caller's notation rather than the device global.
   * Carried in the same contextJSON blob as the rest — V8's buildRequestContext
   * spreads it straight onto the per-request ToolContext. Filled on every call
   * that goes through the enriched wrapper (buildEnrichedCall in
   * create-express-app.ts), MCP and REST alike, so it is rarely absent in
   * practice. Both honor NOTATION_HEADER and fall back to the device global —
   * see resolveRequestProfile, which is what keeps them from drifting.
   */
  notation?: Notation;
  /**
   * Whether this caller can use ppal-manage (not in small-model mode, and not
   * when its toolset leaves it out). Remote script refusals point at the tool
   * only when it is true. Filled with the notation, off the same profile.
   */
  manageAvailable?: boolean;
  /**
   * Whether this caller can use ppal-playback. A listener reading tells the
   * caller to play the bars itself only when it is true.
   */
  playbackAvailable?: boolean;
  /**
   * Aborts when the caller goes away, so a queued write leaves without
   * running. Node-only: the write queue strips it before the call reaches V8.
   */
  signal?: AbortSignal;
}
