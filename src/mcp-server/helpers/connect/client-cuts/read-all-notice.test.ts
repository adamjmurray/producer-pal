// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type McpResponse } from "#src/mcp-server/max-api-adapter.ts";
import { fakeInnerCall } from "#src/mcp-server/tests/config-dir-test-helpers.ts";
import { SKILLS_HEADER } from "#src/skills/drivers.ts";
import { READ_ALL_MIN_CHARS, withReadAllNotice } from "./read-all-notice.ts";

/**
 * A connect-shaped result: status, Skills of the given length, next step.
 * @param skillsChars - How long the Skills block is
 * @returns A fresh McpResponse
 */
function connectResult(skillsChars: number): McpResponse {
  return {
    content: [
      { type: "text", text: "{connected:true}" },
      {
        type: "text",
        text: `${SKILLS_HEADER}\n`.padEnd(skillsChars, "x"),
      },
      { type: "text", text: "Report the connection status." },
    ],
  };
}

/**
 * Run withReadAllNotice over one call.
 * @param response - What the inner call returns
 * @param options - Tool name and whether to skip
 * @param options.tool - The tool called
 * @param options.skip - What getSkip returns
 * @returns The texts of the result's blocks
 */
async function run(
  response: McpResponse,
  { tool = "ppal-connect", skip = false } = {},
): Promise<string[]> {
  const result = await withReadAllNotice(fakeInnerCall(response), () => skip)(
    tool,
    {},
  );

  return result.content.map((c) => c.text);
}

describe("withReadAllNotice", () => {
  it("puts the notice just above the Skills of a long result", async () => {
    const texts = await run(connectResult(70_600));

    expect(texts).toHaveLength(4);
    expect(texts[1]).toBe(
      "This result is about 71,000 characters and ends with what to do next. " +
        "If your client cut it or saved it to a file, read all of it before you reply.",
    );
    expect(texts[2]?.startsWith(SKILLS_HEADER)).toBe(true);
  });

  it("leaves a result at or under the limit alone", async () => {
    const short = connectResult(READ_ALL_MIN_CHARS - 100);

    expect(await run(short)).toHaveLength(3);
  });

  it("leaves a result with no Skills alone", async () => {
    const noSkills: McpResponse = {
      content: [{ type: "text", text: "y".repeat(READ_ALL_MIN_CHARS + 1) }],
    };

    expect(await run(noSkills)).toHaveLength(1);
  });

  it("skips a call that gets its own fix", async () => {
    expect(await run(connectResult(70_000), { skip: true })).toHaveLength(3);
  });

  it("leaves other tools and errors alone", async () => {
    expect(
      await run(connectResult(70_000), { tool: "ppal-read-live-set" }),
    ).toHaveLength(3);

    const error = { ...connectResult(70_000), isError: true };

    expect(await run(error)).toHaveLength(3);
  });
});
