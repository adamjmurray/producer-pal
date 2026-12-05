// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A name typed with a space the plug-in's name doesn't have, or without one it
// does: the one plug-in it can mean is loaded, and an exact spelling wins.

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resolvePlugin } from "../../../../query/plugins/resolve-plugin.ts";
import {
  buildPluginDb,
  type PluginSeed,
  useTempDir,
} from "../plugin-db-fixture.ts";

vi.mock(
  import("../../../../../rpc/remote-script/browser/browser-plugins.ts"),
  () => ({ listBrowserPlugins: vi.fn() }),
);

vi.mock(import("../../../../live-db-path.ts"), () => ({
  findLiveFilesDbPath: vi.fn(),
  findLivePluginsDbPath: vi.fn(),
  liveDatabaseDir: vi.fn(),
}));

const dbPathMod = await import("../../../../live-db-path.ts");
const browserMod =
  await import("../../../../../rpc/remote-script/browser/browser-plugins.ts");

const DIR = "/Library/Audio/Plug-Ins/VST3";

const SEEDS: PluginSeed[] = [
  [
    "ValhallaSupermassive",
    "Valhalla DSP",
    1,
    "device:vst3:audiofx:a",
    `${DIR}/VS.vst3`,
  ],
  ["Serum 2", "Xfer Records", 1, "device:vst3:instr:b", `${DIR}/Serum2.vst3`],
  ["Pro Q", "Acme", 1, "device:vst3:audiofx:c", `${DIR}/ProQa.vst3`],
  ["ProQ", "Beta", 1, "device:vst3:audiofx:d", `${DIR}/ProQb.vst3`],
  ["Café Verb", "Acme", 1, "device:vst3:audiofx:f", `${DIR}/Cafe.vst3`],
  ["AC/DC Verb", "Acme", 1, "device:vst3:audiofx:g", `${DIR}/Acdc.vst3`],
  ["Foo Bar", "Acme", 1, "device:vst3:audiofx:h", `${DIR}/FooBar.vst3`],
  ["Big Verb", "Acme", 1, "device:vst3:audiofx:e", `${DIR}/BigVerb.vst3`],
  ["BigVerb", "Acme", 1, "device:vst3:", `${DIR}/BigVerb2.vst3`],
];

describe("resolvePlugin with a name that differs by spaces", () => {
  const tempDir = useTempDir("ppal-resolve-spaces-");

  beforeAll(() => {
    const db = buildPluginDb(tempDir(), SEEDS, true);

    vi.mocked(dbPathMod.findLivePluginsDbPath).mockResolvedValue(db);
    vi.mocked(dbPathMod.findLiveFilesDbPath).mockResolvedValue(null);
  });

  beforeEach(() => {
    vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue([]);
  });

  it("finds a name typed with a space it doesn't have", async () => {
    await expect(
      resolvePlugin({ name: "Valhalla Supermassive" }),
    ).resolves.toStrictEqual(
      expect.objectContaining({ name: "ValhallaSupermassive", format: "VST3" }),
    );
  });

  it("finds a name typed without a space it has", async () => {
    await expect(resolvePlugin({ name: "serum2" })).resolves.toStrictEqual(
      expect.objectContaining({ name: "Serum 2" }),
    );
  });

  it("finds an Audio Unit the same way", async () => {
    vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue([
      { name: "AUDelay", vendor: "Apple", format: "AU" },
    ]);

    // No bundle to read here: reaching the AU's own error shows it was found.
    await expect(resolvePlugin({ name: "AU Delay" }, [], [])).rejects.toThrow(
      `Can't tell whether "AUDelay" is an instrument or an audio effect`,
    );
  });

  it("folds accents and a path's ':' as an exact name does", async () => {
    await expect(
      resolvePlugin({ name: "Cafe\u0301Verb" }),
    ).resolves.toStrictEqual(expect.objectContaining({ name: "Café Verb" }));
    await expect(resolvePlugin({ name: "AC:DCVerb" })).resolves.toStrictEqual(
      expect.objectContaining({ name: "AC/DC Verb" }),
    );
  });

  it("takes two formats' spellings that differ by case as one plug-in", async () => {
    vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue([
      { name: "Foo bar", vendor: "Acme", format: "AU" },
    ]);

    await expect(resolvePlugin({ name: "FooBar" })).resolves.toStrictEqual(
      expect.objectContaining({ name: "Foo Bar", format: "VST3" }),
    );
  });

  it("loads the exact spelling when two names differ only by spaces", async () => {
    await expect(resolvePlugin({ name: "pro q" })).resolves.toStrictEqual(
      expect.objectContaining({ name: "Pro Q", vendor: "Acme" }),
    );
    await expect(resolvePlugin({ name: "proq" })).resolves.toStrictEqual(
      expect.objectContaining({ name: "ProQ", vendor: "Beta" }),
    );
  });

  it("refuses a spelling that is neither, naming both", async () => {
    await expect(resolvePlugin({ name: "P roQ" })).rejects.toThrow(
      'No plug-in named "P roQ". Similar plug-ins: Pro Q, ProQ',
    );
  });

  it("reports the exact name's own failure, not the other spelling", async () => {
    await expect(resolvePlugin({ name: "BigVerb" })).rejects.toThrow(
      `Can't tell whether "BigVerb" is an instrument or an audio effect`,
    );
  });

  it("says to restart Live for a VST not scanned yet, whatever else matches without spaces", async () => {
    vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue([
      { name: "Serum2", vendor: "Xfer Records", format: "VST3" },
    ]);

    await expect(resolvePlugin({ name: "Serum2" })).rejects.toThrow(
      `Live lists "Serum2" but its plug-in database doesn't have it yet`,
    );
  });

  it("only suggests the name when a path spelled it with a space", async () => {
    vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue([
      { name: "ValhallaSupermassive", vendor: "Valhalla DSP", format: "VST3" },
    ]);

    await expect(
      resolvePlugin({
        name: "Plug-Ins/VST3/Valhalla DSP/Valhalla Supermassive",
      }),
    ).rejects.toThrow(
      'No VST3 plug-in named "Valhalla Supermassive". Similar plug-ins: ValhallaSupermassive',
    );
  });
});
