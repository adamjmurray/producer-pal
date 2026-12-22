// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { type McpResponse } from "#src/mcp-server/max-api-adapter.ts";
import { fakeInnerCall } from "#src/mcp-server/tests/config-dir-test-helpers.ts";
import { SKILLS_HEADER } from "#src/skills/drivers.ts";
import { CODEX_PART_LIMITS } from "./codex-call.ts";
import {
  CONTINUES,
  type PartLimits,
  VIBE_PART_LIMITS,
  clientSize,
  isPagedConnectClient,
  splitBlock,
  splitIntoParts,
  withPagedConnect,
} from "./paged-connect.ts";

const SKILLS_MAX = VIBE_PART_LIMITS.skills;

const OVERVIEW = "{connected:true}";
const NEXT_STEP = "Report the connection status.";

/**
 * A connect-shaped result: overview, Skills made of sections, context, next step.
 * @param sections - How many 5,000-character Skills sections
 * @param overview - The overview block
 * @returns A fresh McpResponse
 */
function connectResult(sections: number, overview = OVERVIEW): McpResponse {
  const skills = Array.from(
    { length: sections },
    (_, i) => `## Section ${i + 1}\n\n${"x".repeat(5000)}`,
  ).join("\n\n");

  return {
    content: [
      { type: "text", text: overview },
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
    paged ? VIBE_PART_LIMITS : undefined,
  )(tool, args);

  return result.content.map((c) => c.text);
}

/**
 * The JSON size of every part of a result, as served one call at a time.
 * @param content - The whole result's blocks
 * @param limits - How much a part carries
 * @returns Each part's `JSON.stringify(result)` size, in UTF-8 bytes
 */
async function partBytes(
  content: McpResponse["content"],
  limits: PartLimits,
): Promise<number[]> {
  const sizes: number[] = [];
  let count = 1;

  for (let page = 1; page <= count; page++) {
    const result = await withPagedConnect(
      fakeInnerCall({ content: structuredClone(content) }),
      () => limits,
    )("ppal-connect", { page });

    count = Number(
      /part \d+ of (\d+)/.exec(result.content[0]?.text ?? "")?.[1],
    );
    sizes.push(Buffer.byteLength(JSON.stringify(result)));
  }

  return sizes;
}

const CLIENT_CUTS = [
  { client: "Vibe", limits: VIBE_PART_LIMITS, cut: 16_000 },
  { client: "Codex", limits: CODEX_PART_LIMITS, cut: 40_000 },
];

describe("isPagedConnectClient", () => {
  it("knows Mistral Vibe by its User-Agent", () => {
    expect(isPagedConnectClient("MistralAI-VibeCLI/3.2.3", undefined)).toBe(
      true,
    );
  });

  it("knows Mistral Vibe by the client name a portal forwards", () => {
    expect(isPagedConnectClient("node", "mistral-vibe")).toBe(true);
  });

  it("knows the Mistral Vibe desktop app, direct and through a portal", () => {
    expect(
      isPagedConnectClient("MistralAI-VibeDesktop/1.13.0", undefined),
    ).toBe(true);
    expect(isPagedConnectClient("node", "vibe_desktop")).toBe(true);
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

      expect(part?.length).toBeLessThanOrEqual(SKILLS_MAX + 40);
      sections.push(...(part?.match(/## Section \d+/g) ?? []));
    }

    expect(sections).toHaveLength(6);
    expect(whole.content[1]?.text).toContain(sections[5]);
  });

  it("gives the overview and next step a part of their own when they don't fit with the end of the Skills", async () => {
    const overview = `{tracks:[${'{path:"t0",name:"Bass"},'.repeat(300)}]}`;
    const before = await run(connectResult(6, overview), { args: { page: 3 } });
    const last = await run(connectResult(6, overview), { args: { page: 99 } });

    expect(before[0]).toContain("(Connecting: part 3 of 4)");
    expect(before.at(-1)).toContain('call ppal-connect with {"page": 4}');
    expect(before.join("")).not.toContain("{tracks:");
    expect(last).toStrictEqual([
      `(Connecting: part 4 of 4)\n\n${overview}`,
      NEXT_STEP,
    ]);
  });

  it("splits an overview too long for one part between entries, saying it continues", async () => {
    const overview = `{tracks:[${Array.from(
      { length: 600 },
      (_, i) => `{path:"t${i}",name:"Track ${i}"}`,
    ).join(",")}]}`;
    const parts: string[][] = [];

    for (let page = 1; page <= 3; page++) {
      parts.push(await run(connectResult(1, overview), { args: { page } }));
    }

    const texts = parts
      .flat()
      .map((t) => t.replace(/^\(Connecting: part \d+ of 3\)\n\n/, ""));

    for (const part of parts) {
      expect(clientSize(part.join(""))).toBeLessThanOrEqual(
        VIBE_PART_LIMITS.fit + 200,
      );
    }

    expect(parts[1]?.[0]).toMatch(/^\(Connecting: part 2 of 3\)\n\n\{tracks:/);
    expect(parts[1]?.at(-2)).toBe(CONTINUES);
    expect(
      texts
        .filter((t) => !t.startsWith("Connecting:") && t !== CONTINUES)
        .join(""),
    ).toContain(overview);
    expect(texts.at(-1)).toBe(NEXT_STEP);
  });

  it("returns a result under the client's cut whole, though its Skills run past a part", async () => {
    const skills = Array.from(
      { length: 3 },
      (_, i) => `## Section ${i + 1}\n\n${"x".repeat(4300)}`,
    ).join("\n\n");
    const response: McpResponse = {
      content: [
        { type: "text", text: OVERVIEW },
        { type: "text", text: `${SKILLS_HEADER}\n\n${skills}` },
        { type: "text", text: NEXT_STEP },
      ],
    };

    expect(skills.length).toBeGreaterThan(SKILLS_MAX);
    expect(await run(response)).toStrictEqual(
      response.content.map((c) => c.text),
    );
  });

  it.each(CLIENT_CUTS)(
    "keeps every $client part under its cut with many small blocks",
    async ({ limits, cut }) => {
      const warnings = Array.from({ length: 200 }, (_, i) => ({
        type: "text" as const,
        text: `WARNING: ${i} ${"w".repeat(220)}`,
      }));
      const { content } = connectResult(12);
      const sizes = await partBytes([...warnings, ...content], limits);

      expect(sizes.length).toBeGreaterThan(1);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(cut);
    },
  );

  it.each(CLIENT_CUTS)(
    "keeps every $client part under its cut with an escape-heavy context",
    async ({ limits, cut }) => {
      const { content } = connectResult(2);

      content.splice(-1, 0, {
        type: "text",
        text: '"'.repeat(limits.skills),
      });

      const sizes = await partBytes(content, limits);

      expect(sizes.length).toBeGreaterThan(1);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(cut);
    },
  );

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
      () => VIBE_PART_LIMITS,
    )("ppal-connect", {});
    const large = await withPagedConnect(
      fakeInnerCall(connectResult(6)),
      () => ({ skills: SKILLS_MAX * 2, fit: 30_000 }),
    )("ppal-connect", {});
    const count = (text: string | undefined): number =>
      Number(/part 1 of (\d+)/.exec(text ?? "")?.[1]);

    expect(count(large.content[0]?.text)).toBeLessThan(
      count(small.content[0]?.text),
    );
    expect(large.content[0]?.text.length).toBeLessThanOrEqual(
      SKILLS_MAX * 2 + 40,
    );
  });

  it("keeps page away from the inner call", async () => {
    const inner = vi.fn(fakeInnerCall(connectResult(6)));

    await withPagedConnect(inner, () => VIBE_PART_LIMITS)("ppal-connect", {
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

  it("gives no parts for empty text", () => {
    expect(splitIntoParts("", 60)).toStrictEqual([]);
  });

  it("drops a last part that is only whitespace", () => {
    expect(splitIntoParts(`${"a".repeat(60)}\n`, 60)).toStrictEqual([
      "a".repeat(60),
    ]);
  });
});

describe("splitBlock", () => {
  it("counts JSON escaping and UTF-8 bytes, never cutting inside a character", () => {
    expect(splitBlock('"'.repeat(50), 60)).toStrictEqual([
      '"'.repeat(30),
      '"'.repeat(20),
    ]);
    expect(splitBlock("😀".repeat(20), 30)).toStrictEqual([
      "😀".repeat(7),
      "😀".repeat(7),
      "😀".repeat(6),
    ]);
  });

  it("breaks after an entry, then after a comma, in a line too long", () => {
    expect(splitBlock(`{a:1},{b:2,c:${"3".repeat(10)}}`, 10)).toStrictEqual([
      "{a:1},",
      "{b:2,",
      `c:${"3".repeat(8)}`,
      "33}",
    ]);
  });

  it("keeps every character, spaces at a cut included", () => {
    const text = `{name:"${"x ".repeat(3000)}"}`;

    expect(splitBlock(text, 1000).join("")).toBe(text);
  });
});
