// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  type WarningCapture,
  beginWarningCapture,
  recordWriteRun,
} from "#src/shared/max/v8-warning-capture.ts";

/**
 * A new request whose write run proved it changed nothing, as the pipeline
 * reports a lone skip, so a helper tested on its own can show that only what
 * it leaves behind makes the request a change.
 * @returns The request's capture
 */
export function provedUnchangedRequest(): WarningCapture {
  const capture = beginWarningCapture();

  recordWriteRun(true);

  return capture;
}
