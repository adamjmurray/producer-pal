// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  codexTruncatedConnectError,
  lastConnectTruncated,
} from "./codex-rollout.ts";

const CONNECT_CELL = {
  payload: {
    type: "custom_tool_call",
    input:
      "const r = await tools.mcp__producer_pal__ppal_connect({});\ntext(r);",
  },
};
const OTHER_CELL = {
  payload: {
    type: "custom_tool_call",
    input: "await tools.mcp__producer_pal__ppal_read_track({})",
  },
};
const CUT = {
  payload: {
    type: "custom_tool_call_output",
    output: [
      {
        type: "input_text",
        text: "Warning: truncated output (original token count: 17454)\n…7454 tokens truncated…",
      },
    ],
  },
};
const WHOLE = {
  payload: {
    type: "custom_tool_call_output",
    output: [{ type: "input_text", text: "# Producer Pal Skills" }],
  },
};

/**
 * @param items - Rollout lines as objects
 * @returns The rollout's JSONL text
 */
function rollout(...items: object[]): string {
  return ["{not json", "", ...items.map((item) => JSON.stringify(item))].join(
    "\n",
  );
}

describe("lastConnectTruncated", () => {
  it.each([
    ["a cut connect", [CONNECT_CELL, CUT], true],
    ["a whole connect", [CONNECT_CELL, WHOLE], false],
    [
      "a cut connect read whole on a second try",
      [CONNECT_CELL, CUT, CONNECT_CELL, WHOLE],
      false,
    ],
    [
      "a cut result from another tool",
      [CONNECT_CELL, WHOLE, OTHER_CELL, CUT],
      false,
    ],
    [
      "a direct function call",
      [
        {
          payload: {
            type: "function_call",
            name: "mcp__producer-pal__ppal-connect",
          },
        },
        {
          payload: {
            type: "function_call_output",
            output: "x …10 tokens truncated… y",
          },
        },
      ],
      true,
    ],
    ["no connect at all", [{ payload: null }, OTHER_CELL, CUT], false],
  ])("reports %s", (_label, items, expected) => {
    expect(lastConnectTruncated(rollout(...items))).toBe(expected);
  });
});

describe("codexTruncatedConnectError", () => {
  let home: string;

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "producer-pal-codex-home-"));
  });

  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });

  /**
   * @param text - The rollout file's contents
   */
  async function writeRollout(text: string): Promise<void> {
    const day = join(home, "sessions", "2026", "12", "12");

    await mkdir(day, { recursive: true });
    await writeFile(
      join(day, "rollout-2026-12-12T16-40-14-thread-1.jsonl"),
      text,
    );
  }

  it("reports a cut connect in the session's rollout", async () => {
    await writeRollout(rollout(CONNECT_CELL, CUT));

    expect(await codexTruncatedConnectError("thread-1", home)).toMatch(
      /cut the ppal-connect result/,
    );
  });

  it("passes a connect read whole", async () => {
    await writeRollout(rollout(CONNECT_CELL, WHOLE));

    expect(await codexTruncatedConnectError("thread-1", home)).toBeUndefined();
  });

  it("passes when the session has no rollout", async () => {
    await writeRollout(rollout(CONNECT_CELL, CUT));

    expect(await codexTruncatedConnectError("thread-2", home)).toBeUndefined();
  });

  it("passes when Codex has no sessions folder", async () => {
    expect(await codexTruncatedConnectError("thread-1", home)).toBeUndefined();
  });
});
