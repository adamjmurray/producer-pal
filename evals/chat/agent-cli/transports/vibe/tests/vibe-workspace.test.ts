// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { VIBE_TRANSPORT } from "../vibe-protocol.ts";
import { prepareVibeWorkspace, vibeConfig } from "../vibe-workspace.ts";

const MCP_URL = "http://localhost:3350/mcp";

describe("vibeConfig", () => {
  it("adds our MCP server for a session", () => {
    expect(vibeConfig(MCP_URL)).toBe(
      [
        "include_project_context = false",
        "enable_subagents = false",
        "",
        "[[mcp_servers]]",
        'name = "producer-pal-eval"',
        'transport = "streamable-http"',
        'url = "http://localhost:3350/mcp"',
        'headers = { "x-producer-pal-sample-audio" = "false" }',
        "",
      ].join("\n"),
    );
  });

  it("turns sample audio on when asked", () => {
    expect(vibeConfig(MCP_URL, true)).toContain(
      'headers = { "x-producer-pal-sample-audio" = "true" }',
    );
  });

  it("has no MCP server for a judge", () => {
    expect(vibeConfig()).toBe(
      "include_project_context = false\nenable_subagents = false\n",
    );
  });
});

describe("prepareVibeWorkspace", () => {
  let dir: string | undefined;

  afterEach(async () => {
    if (dir != null) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  /**
   * Prepare a fresh working directory.
   *
   * @param mcpUrl - The MCP URL, for a session
   * @returns The arguments and the config written
   */
  async function prepare(
    mcpUrl?: string,
  ): Promise<{ args: string[]; config: string; exportDir: string }> {
    dir = await mkdtemp(join(tmpdir(), "vibe-workspace-test-"));

    const args = await prepareVibeWorkspace(VIBE_TRANSPORT, dir, {
      instructions: "Be helpful.",
      ...(mcpUrl != null ? { mcpUrl } : {}),
    });

    return {
      args,
      config: await readFile(join(dir, ".vibe", "config.toml"), "utf8"),
      exportDir: join(dir, "export"),
    };
  }

  // evals/** is excluded from coverage, so this is the only guard on the filter.
  it("lets a session run only our server's tools", async () => {
    const { args, config, exportDir } = await prepare(MCP_URL);

    expect(args).toStrictEqual([
      "--trust",
      "--enabled-tools",
      "producer_pal_eval_*",
      "--output-dir",
      exportDir,
    ]);
    expect(config).toBe(vibeConfig(MCP_URL));
  });

  it("lets a judge run no tools", async () => {
    const { args, config } = await prepare();

    expect(args[args.indexOf("--enabled-tools") + 1]).toBe("no-tools");
    expect(config).toBe(vibeConfig());
  });
});
