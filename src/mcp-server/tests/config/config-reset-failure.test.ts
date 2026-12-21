// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Resetting the system prompt or a skill deletes its file. A file that can't
// be deleted (locked, read-only) must make the reset fail, not answer as if it
// worked while the custom text still applies.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  deleteSkillOverride,
  writeSkillOverride,
} from "#src/mcp-server/helpers/skill-overrides-store.ts";
import {
  deleteSystemPrompt,
  writeSystemPrompt,
} from "#src/mcp-server/helpers/system-prompt-store.ts";
import { registerSystemPromptRoutes } from "#src/mcp-server/routes/config/system-prompt-route.ts";
import { registerSkillOverridesRoutes } from "#src/mcp-server/routes/skill-overrides-route.ts";
import {
  type MarkdownRouteServer,
  errorOf,
  failDeleteAt,
  putJson,
  startMarkdownRouteServer,
  useTempConfigDir,
} from "../config-dir-test-helpers.ts";

vi.mock(import("#src/mcp-server/node-for-max-logger.ts"), () => ({
  nodeLog: vi.fn(),
  nodeInfo: vi.fn(),
  nodeWarn: vi.fn(),
  nodeError: vi.fn(),
}));

vi.mock(import("node:fs"), async (importOriginal) => {
  const { withFsFaults } = await import("../config-dir-test-helpers.ts");

  return withFsFaults(await importOriginal());
});

const getDir = useTempConfigDir();
const promptPath = (): string => join(getDir(), "system-prompt.md");
const skillPath = (): string => join(getDir(), "skills", "library.md");

const PROMPT_ERROR =
  /Couldn't reset the system prompt: its file is still on disk/;
const SKILL_ERROR = /Couldn't reset skill "library": its file is still on disk/;

describe("the stores when the file can't be deleted", () => {
  it("deleteSystemPrompt throws and keeps the file", () => {
    writeSystemPrompt("mine");
    failDeleteAt(promptPath());

    expect(() => deleteSystemPrompt()).toThrow(PROMPT_ERROR);
    expect(existsSync(promptPath())).toBe(true);
  });

  it("writeSystemPrompt with blank content throws too", () => {
    writeSystemPrompt("mine");
    failDeleteAt(promptPath());

    expect(() => writeSystemPrompt("  ")).toThrow(PROMPT_ERROR);
  });

  it("deleteSkillOverride throws and keeps the file", () => {
    writeSkillOverride("library", { content: "mine" });
    failDeleteAt(skillPath());

    expect(() => deleteSkillOverride("library")).toThrow(SKILL_ERROR);
    expect(existsSync(skillPath())).toBe(true);
  });

  it("switching a bodiless skill back on throws too", () => {
    writeSkillOverride("library", { enabled: false });
    failDeleteAt(skillPath());

    expect(() => writeSkillOverride("library", { enabled: true })).toThrow(
      SKILL_ERROR,
    );
  });
});

describe("the routes when the file can't be deleted", () => {
  let server: MarkdownRouteServer;

  beforeAll(async () => {
    server = await startMarkdownRouteServer((app) => {
      registerSystemPromptRoutes(app);
      registerSkillOverridesRoutes(app);
    });
  });

  afterAll(async () => {
    await server.close();
  });

  it("PUT /system-prompt with blank content answers 500 with the reason", async () => {
    writeSystemPrompt("mine");
    failDeleteAt(promptPath());

    const res = await putJson(`${server.baseUrl}/system-prompt`, {
      content: "",
    });

    expect(res.status).toBe(500);
    expect(await errorOf(res)).toMatch(PROMPT_ERROR);
  });

  it("DELETE /skill-overrides/:slot answers 500 with the reason", async () => {
    writeSkillOverride("library", { content: "mine" });
    failDeleteAt(skillPath());

    const res = await fetch(`${server.baseUrl}/skill-overrides/library`, {
      method: "DELETE",
    });

    expect(res.status).toBe(500);
    expect(await errorOf(res)).toMatch(SKILL_ERROR);
  });

  it("PUT /skill-overrides/:slot answers 500 with the reason", async () => {
    writeSkillOverride("library", { enabled: false });
    failDeleteAt(skillPath());

    const res = await putJson(`${server.baseUrl}/skill-overrides/library`, {
      enabled: true,
    });

    expect(res.status).toBe(500);
    expect(await errorOf(res)).toMatch(SKILL_ERROR);
  });
});
