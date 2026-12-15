// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { type McpResponse } from "#src/mcp-server/max-api-adapter.ts";
import { fakeInnerCall } from "#src/mcp-server/tests/config-dir-test-helpers.ts";
import { SKILLS_HEADER } from "#src/skills/drivers.ts";
import {
  PART_MAX_CHARS,
  isPagedConnectClient,
  splitIntoParts,
  withPagedConnect,
} from "./paged-connect.ts";

const OVERVIEW = "{connected:true}";
const NEXT_STEP = "Report the connection status.";

/**
 * A connect-shaped result: overview, Skills made of sections, context, next step.
 * @param sections - How many 5,000-character Skills sections
 * @returns A fresh McpResponse
 */
function connectResult(sections: number): McpResponse {
  const skills = Array.from(
    { length: sections },
    (_, i) => `## Section ${i + 1}\n\n${"x".repeat(5000)}`,
  ).join("\n\n");

  return {
    content: [
      { type: "text", text: OVERVIEW },
      { type: "text", text: `${SKILLS_HEADER}\n\n${skills}` },
      { type: "text", text: "# Project Context\n\nnotes" },
      { type: "text", text: NEXT_STEP },
    ],
  };
}

/**
 * Run withPagedConnect over one call.
 * @param response - What the inner call returns
 * @param options - The call
 * @param options.tool - The tool called
 * @param options.paged - Whether the caller gets parts
 * @param options.args - The call's args
 * @returns The texts of the result's blocks
 */
async function run(
  response: McpResponse,
  { tool = "ppal-connect", paged = true, args = {} as object } = {},
): Promise<string[]> {
  const result = await withPagedConnect(fakeInnerCall(response), () =>
    paged ? PART_MAX_CHARS : undefined,
  )(tool, args);

  return result.content.map((c) => c.text);
}

describe("isPagedConnectClient", () => {
  it("knows Mistral Vibe by its User-Agent", () => {
    expect(isPagedConnectClient("MistralAI-VibeCLI/3.2.3", undefined)).toBe(
      true,
    );
  });

  it("knows Mistral Vibe by the client name a portal forwards", () => {
    expect(isPagedConnectClient("node", "mistral-vibe")).toBe(true);
  });

  it("leaves every other client alone", () => {
    expect(isPagedConnectClient("claude-code/2.1", "claude-code")).toBe(false);
    expect(isPagedConnectClient(undefined, undefined)).toBe(false);
  });
});

describe("withPagedConnect", () => {
  it("serves part 1 with no overview and asks for the next part", async () => {
    const texts = await run(connectResult(6));

    expect(texts).toHaveLength(2);
    expect(
      texts[0]?.startsWith(`(Connecting: part 1 of 3)\n\n${SKILLS_HEADER}`),
    ).toBe(true);
    expect(texts[1]).toBe(
      "Connecting: part 1 of 3 loaded. Connecting is not finished yet. " +
        'Next: call ppal-connect with {"page": 2}, in a call of its own.',
    );
    expect(texts.join("")).not.toContain(OVERVIEW);
  });

  it("ends the last part with the overview and the next step", async () => {
    const texts = await run(connectResult(6), { args: { page: 3 } });

    expect(texts[0]).toContain("(Connecting: part 3 of 3)");
    expect(texts[0]).toContain("# Project Context");
    expect(texts.slice(1)).toStrictEqual([OVERVIEW, NEXT_STEP]);
  });

  it("gives the last part for a page past the end", async () => {
    const texts = await run(connectResult(6), { args: { page: 99 } });

    expect(texts[0]).toContain("part 3 of 3");
  });

  it("keeps every part within the limit and loses nothing", async () => {
    const whole = connectResult(6);
    const sections: string[] = [];

    for (const page of [1, 2, 3]) {
      const [part] = await run(connectResult(6), { args: { page } });

      expect(part?.length).toBeLessThanOrEqual(PART_MAX_CHARS + 40);
      sections.push(...(part?.match(/## Section \d+/g) ?? []));
    }

    expect(sections).toHaveLength(6);
    expect(whole.content[1]?.text).toContain(sections[5]);
  });

  it("returns a result that fits in one part whole", async () => {
    expect(await run(connectResult(1))).toHaveLength(4);
  });

  it("leaves other clients, other tools, errors and Skills-less results alone", async () => {
    expect(await run(connectResult(6), { paged: false })).toHaveLength(4);
    expect(
      await run(connectResult(6), { tool: "ppal-read-track" }),
    ).toHaveLength(4);
    expect(await run({ ...connectResult(6), isError: true })).toHaveLength(4);
    expect(
      await run({ content: [{ type: "text", text: "y".repeat(30_000) }] }),
    ).toHaveLength(1);
  });

  it("cuts fewer, longer parts for a caller with more room", async () => {
    const response = connectResult(6);
    const small = await withPagedConnect(
      fakeInnerCall(response),
      () => PART_MAX_CHARS,
    )("ppal-connect", {});
    const large = await withPagedConnect(
      fakeInnerCall(connectResult(6)),
      () => PART_MAX_CHARS * 2,
    )("ppal-connect", {});
    const count = (text: string | undefined): number =>
      Number(/part 1 of (\d+)/.exec(text ?? "")?.[1]);

    expect(count(large.content[0]?.text)).toBeLessThan(
      count(small.content[0]?.text),
    );
    expect(large.content[0]?.text.length).toBeLessThanOrEqual(
      PART_MAX_CHARS * 2 + 40,
    );
  });

  it("keeps page away from the inner call", async () => {
    const inner = vi.fn(fakeInnerCall(connectResult(6)));

    await withPagedConnect(inner, () => PART_MAX_CHARS)("ppal-connect", {
      page: 2,
    });

    expect(inner).toHaveBeenCalledWith("ppal-connect", {}, undefined);
  });
});

describe("splitIntoParts", () => {
  it("breaks between paragraphs when a section is too long", () => {
    const text = `## Long\n\n${"a".repeat(60)}\n\n${"b".repeat(60)}`;
    const parts = splitIntoParts(text, 80);

    expect(parts).toStrictEqual([
      `## Long\n\n${"a".repeat(60)}`,
      "b".repeat(60),
    ]);
  });

  it("breaks between lines, then mid-line, when nothing else fits", () => {
    expect(
      splitIntoParts(`${"a".repeat(50)}\n${"b".repeat(50)}`, 60),
    ).toStrictEqual(["a".repeat(50), "b".repeat(50)]);
    expect(splitIntoParts("c".repeat(150), 60)).toStrictEqual([
      "c".repeat(60),
      "c".repeat(60),
      "c".repeat(30),
    ]);
  });

  it("drops a last part that is only whitespace", () => {
    expect(splitIntoParts(`${"a".repeat(60)}\n`, 60)).toStrictEqual([
      "a".repeat(60),
    ]);
  });
});
