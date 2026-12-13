// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FIXTURE_BIN } from "../agent-cli/tests/agent-cli-test-helpers.ts";
import { CODEX_CLI_TRANSPORT } from "./codex-cli-protocol.ts";
import {
  codexModelCatalogArgs,
  withoutExtraTools,
} from "./codex-model-catalog.ts";

describe("withoutExtraTools", () => {
  it("turns off every model's experimental and sub-agent tools", () => {
    const raw = JSON.stringify({
      models: [
        {
          slug: "gpt-6-luna",
          experimental_supported_tools: ["send_user_message_async", "clock"],
          multi_agent_version: "v2",
          context_window: 400_000,
        },
        { slug: "gpt-6.2-sol", multi_agent_version: "v1" },
      ],
    });

    expect(JSON.parse(withoutExtraTools(raw))).toStrictEqual({
      models: [
        {
          slug: "gpt-6-luna",
          experimental_supported_tools: [],
          multi_agent_version: null,
          context_window: 400_000,
        },
        {
          slug: "gpt-6.2-sol",
          experimental_supported_tools: [],
          multi_agent_version: null,
        },
      ],
    });
  });

  it("refuses output that isn't a catalog", () => {
    expect(() => withoutExtraTools('{"error":"no"}')).toThrow(
      "printed no model catalog",
    );
  });
});

describe("codexModelCatalogArgs", () => {
  let dir: string | undefined;

  afterEach(async () => {
    vi.unstubAllEnvs();

    if (dir != null) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("writes the catalog into the working directory and loads it", async () => {
    vi.stubEnv(CODEX_CLI_TRANSPORT.binEnvVar, FIXTURE_BIN);
    dir = await mkdtemp(join(tmpdir(), "ppal-catalog-"));

    const args = await codexModelCatalogArgs(CODEX_CLI_TRANSPORT, dir);
    const file = join(dir, "model-catalog.json");

    expect(args).toStrictEqual([
      "-c",
      `model_catalog_json=${JSON.stringify(file)}`,
    ]);
    expect(JSON.parse(await readFile(file, "utf8"))).toStrictEqual({
      models: [],
    });
  });
});
