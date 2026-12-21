// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Generic REST endpoints for a machine-global user-content markdown slot under
// ~/.producer-pal/ (global context, custom system prompt). GET returns the
// current file contents; PUT overwrites them. The file lives on the
// Node-for-Max side (the browser has no filesystem), so the chat UI editors
// round-trip through here.

import { type Express, type Request, type Response } from "express";
import { errorMessage } from "#src/shared/error-message.ts";
import { rejectForeignOriginWrite } from "../../helpers/http/browser/request-origin.ts";

/** Read/write transport for one config markdown slot. */
export interface ConfigMarkdownHandlers {
  /** Read the current file contents ("" when absent). */
  read: () => string;
  /** Overwrite the file contents. */
  write: (content: string) => void;
  /**
   * Optional extra JSON fields merged into GET/PUT responses alongside
   * `content` (e.g. the system prompt's fork-time drift state). Slots without
   * it (global context) respond with `{ content }` only.
   */
  meta?: () => Record<string, unknown>;
}

/**
 * Register GET/PUT handlers for a single config markdown slot on the Express
 * app.
 *
 * GET returns the current file contents; PUT overwrites them. The PUT is a
 * same-origin content write (see rejectForeignOriginWrite): a LAN/tunnel webui
 * saving its OWN content passes, only a genuinely foreign browser origin 403s —
 * unlike POST /config, which is strictly localhost-only. Reads stay ungated.
 *
 * @param app - Express application
 * @param routePath - Endpoint path (e.g. "/global-context")
 * @param handlers - Read/write transport for the slot
 */
export function registerConfigMarkdownRoute(
  app: Express,
  routePath: string,
  handlers: ConfigMarkdownHandlers,
): void {
  app.get(routePath, (_req: Request, res: Response): void => {
    // Device/AI/hand writes must surface on the next fetch — never cache.
    res.set("Cache-Control", "no-store");
    res.json({ content: handlers.read(), ...handlers.meta?.() });
  });

  app.put(routePath, (req: Request, res: Response): void => {
    // Content write: same-origin (incl. a LAN/tunnel webui saving its own
    // content), localhost, and non-browser clients pass; only a genuinely
    // foreign browser origin 403s. See rejectForeignOriginWrite.
    if (
      rejectForeignOriginWrite(
        req,
        res,
        `cross-site ${routePath} writes are not allowed`,
      )
    ) {
      return;
    }

    // req.body is undefined when the request carries no JSON body (e.g. a
    // missing Content-Type: application/json), so guard before dereferencing —
    // otherwise it TypeErrors into a 500 instead of the intended 400.
    const content = (req.body as { content?: unknown } | undefined)?.content;

    if (typeof content !== "string") {
      res.status(400).json({ error: "content must be a string" });

      return;
    }

    try {
      handlers.write(content);
    } catch (error) {
      // The file couldn't be written or removed: say why.
      res.status(500).json({ error: errorMessage(error) });

      return;
    }

    // Echo back the stored content so the client can confirm the write. Reads
    // are content-faithful, so this equals what was PUT (keeps the editor's
    // saved draft and the server echo in sync); `meta` reflects the post-write
    // state (e.g. drift cleared).
    res.json({ content: handlers.read(), ...handlers.meta?.() });
  });
}
