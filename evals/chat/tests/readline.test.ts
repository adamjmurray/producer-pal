// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { InteractiveMessageSource } from "../shared/message-source.ts";
import { question } from "../shared/readline.ts";

/**
 * A readline over in-memory streams.
 *
 * @returns The interface and its input stream
 */
function makeReadline(): {
  rl: ReturnType<typeof createInterface>;
  input: PassThrough;
} {
  const input = new PassThrough();
  const rl = createInterface({ input, output: new PassThrough() });

  return { rl, input };
}

describe("question", () => {
  it("answers with the line typed", async () => {
    const { rl, input } = makeReadline();
    const answer = question(rl, "> ");

    input.write("hi\n");

    await expect(answer).resolves.toBe("hi");
    rl.close();
  });

  it("answers null when readline closes mid-question (Ctrl-C at a terminal)", async () => {
    const { rl } = makeReadline();
    const answer = question(rl, "> ");

    rl.close();

    await expect(answer).resolves.toBeNull();
  });

  it("answers null when readline is already closed", async () => {
    const { rl } = makeReadline();

    rl.close();

    await expect(question(rl, "> ")).resolves.toBeNull();
  });
});

describe("InteractiveMessageSource", () => {
  it("ends the chat when readline closes", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    const { rl } = makeReadline();
    const next = new InteractiveMessageSource(rl).nextMessage(1);

    rl.close();

    await expect(next).resolves.toBeNull();
    vi.restoreAllMocks();
  });
});
