// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Multi-turn tests for the agent-CLI session, run against every transport.
 *
 * The whole premise of these transports is that the CLI owns the conversation
 * and we replay its session id to continue — so the id has to survive turn 1
 * and reach turn 2's argv. Nothing else in the eval suite would notice if it
 * didn't: a session that silently restarts each turn still produces plausible
 * output and still scores.
 */

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";
import { type McpConnection } from "#evals/chat/mcp.ts";
import { setQuietMode } from "#evals/scenarios/helpers/quiet-mode.ts";
import { CLAUDE_CODE_TRANSPORT } from "../transports/claude-code/claude-code-protocol.ts";
import { CODEX_CLI_TRANSPORT } from "../transports/codex/codex-cli-protocol.ts";
import { createAgentCliSession } from "../agent-cli-session.ts";
import { StoppedTurnError } from "../agent-cli-step-budget.ts";
import { type AgentCliTransport } from "../agent-cli-transport.ts";
import {
  claudeTurnStdout,
  codexTurnStdout,
  FIXTURE_BIN,
  FIXTURE_REASONING,
  type FixtureInvocation,
  makeFixtureDir,
  readInvocations,
} from "./agent-cli-test-helpers.ts";

// The session opens its own MCP client for state assertions; these tests only
// care about the subprocess, so stand it in rather than needing a live server.
const { connectMcpMock, closeMock } = vi.hoisted(() => {
  const close = vi.fn(async () => {});

  return {
    closeMock: close,
    connectMcpMock: vi.fn(async () => ({ client: { close }, transport: {} })),
  };
});

vi.mock(import("#evals/chat/mcp.ts"), () => ({
  connectMcp: connectMcpMock as unknown as (
    url?: string,
  ) => Promise<McpConnection>,
  createMcpTools: vi.fn(),
}));

const SESSION_ID = "session-abc";
const MCP_URL = "http://localhost:9999/mcp";
const INSTRUCTIONS = "You are Producer Pal.";

/** Milliseconds the stubbed clock advances over one spawn. */
const STUB_TURN_MS = 1000;

interface TransportCase {
  transport: AgentCliTransport;
  /** Canned stdout for one turn, in this CLI's event schema. */
  stdout: (sessionId: string, text: string) => string;
  /** The argv token that marks a resumed turn. */
  resumeToken: string;
  /** Tokens per second the fixture's turn should report. */
  outputTokensPerSecond: number;
  /** The finish reason the fixture's turn should report, if its CLI has one. */
  finishReason?: string;
  /** How a `high` thinking level shows up on this CLI's argv. */
  highEffortArgs: string;
  /** What the transport's `prepareArgs` adds to every call, if anything. */
  preparedArg?: RegExp;
}

const CASES: TransportCase[] = [
  {
    transport: CODEX_CLI_TRANSPORT,
    stdout: codexTurnStdout,
    resumeToken: "resume",
    // No duration reported, so the rate is 4 tokens over the stubbed wall clock.
    outputTokensPerSecond: 4,
    highEffortArgs: '-c model_reasoning_effort="high"',
    preparedArg: /^model_catalog_json=".*model-catalog\.json"$/,
  },
  {
    transport: CLAUDE_CODE_TRANSPORT,
    stdout: claudeTurnStdout,
    resumeToken: "--resume",
    // duration_api_ms beats the wall clock: 4 tokens over the fixture's 2s.
    outputTokensPerSecond: 2,
    finishReason: "end_turn",
    highEffortArgs: "--effort high",
  },
];

describe.each(CASES)(
  "createAgentCliSession — $transport.provider",
  ({
    transport,
    stdout,
    resumeToken,
    outputTokensPerSecond,
    finishReason,
    highEffortArgs,
    preparedArg,
  }) => {
    let fixture: Awaited<ReturnType<typeof makeFixtureDir>>;
    let nowSpy: MockInstance<() => number>;

    beforeEach(async () => {
      setQuietMode(true);
      fixture = await makeFixtureDir();
      vi.stubEnv(transport.binEnvVar, FIXTURE_BIN);
      vi.stubEnv("PPAL_FIXTURE_RECORD", fixture.recordFile);
      vi.stubEnv("PPAL_FIXTURE_STDOUT", stdout(SESSION_ID, "Connected."));
      // Keep the Codex rollout check off the real ~/.codex.
      vi.stubEnv("CODEX_HOME", fixture.dir);
      // A real spawn takes an unpredictable amount of time, and the wall-clock
      // fallback would then produce an unassertable rate.
      let elapsed = 0;

      nowSpy = vi
        .spyOn(performance, "now")
        .mockImplementation(() => (elapsed += STUB_TURN_MS));
    });

    afterEach(async () => {
      setQuietMode(false);
      nowSpy.mockRestore();
      vi.unstubAllEnvs();
      await fixture.cleanup();
    });

    /**
     * Open a session pointed at the fixture binary.
     *
     * @returns The session under test
     */
    async function openSession(
      usage = false,
      thinking?: string,
      sampleAudio?: boolean,
    ): ReturnType<typeof createAgentCliSession> {
      return await createAgentCliSession(transport, {
        instructions: INSTRUCTIONS,
        mcpUrl: MCP_URL,
        model: transport.judgeModel,
        usage,
        ...(thinking != null ? { thinking } : {}),
        ...(sampleAudio != null ? { sampleAudio } : {}),
      });
    }

    it("sends no effort unless a thinking level was set", async () => {
      const session = await openSession();

      try {
        await session.sendMessage("Connect to Ableton Live", 1);
      } finally {
        await session.close();
      }

      const argv = readInvocations(fixture.recordFile)[0]?.argv.join(" ");

      expect(argv).not.toContain("effort");
    });

    it("sends the effort on every turn, resumed ones included", async () => {
      const session = await openSession(false, "high");

      try {
        await session.sendMessage("Connect to Ableton Live", 1);
        await session.sendMessage("Make a kick pattern", 2);
      } finally {
        await session.close();
      }

      const invocations = readInvocations(fixture.recordFile);

      expect(invocations).toHaveLength(2);

      for (const { argv } of invocations) {
        expect(argv.join(" ")).toContain(highEffortArgs);
      }
    });

    it("adds the transport's prepared args to every turn", async () => {
      const session = await openSession();

      try {
        await session.sendMessage("Connect to Ableton Live", 1);
        await session.sendMessage("Make a kick pattern", 2);
      } finally {
        await session.close();
      }

      for (const { argv } of readInvocations(fixture.recordFile)) {
        const prepared = argv.filter((arg) => preparedArg?.test(arg) === true);

        expect(prepared).toHaveLength(preparedArg == null ? 0 : 1);
      }
    });

    it.each([undefined, true])(
      "sends the sample-audio header on every turn (sampleAudio: %s)",
      async (sampleAudio) => {
        const session = await openSession(false, undefined, sampleAudio);

        try {
          await session.sendMessage("Connect to Ableton Live", 1);
          await session.sendMessage("Listen to the clip", 2);
        } finally {
          await session.close();
        }

        const value = sampleAudio === true ? "true" : "false";

        for (const { argv } of readInvocations(fixture.recordFile)) {
          expect(argv.join(" ")).toMatch(
            new RegExp(`x-producer-pal-sample-audio"[ :=]+"${value}"`),
          );
        }
      },
    );

    it("refuses a level the CLI can't express", async () => {
      await expect(openSession(false, "off")).rejects.toThrow(
        /can't run at thinking level "off"/,
      );
    });

    it("parses a turn into the shared result shape", async () => {
      const session = await openSession();

      try {
        const result = await session.sendMessage("Connect to Ableton Live", 1);

        expect(result.text).toBe("Connected.");
        expect(result.toolCalls).toStrictEqual([
          {
            name: "ppal-connect",
            args: {},
            result: "connected",
            isError: false,
          },
        ]);
        expect(result.stepUsages).toStrictEqual([
          { inputTokens: 10, outputTokens: 4 },
        ]);
        expect(result.stepTimings).toStrictEqual([{ outputTokensPerSecond }]);
      } finally {
        await session.close();
      }
    });

    it("throws a turn the step budget stopped, with the calls it made", async () => {
      // 26 turns' worth of calls, then a hang: past the default budget of 25.
      vi.stubEnv("PPAL_FIXTURE_MODE", "hang");
      vi.stubEnv(
        "PPAL_FIXTURE_STDOUT",
        Array.from({ length: 26 }, () => stdout(SESSION_ID, "Again.")).join(""),
      );
      const session = await openSession();

      try {
        const error: unknown = await session
          .sendMessage("Connect to Ableton Live", 1)
          .catch((thrown: unknown) => thrown);

        expect(error).toBeInstanceOf(StoppedTurnError);
        expect((error as StoppedTurnError).message).toContain("step budget");
        expect((error as StoppedTurnError).turn.toolCalls[0]).toStrictEqual({
          name: "ppal-connect",
          args: {},
          result: "connected",
          isError: false,
        });
      } finally {
        await session.close();
      }
    }, 15_000);

    it("returns the turn's reasoning text and finish reason when its CLI has them", async () => {
      const session = await openSession();

      try {
        const result = await session.sendMessage("Connect to Ableton Live", 1);

        expect(result.reasoningText).toBe(FIXTURE_REASONING);
        expect(result.finishReason).toBe(finishReason);
        // Unset rather than undefined, so the JSON carries no key at all.
        expect("finishReason" in result).toBe(finishReason != null);
      } finally {
        await session.close();
      }
    });

    it("prints the rate on the usage line", async () => {
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      const session = await openSession(true);
      let logged: string;

      try {
        await session.sendMessage("Connect to Ableton Live", 1);
        // mockRestore clears the recorded calls, so read them first.
        logged = log.mock.calls.map((call) => String(call[0])).join("\n");
      } finally {
        await session.close();
        log.mockRestore();
      }

      expect(logged).toContain(`${outputTokensPerSecond} tok/s`);
      // These CLIs stream one turn-level figure, with no first-chunk time.
      expect(logged).not.toContain("to first token");
    });

    it("carries the CLI's session id from the first turn into the second", async () => {
      const session = await openSession();
      let invocations: FixtureInvocation[];

      try {
        await session.sendMessage("Connect to Ableton Live", 1);
        await session.sendMessage("Make a kick pattern", 2);
        invocations = readInvocations(fixture.recordFile);
      } finally {
        await session.close();
      }

      const [first, second] = invocations;

      expect(invocations).toHaveLength(2);
      expect(first?.stdin).toBe("Connect to Ableton Live");
      expect(first?.argv).not.toContain(SESSION_ID);

      expect(second?.stdin).toBe("Make a kick pattern");
      expect(second?.argv).toContain(resumeToken);
      expect(second?.argv).toContain(SESSION_ID);
    });

    it("runs in a private session dir holding the instructions, and cleans it up", async () => {
      const session = await openSession();
      let cwd: string;

      try {
        await session.sendMessage("Connect to Ableton Live", 1);
        cwd = readInvocations(fixture.recordFile)[0]?.cwd ?? "";

        expect(readFileSync(join(cwd, "instructions.md"), "utf8")).toBe(
          INSTRUCTIONS,
        );
        // The session's MCP URL reaches the CLI, not just our own MCP client.
        expect(
          readInvocations(fixture.recordFile)[0]?.argv.join(" "),
        ).toContain(MCP_URL);
      } finally {
        await session.close();
      }

      expect(existsSync(cwd)).toBe(false);
      expect(closeMock).toHaveBeenCalled();
    });

    it("reports its session for saving once a turn has run", async () => {
      const session = await openSession();

      try {
        expect(session.agentSession?.()).toBeUndefined();
        await session.sendMessage("Connect to Ableton Live", 1);

        const saved = session.agentSession?.();

        expect(saved?.sessionId).toBe(SESSION_ID);
        // The CLI sees the temp folder's real path (/private/var on macOS).
        expect(realpathSync(saved?.sessionDir ?? "")).toBe(
          readInvocations(fixture.recordFile)[0]?.cwd,
        );
      } finally {
        await session.close();
      }
    });

    it("resumes a saved session in its own folder, recreated and then removed", async () => {
      const sessionDir = join(fixture.dir, "gone", "session");
      const session = await createAgentCliSession(transport, {
        mcpUrl: MCP_URL,
        resume: { sessionId: "saved-id", sessionDir },
      });

      try {
        await session.sendMessage("How did you do it?", 1);
      } finally {
        await session.close();
      }

      const [first] = readInvocations(fixture.recordFile);

      expect(first?.argv).toContain(resumeToken);
      expect(first?.argv).toContain("saved-id");
      expect(first?.cwd).toBe(sessionDir);
      expect(existsSync(join(fixture.dir, "gone"))).toBe(false);
    });

    it("leaves a resumed session's folder that was already there", async () => {
      const sessionDir = join(fixture.dir, "kept");

      await mkdir(sessionDir);
      const session = await createAgentCliSession(transport, {
        mcpUrl: MCP_URL,
        resume: { sessionId: "saved-id", sessionDir },
      });

      await session.close();

      expect(existsSync(sessionDir)).toBe(true);
    });
  },
);

describe("createAgentCliSession — codex rollout check", () => {
  let fixture: Awaited<ReturnType<typeof makeFixtureDir>>;

  beforeEach(async () => {
    setQuietMode(true);
    fixture = await makeFixtureDir();
    vi.stubEnv(CODEX_CLI_TRANSPORT.binEnvVar, FIXTURE_BIN);
    vi.stubEnv("PPAL_FIXTURE_RECORD", fixture.recordFile);
    vi.stubEnv("PPAL_FIXTURE_STDOUT", codexTurnStdout(SESSION_ID, "Hi."));
    vi.stubEnv("CODEX_HOME", fixture.dir);
  });

  afterEach(async () => {
    setQuietMode(false);
    vi.unstubAllEnvs();
    await fixture.cleanup();
  });

  it("fails the turn when the model only read part of the connect result", async () => {
    const day = join(fixture.dir, "sessions", "2026", "12", "12");

    await mkdir(day, { recursive: true });
    await writeFile(
      join(day, `rollout-2026-12-12T16-40-14-${SESSION_ID}.jsonl`),
      [
        {
          payload: {
            type: "custom_tool_call",
            input: "tools.mcp__producer_pal__ppal_connect({})",
          },
        },
        {
          payload: {
            type: "custom_tool_call_output",
            output: "Warning: truncated output (original token count: 17454)",
          },
        },
      ]
        .map((line) => JSON.stringify(line))
        .join("\n"),
    );

    const session = await createAgentCliSession(CODEX_CLI_TRANSPORT, {
      instructions: INSTRUCTIONS,
      mcpUrl: MCP_URL,
    });

    try {
      await expect(
        session.sendMessage("Connect to Ableton Live", 1),
      ).rejects.toThrow(/codex CLI error: .*cut the ppal-connect result/);
    } finally {
      await session.close();
    }
  });
});
