// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  DEFAULT_BUILT_IN_TIMEOUT_MS,
  DEFAULT_MCP_TIMEOUT_MS,
  MAX_TIMEOUT_MS,
  MCP_CLIENT_LIMIT_MS,
} from "#src/shared/config.ts";
import { nodeWarn } from "../../node-for-max-logger.ts";
import { readTimeoutSettings } from "../config-store/global-settings-store.ts";

/** How long a tool call may run, by who is calling. */
export interface ToolTimeouts {
  /** MCP clients, which mostly give up at 60s */
  mcpMs: number;
  /** Producer Pal's own clients and the REST API */
  builtInMs: number;
}

let current: ToolTimeouts = {
  mcpMs: DEFAULT_MCP_TIMEOUT_MS,
  builtInMs: DEFAULT_BUILT_IN_TIMEOUT_MS,
};

/** @returns The timeouts in effect, for calls that don't set their own */
export function toolTimeouts(): ToolTimeouts {
  return current;
}

/**
 * Load the timeouts from settings.json. Run once at server start: the warnings
 * would repeat on every call otherwise.
 */
export function loadToolTimeouts(): void {
  const settings = readTimeoutSettings();
  const mcpMs = parseSeconds(
    "mcpTimeoutSeconds",
    settings.mcpTimeoutSeconds,
    DEFAULT_MCP_TIMEOUT_MS,
  );

  current = {
    mcpMs,
    builtInMs: parseSeconds(
      "builtInTimeoutSeconds",
      settings.builtInTimeoutSeconds,
      DEFAULT_BUILT_IN_TIMEOUT_MS,
    ),
  };

  if (mcpMs > MCP_CLIENT_LIMIT_MS) {
    nodeWarn(
      `mcpTimeoutSeconds is ${mcpMs / 1000}: most MCP clients give up after ` +
        `${MCP_CLIENT_LIMIT_MS / 1000}s and lose Producer Pal's partial results. ` +
        "Raise the timeout in your MCP client too.",
    );
  }
}

/**
 * Set the MCP client timeout for testing purposes
 *
 * @param ms - Timeout in milliseconds
 */
export function setTimeoutForTesting(ms: number): void {
  current = { ...current, mcpMs: ms };
}

/**
 * @param key - The setting's name, for warnings
 * @param value - Its value in the file, or undefined when absent
 * @param defaultMs - What to use when it is absent or unusable
 * @returns The timeout in ms, at most MAX_TIMEOUT_MS
 */
function parseSeconds(key: string, value: unknown, defaultMs: number): number {
  if (value === undefined) {
    return defaultMs;
  }

  if (typeof value !== "number" || value < 1) {
    nodeWarn(
      `Ignored ${key} in settings.json: ${JSON.stringify(value)} isn't a ` +
        `number of seconds, 1 or more. Using ${defaultMs / 1000}.`,
    );

    return defaultMs;
  }

  const ms = Math.round(value * 1000);

  if (ms > MAX_TIMEOUT_MS) {
    nodeWarn(
      `${key} in settings.json is ${value}, capped at ${MAX_TIMEOUT_MS / 1000}.`,
    );
  }

  return Math.min(ms, MAX_TIMEOUT_MS);
}
