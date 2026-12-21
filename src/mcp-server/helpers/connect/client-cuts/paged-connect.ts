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

/** How much of the connect result one part carries for a client. */
export interface PartLimits {
  /** The most characters of Skills and context in a part. */
  skills: number;
  /**
   * The most bytes a part's result holds as JSON (`totalSize`): the client's
   * cut less room for the part's own header and next-step line.
   */
  fit: number;
}

/**
 * Vibe moves a tool output over 16,000 characters to a file; `fit` is 1,000
 * bytes under that.
 */
export const VIBE_PART_LIMITS: PartLimits = { skills: 12_000, fit: 15_000 };

/** Ends a part that stops partway through a block, in practice the overview. */
export const CONTINUES = "The text above continues in the next part.";

/** JSON around a result's blocks: `{"content":[]}`. */
const RESULT_JSON = 14;

/** JSON around one block: `{"type":"text","text":""},`. */
const BLOCK_JSON = 26;

/**
 * MCP client names (`clientInfo.name`) that get the result in parts: the Vibe
 * CLI and the Vibe desktop app, which cut the same way.
 */
const PAGED_CLIENT_NAMES = new Set(["mistral-vibe", "vibe_desktop"]);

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
 * Live Set overview and next step last, in a part of their own if they don't
 * fit with the end of the Skills. Holding the overview back is what makes the
 * model keep calling: with it in part 1, Vibe's model reports the connection
 * and stops. Compose it OUTERMOST.
 *
 * @param inner - The underlying callLiveApi to wrap
 * @param getLimits - How much a part carries for this caller, or undefined for
 *   a caller that gets the result whole
 * @returns A callLiveApi that serves a long ppal-connect result in parts
 */
export function withPagedConnect(
  inner: CallLiveApiFunction,
  getLimits: () => PartLimits | undefined,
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
    const limits = connect ? getLimits() : undefined;

    if (limits != null && !result.isError) {
      result.content = connectPart(result.content, page ?? 1, limits);
    }

    return result;
  };
}

/**
 * One part of a connect result.
 *
 * @param content - The whole result's blocks
 * @param page - The part asked for, from 1; past the end gives the last
 * @param limits - How much a part carries
 * @returns That part's blocks, or the whole result when it fits in one
 */
function connectPart(
  content: McpResponse["content"],
  page: number,
  limits: PartLimits,
): McpResponse["content"] {
  const skillsIndex = content.findIndex((c) =>
    c.text.startsWith(SKILLS_HEADER),
  );

  if (skillsIndex < 0) {
    return content;
  }

  // Everything before the Skills (the overview) and the last block (the next
  // step) come after the Skills, in the last parts.
  const body = content
    .slice(skillsIndex, -1)
    .map((c) => c.text)
    .join("\n\n");
  const tail = [...content.slice(0, skillsIndex), ...content.slice(-1)];
  const parts = packTail(
    splitIntoParts(body, limits.skills, limits.fit - totalSize([""])).map(
      (text) => [text],
    ),
    tail.map((c) => c.text),
    limits.fit,
  );

  if (totalSize(content.map((c) => c.text)) <= limits.fit || parts.length < 2) {
    return content;
  }

  // The count is worked out again on every call, so it can change if the Set,
  // the version lines or the remote script do between calls. Each part still
  // says which page comes next.
  const count = parts.length;
  const index = Math.min(Math.max(Math.trunc(page), 1), count);
  const texts = parts
    .slice(index - 1, index)
    .flat()
    .map((text, i) =>
      i === 0 ? `(Connecting: part ${index} of ${count})\n\n${text}` : text,
    );

  if (index < count) {
    texts.push(
      `Connecting: part ${index} of ${count} loaded. Connecting is not finished yet. ` +
        `Next: call ppal-connect with {"page": ${index + 1}}, in a call of its own.`,
    );
  }

  return texts.map((text) => ({ type: "text", text }));
}

/**
 * Add the tail blocks after the Skills parts, in order, each joining the last
 * part while it fits. A block too big for a part of its own is split between
 * entries, nothing dropped, and each part it stops partway through says so.
 *
 * @param parts - The Skills parts' block texts
 * @param tail - The blocks that come after them, the next step last
 * @param fit - The most bytes a part's result holds as JSON
 * @returns Each part's block texts
 */
function packTail(parts: string[][], tail: string[], fit: number): string[][] {
  for (const block of tail) {
    // A piece and CONTINUES fill a part, so the next piece never joins it.
    const pieces =
      totalSize([block]) <= fit
        ? [block]
        : splitBlock(block, fit - totalSize(["", CONTINUES]));

    for (const [i, piece] of pieces.entries()) {
      const texts = i < pieces.length - 1 ? [piece, CONTINUES] : [piece];
      const last = parts.at(-1);

      if (last != null && totalSize([...last, ...texts]) <= fit) {
        last.push(...texts);
      } else {
        parts.push(texts);
      }
    }
  }

  return parts;
}

/** A measure and the most of it a piece may hold. */
interface SizeCap {
  size: (text: string) => number;
  max: number;
}

/**
 * Split text into parts no longer than `max` characters (and `maxBytes`, as
 * `clientSize` counts them), breaking before a markdown heading where one
 * fits, else between paragraphs, else between lines.
 *
 * @param text - The text to split
 * @param max - The most characters a part may hold
 * @param maxBytes - The most bytes a part may hold
 * @returns The parts, in order
 */
export function splitIntoParts(
  text: string,
  max: number,
  maxBytes = Infinity,
): string[] {
  const caps = [
    { size: (piece: string) => piece.length, max },
    { size: clientSize, max: maxBytes },
  ];
  const pieces = piecesWithin(text, caps, [/\n(?=#{1,3} )/, /\n\n/, /\n/]);

  return groupPieces(pieces, caps)
    .map((part) => part.trimEnd())
    .filter((part) => part !== "");
}

/**
 * Split a block too big for one part, keeping every character, breaking
 * between lines, then after a list entry, then after a comma.
 *
 * @param text - The block's text
 * @param maxBytes - The most bytes a piece may hold, as `clientSize` counts them
 * @returns The pieces, which join back into the text
 */
export function splitBlock(text: string, maxBytes: number): string[] {
  const caps = [{ size: clientSize, max: maxBytes }];

  return groupPieces(
    piecesWithin(text, caps, [/\n\n/, /\n/, /\},/, /,/]),
    caps,
  );
}

/**
 * The size a client counts for text in a tool result: JSON-escaped, in UTF-8
 * bytes (a client that counts characters counts no more).
 *
 * @param text - The text
 * @returns Its size
 */
export function clientSize(text: string): number {
  return Buffer.byteLength(JSON.stringify(text)) - 2;
}

/**
 * @param texts - A result's block texts
 * @returns The result's size as JSON, in bytes
 */
function totalSize(texts: string[]): number {
  return texts.reduce(
    (sum, text) => sum + clientSize(text) + BLOCK_JSON,
    RESULT_JSON,
  );
}

/**
 * Join pieces in order into groups within every cap.
 *
 * @param pieces - The pieces, each within the caps
 * @param caps - What a group may hold
 * @returns The groups, none empty
 */
function groupPieces(pieces: string[], caps: SizeCap[]): string[] {
  const groups: string[] = [];
  const tally = caps.map((cap) => ({ cap, used: 0 }));
  let current = "";

  for (const piece of pieces) {
    const fits = tally.every((t) => t.used + t.cap.size(piece) <= t.cap.max);

    if (current !== "" && !fits) {
      groups.push(current);
      current = "";

      for (const t of tally) {
        t.used = 0;
      }
    }

    current += piece;

    for (const t of tally) {
      t.used += t.cap.size(piece);
    }
  }

  if (current !== "") {
    groups.push(current);
  }

  return groups;
}

/**
 * Cut text into pieces that each fit, keeping every character, trying each
 * separator in turn on a piece that is still too big.
 *
 * @param text - The text to cut
 * @param caps - What a piece may hold
 * @param separators - Where to cut, most preferred first
 * @returns The pieces, which join back into the text
 */
function piecesWithin(
  text: string,
  caps: SizeCap[],
  separators: RegExp[],
): string[] {
  const [separator, ...finer] = separators;

  if (caps.every((cap) => cap.size(text) <= cap.max)) {
    return [text];
  }

  // By code point, so a cut never splits a surrogate pair.
  if (separator == null) {
    return groupPieces(Array.from(text), caps);
  }

  // The lookbehind split keeps each separator on the end of its piece.
  const keep = new RegExp(`(?<=${separator.source})`);

  return text.split(keep).flatMap((piece) => piecesWithin(piece, caps, finer));
}
