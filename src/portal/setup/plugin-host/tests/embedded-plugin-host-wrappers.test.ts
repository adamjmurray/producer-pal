// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { projectRoot } from "#src/test/helpers/meta-test-helpers.ts";
import { WRAPPER_NAMES } from "#src/tools/shared/device/helpers/params/hosted-plugin-reading.ts";
import { embedPluginHost } from "../../../../../config/rolldown-plugin-embed-plugin-host.mjs";
import { readPluginHostSource } from "../plugin-host-source.ts";
import { PLUGIN_HOST_WRAPPERS } from "../plugin-host-wrappers.ts";

const EMBEDDED_MODULE = join(
  projectRoot,
  "src/portal/setup/plugin-host/embedded-plugin-host-wrappers.ts",
);

const byName = (a: string, b: string): number => a.localeCompare(b);

/** @returns The .amxd files in the repo's companion device folders */
function repoDeviceFiles(): string[] {
  const dirs = new Set(PLUGIN_HOST_WRAPPERS.map(({ repoDir }) => repoDir));

  return [...dirs]
    .flatMap((dir) =>
      readdirSync(join(projectRoot, "max-for-live-device", dir)),
    )
    .filter((name) => name.endsWith(".amxd"))
    .toSorted(byName);
}

afterEach(() => {
  vi.resetModules();
});

describe("the companion device table", () => {
  it("names the devices Live's browser and the tools know", () => {
    expect(PLUGIN_HOST_WRAPPERS.map(({ name }) => name)).toStrictEqual([
      WRAPPER_NAMES.effect,
      WRAPPER_NAMES.instrument,
      "PPal MPE Adapter",
      "PPal Listener",
    ]);
    expect(PLUGIN_HOST_WRAPPERS.map(({ fileName }) => fileName)).toStrictEqual(
      PLUGIN_HOST_WRAPPERS.map(({ name }) => `${name}.amxd`),
    );
  });

  it("says how to build a device that is missing", () => {
    expect(() =>
      readPluginHostSource(join(projectRoot, "no-such-dir")),
    ).toThrow("run npm run plugin-host:build");
  });

  it("matches the files in the repo", () => {
    expect(
      Object.keys(readPluginHostSource(projectRoot)).toSorted(byName),
    ).toStrictEqual(repoDeviceFiles());
  });
});

describe("the embedded module", () => {
  it("reads the repo's devices", async () => {
    const { EMBEDDED_PLUGIN_HOST_WRAPPERS } =
      await import("../embedded-plugin-host-wrappers.ts");

    expect(EMBEDDED_PLUGIN_HOST_WRAPPERS).toStrictEqual(
      readPluginHostSource(projectRoot),
    );
  });
});

describe("the embed plugin", () => {
  /** @returns The map the plugin would embed with this environment */
  function embedded(): Record<string, string> {
    const code = String(embedPluginHost().load(EMBEDDED_MODULE));
    const json = code.slice(code.indexOf("{"), code.lastIndexOf("}") + 1);

    return JSON.parse(json) as Record<string, string>;
  }

  it("embeds the repo's devices", () => {
    expect(embedded()).toStrictEqual(readPluginHostSource(projectRoot));
  });

  it("leaves every other module alone", () => {
    expect(
      embedPluginHost().load(join(projectRoot, "src/other.ts")),
    ).toBeUndefined();
  });

  it("watches the files it embeds, and names the module if it is renamed", () => {
    const watched: string[] = [];

    embedPluginHost().buildStart.call({
      addWatchFile: (file: string) => watched.push(file),
    });

    expect(
      watched.map((file) => basename(file)).toSorted(byName),
    ).toStrictEqual(repoDeviceFiles());
  });
});
