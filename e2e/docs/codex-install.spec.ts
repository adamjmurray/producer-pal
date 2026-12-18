// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Codex (OpenAI)
// SPDX-License-Identifier: MIT

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { expect, test } from "@playwright/test";
import { readZip } from "#src/test/fixtures/read-zip.ts";
import pkg from "../../package.json" with { type: "json" };
import { codexPluginSchema } from "./codex-plugin-test-helpers.ts";

const marketplace = "local-test";
const pluginId = `${pkg.name}@${marketplace}`;

test("Codex installs the download and registers its MCP server", async ({
  request,
}, testInfo) => {
  const root = testInfo.outputPath("codex-install");
  const home = join(root, "home");
  const catalog = join(root, "catalog");
  const env = {
    PATH: process.env.PATH,
    HOME: home,
    USERPROFILE: home,
    CODEX_HOME: join(home, ".codex"),
    TMPDIR: join(root, "runtime"),
  };
  const cache = join(
    env.CODEX_HOME,
    "plugins/cache",
    marketplace,
    pkg.name,
    pkg.version,
  );

  function codex(...args: string[]): string {
    const result = spawnSync("codex", args, {
      cwd: home,
      env,
      encoding: "utf8",
      timeout: 10_000,
    });

    const error: NodeJS.ErrnoException | undefined = result.error;

    test.skip(
      !process.env.CI && error?.code === "ENOENT",
      "Codex CLI is not installed",
    );
    expect(result.status, error?.message ?? result.stderr).toBe(0);

    return result.stdout;
  }

  function plugins(): unknown {
    return JSON.parse(
      codex(
        "plugin",
        "list",
        "--marketplace",
        marketplace,
        "--available",
        "--json",
      ),
    );
  }

  function servers(): unknown {
    return JSON.parse(codex("mcp", "list", "--json"));
  }

  try {
    mkdirSync(env.CODEX_HOME, { recursive: true });
    mkdirSync(env.TMPDIR, { recursive: true });
    const response = await request.get("/downloads/producer-pal-codex.zip");

    expect(response.status()).toBe(200);
    const files = new Map(
      [...readZip(await response.body())].filter(
        ([name]) => !name.endsWith("/"),
      ),
    );

    createMarketplace(catalog, files);
    codex("plugin", "marketplace", "add", catalog);
    expect(plugins()).toMatchObject({
      installed: [],
      available: [
        {
          pluginId,
          version: pkg.version,
          installPolicy: "AVAILABLE",
          authPolicy: "ON_INSTALL",
          source: { source: "local", path: join(catalog, "plugins", pkg.name) },
        },
      ],
    });
    expect(servers()).toEqual([]);

    codex("plugin", "add", pluginId);
    expect(plugins()).toMatchObject({
      installed: [{ pluginId, version: pkg.version, enabled: true }],
    });
    expect(servers()).toMatchObject([
      {
        name: pkg.name,
        enabled: true,
        transport: {
          type: "stdio",
          command: "npx",
          args: ["-y", "producer-pal@latest"],
        },
      },
    ]);

    // The CLI can register a server even when the listing metadata is incomplete.
    const installed = new Map<string, Buffer>();

    for (const name of files.keys()) {
      installed.set(name, readFileSync(join(cache, name)));
    }

    expect(installed).toEqual(files);
    const errors = codexPluginSchema(installed);

    expect.soft(errors, errors.join("\n")).toEqual([]);
    codex("plugin", "remove", pluginId);
    expect(existsSync(cache)).toBe(false);
    expect(plugins()).toMatchObject({ installed: [] });
    expect(servers()).toEqual([]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function createMarketplace(catalog: string, files: Map<string, Buffer>): void {
  const source = `./plugins/${pkg.name}`;
  const plugin = join(catalog, source);

  for (const [name, content] of files) {
    const path = resolve(plugin, name);

    expect(path.startsWith(plugin + sep)).toBe(true);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }

  const index = join(catalog, ".agents/plugins/marketplace.json");
  const entry = {
    name: pkg.name,
    source: { source: "local", path: source },
    policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
    // The marketplace has its own category, separate from the ZIP manifest.
    category: "Creativity",
  };

  mkdirSync(dirname(index), { recursive: true });
  writeFileSync(index, JSON.stringify({ name: marketplace, plugins: [entry] }));
}
