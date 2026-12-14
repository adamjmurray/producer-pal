// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { SKILLS_HEADER } from "#src/skills/drivers.ts";
import { type CallLiveApiFunction } from "../../../create-mcp-server.ts";
import { type McpResponse } from "../../../max-api-adapter.ts";
import { type WrappedCallLiveApi } from "../connect-append.ts";

// Some callers cut a long tool result and can't be told to read the rest:
// Mistral Vibe saves anything over 16,000 characters to a file its model
// doesn't read, and Codex keeps about 10,000 tokens of a tool result. Those
// calls get the connect result in parts that each fit, one call per part.

/**
 * The most text one part carries for Vibe. Vibe counts the whole tool output, JSON
 * escaping included, so this leaves room for that and for the last part's
 * overview and next step.
 */
export const PART_MAX_CHARS = 12_000;

/** MCP client names (`clientInfo.name`) that get the result in parts. */
const PAGED_CLIENT_NAMES = new Set(["mistral-vibe"]);

/** User-Agent prefixes of the same clients, for a direct HTTP connection. */
const PAGED_USER_AGENTS = ["mistralai-vibe"];

/**
 * Whether the caller is a client that needs the connect result in parts.
 *
 * @param userAgent - The request's User-Agent header
 * @param clientName - The MCP client name a portal forwarded
 * @returns True for a client that cuts a long result and can't be told to read it
 */
export function isPagedConnectClient(
  userAgent: string | undefined,
  clientName: string | undefined,
): boolean {
  const agent = userAgent?.toLowerCase() ?? "";

  return (
    PAGED_CLIENT_NAMES.has(clientName?.toLowerCase() ?? "") ||
    PAGED_USER_AGENTS.some((prefix) => agent.startsWith(prefix))
  );
}

/**
 * Wrap a callLiveApi so a ppal-connect result too long for the client comes in
 * parts: the Skills and context first, one part per call (`page`), and the
 * Live Set overview and next step with the last one. Holding the overview back
 * is what makes the model keep calling: with it in part 1, Vibe's model
 * reports the connection and stops. Compose it OUTERMOST.
 *
 * @param inner - The underlying callLiveApi to wrap
 * @param getPartMax - The most characters a part may hold for this caller, or
 *   undefined for a caller that gets the result whole
 * @returns A callLiveApi that serves a long ppal-connect result in parts
 */
export function withPagedConnect(
  inner: CallLiveApiFunction,
  getPartMax: () => number | undefined,
): WrappedCallLiveApi {
  return async (tool, args, overrides) => {
    const { page, ...rest } = args as { page?: number };
    const connect = tool === "ppal-connect";
    // `page` is ours alone: the device's connect never sees it.
    const result = (await inner(
      tool,
      connect ? rest : args,
      overrides,
    )) as McpResponse;
    const partMax = connect ? getPartMax() : undefined;

    if (partMax != null && !result.isError) {
      result.content = connectPart(result.content, page ?? 1, partMax);
    }

    return result;
  };
}

/**
 * One part of a connect result.
 *
 * @param content - The whole result's blocks
 * @param page - The part asked for, from 1; past the end gives the last
 * @param partMax - The most characters a part may hold
 * @returns That part's blocks, or the whole result when it fits in one
 */
function connectPart(
  content: McpResponse["content"],
  page: number,
  partMax: number,
): McpResponse["content"] {
  const skillsIndex = content.findIndex((c) =>
    c.text.startsWith(SKILLS_HEADER),
  );

  if (skillsIndex < 0) {
    return content;
  }

  // Everything before the Skills (the overview) and the last block (the next
  // step) wait for the last part.
  const overview = content.slice(0, skillsIndex);
  const nextStep = content.slice(-1);
  const body = content
    .slice(skillsIndex, -1)
    .map((c) => c.text)
    .join("\n\n");
  const parts = splitIntoParts(body, partMax);

  if (parts.length < 2) {
    return content;
  }

  const count = parts.length;
  const index = Math.min(Math.max(Math.trunc(page), 1), count);
  const text = `(Connecting: part ${index} of ${count})\n\n${parts[index - 1]}`;

  if (index === count) {
    return [{ type: "text", text }, ...overview, ...nextStep];
  }

  return [
    { type: "text", text },
    {
      type: "text",
      text:
        `Connecting: part ${index} of ${count} loaded. Connecting is not finished yet. ` +
        `Next: call ppal-connect with {"page": ${index + 1}}, in a call of its own.`,
    },
  ];
}

/**
 * Split text into parts no longer than `max`, breaking before a markdown
 * heading where one fits, else between paragraphs, else between lines.
 *
 * @param text - The text to split
 * @param max - The most characters a part may hold
 * @returns The parts, in order
 */
export function splitIntoParts(text: string, max: number): string[] {
  const parts: string[] = [];
  let current = "";

  for (const piece of piecesWithin(text, max, [
    /\n(?=#{1,3} )/,
    /\n\n/,
    /\n/,
  ])) {
    if (current !== "" && current.length + piece.length > max) {
      parts.push(current.trimEnd());
      current = "";
    }

    current += piece;
  }

  if (current.trim() !== "") {
    parts.push(current.trimEnd());
  }

  return parts;
}

/**
 * Cut text into pieces that each fit, keeping every character, trying each
 * separator in turn on a piece that is still too long.
 *
 * @param text - The text to cut
 * @param max - The most characters a piece may hold
 * @param separators - Where to cut, most preferred first
 * @returns The pieces, which join back into the text
 */
function piecesWithin(
  text: string,
  max: number,
  separators: RegExp[],
): string[] {
  const [separator, ...finer] = separators;

  if (text.length <= max) {
    return [text];
  }

  if (separator == null) {
    const pieces: string[] = [];

    for (let i = 0; i < text.length; i += max) {
      pieces.push(text.slice(i, i + max));
    }

    return pieces;
  }

  // The lookbehind split keeps each separator on the end of its piece.
  const keep = new RegExp(`(?<=${separator.source})`);

  return text.split(keep).flatMap((piece) => piecesWithin(piece, max, finer));
}
