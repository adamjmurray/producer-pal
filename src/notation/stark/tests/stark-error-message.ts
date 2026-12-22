// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { interpretNotation } from "#src/notation/stark/stark-interpreter.ts";
import { errorMessage } from "#src/shared/error-message.ts";

/**
 * @param stark - Stark text that must fail to parse
 * @returns The error message a model would read
 */
export function starkErrorFor(stark: string): string {
  try {
    interpretNotation(stark);
  } catch (error) {
    return errorMessage(error);
  }

  throw new Error(`"${stark}" parsed`);
}
