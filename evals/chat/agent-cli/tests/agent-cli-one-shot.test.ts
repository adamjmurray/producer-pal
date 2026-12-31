// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runAgentCliOneShot } from "../agent-cli-one-shot.ts";
import { CLAUDE_CODE_TRANSPORT } from "../transports/claude-code/claude-code-protocol.ts";
import {
  claudeTurnStdout,
  FIXTURE_BIN,
  makeFixtureDir,
  readInvocations,
} from "./agent-cli-test-helpers.ts";

describe("runAgentCliOneShot", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns the reply from a run with no tools, and cleans up", async () => {
    const { recordFile, cleanup } = await makeFixtureDir();

    vi.stubEnv(CLAUDE_CODE_TRANSPORT.binEnvVar, FIXTURE_BIN);
    vi.stubEnv("PPAL_FIXTURE_STDOUT", claudeTurnStdout("s1", " Hallo \n"));
    vi.stubEnv("PPAL_FIXTURE_RECORD", recordFile);

    try {
      const reply = await runAgentCliOneShot(CLAUDE_CODE_TRANSPORT, {
        prompt: "Translate: hello",
        instructions: "You translate.",
        model: "opus",
      });
      const [invocation] = readInvocations(recordFile);
      const { argv = [], stdin, cwd = "" } = invocation ?? {};

      expect(reply).toBe("Hallo");
      expect(stdin).toBe("Translate: hello");
      expect(argv[argv.indexOf("--tools") + 1]).toBe("");
      expect(argv[argv.indexOf("--system-prompt") + 1]).toBe("You translate.");
      expect(existsSync(cwd)).toBe(false);
    } finally {
      await cleanup();
    }
  });
});
