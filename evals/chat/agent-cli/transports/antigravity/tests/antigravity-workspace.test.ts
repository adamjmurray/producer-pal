// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ANTIGRAVITY_TRANSPORT } from "../antigravity-protocol.ts";
import {
  antigravityAgentFile,
  antigravitySettings,
  prepareAntigravityWorkspace,
} from "../antigravity-workspace.ts";

const MCP_URL = "http://localhost:3350/mcp";
// evals/** is excluded from coverage, so these are the only guard on the rules.
const BUILT_IN_DENIALS = [
  "command(*)",
  "write_file(*)",
  "read_url(*)",
  "execute_url(*)",
];

describe("antigravityAgentFile", () => {
  it("gives a session the instructions, one tool and our MCP server", () => {
    expect(
      antigravityAgentFile({ instructions: "Be helpful.", mcpUrl: MCP_URL }),
    ).toBe(
      [
        "---",
        "name: producer-pal-eval",
        "description: Producer Pal eval agent",
        "subagent: false",
        "tools: [view_file]",
        "mcpServers:",
        "  - name: producer-pal-eval",
        '    url: "http://localhost:3350/mcp"',
        "    headers:",
        '      "x-producer-pal-sample-audio": "false"',
        "---",
        "Be helpful.",
        "",
      ].join("\n"),
    );
  });

  it("turns sample audio on when asked", () => {
    expect(
      antigravityAgentFile({
        instructions: "Be helpful.",
        mcpUrl: MCP_URL,
        sampleAudio: true,
      }),
    ).toContain('"x-producer-pal-sample-audio": "true"');
  });

  it("gives a judge no tools and no MCP server", () => {
    const file = antigravityAgentFile({ instructions: "Grade it." });

    expect(file).toContain("tools: []");
    expect(file).not.toContain("mcpServers");
    expect(file).toContain("---\nGrade it.\n");
  });
});

describe("antigravitySettings", () => {
  it("trusts the directory and allows only our MCP server for a session", () => {
    expect(antigravitySettings("/tmp/x", true)).toStrictEqual({
      trustedWorkspaces: ["/tmp/x"],
      permissions: {
        allow: ["mcp(producer-pal-eval/*)"],
        deny: BUILT_IN_DENIALS,
      },
    });
  });

  it("denies everything for a judge", () => {
    expect(antigravitySettings("/tmp/x", false)).toStrictEqual({
      trustedWorkspaces: ["/tmp/x"],
      permissions: {
        deny: [...BUILT_IN_DENIALS, "read_file(*)", "mcp(*)"],
      },
    });
  });
});

describe("prepareAntigravityWorkspace", () => {
  let dir: string | undefined;

  afterEach(async () => {
    if (dir != null) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("writes both files and returns the arguments that select them", async () => {
    dir = await mkdtemp(join(tmpdir(), "antigravity-workspace-test-"));

    const args = await prepareAntigravityWorkspace(ANTIGRAVITY_TRANSPORT, dir, {
      instructions: "Be helpful.",
      mcpUrl: MCP_URL,
    });
    const settingsFile = join(dir, "settings.json");

    expect(args).toStrictEqual([
      "--agent",
      "producer-pal-eval",
      "--settings",
      settingsFile,
    ]);
    expect(
      await readFile(
        join(dir, ".agents", "agents", "producer-pal-eval.md"),
        "utf8",
      ),
    ).toBe(
      antigravityAgentFile({ instructions: "Be helpful.", mcpUrl: MCP_URL }),
    );
    expect(JSON.parse(await readFile(settingsFile, "utf8"))).toStrictEqual(
      antigravitySettings(dir, true),
    );
  });
});
