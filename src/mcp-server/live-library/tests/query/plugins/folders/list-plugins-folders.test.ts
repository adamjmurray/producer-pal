// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { listPlugins } from "../../../../list-plugins.ts";
import {
  buildPluginDb,
  type PluginSeed,
  useTempDir,
} from "../plugin-db-fixture.ts";

vi.mock(import("../../../../live-db-path.ts"), () => ({
  findLiveFilesDbPath: vi.fn(),
  findLivePluginsDbPath: vi.fn(),
  liveDatabaseDir: vi.fn(),
}));

vi.mock(
  import("../../../../../rpc/remote-script/browser/browser-plugins.ts"),
  () => ({ listBrowserPlugins: vi.fn() }),
);

const dbPathMod = await import("../../../../live-db-path.ts");
const browserMod =
  await import("../../../../../rpc/remote-script/browser/browser-plugins.ts");

const SEEDS: PluginSeed[] = [
  // One plug-in installed in the system and the custom VST3 folder.
  ["Copy", "A Co", 1, "device:vst3:instr:a", "/Library/VST3/Copy.vst3"],
  ["Copy", "A Co", 1, "device:vst3:instr:a", "/Custom/VST3/Copy.vst3"],
  // Only in a folder switched off in Live's settings.
  ["Hidden", "A Co", 1, "device:vst3:instr:b", "/Library/VST3/Hidden.vst3", 0],
];

describe("listPlugins — plug-in folders", () => {
  const tempDir = useTempDir("ppal-list-plugins-folders-");

  let db = "";

  beforeAll(() => {
    db = buildPluginDb(tempDir(), SEEDS, true);
  });

  beforeEach(() => {
    vi.mocked(dbPathMod.findLivePluginsDbPath).mockResolvedValue(db);
    vi.mocked(dbPathMod.findLiveFilesDbPath).mockResolvedValue(null);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("lists a plug-in installed in two folders once from the database", async () => {
    vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue(null);

    const result = await listPlugins();

    expect(result.dbAvailable).toBe(true);
    expect(result.plugins).toStrictEqual([
      expect.objectContaining({ name: "Copy", category: "instrument" }),
    ]);
  });

  it("lists it once when the browser lists it once", async () => {
    vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue([
      { name: "Copy", vendor: "A Co", format: "VST3" },
    ]);

    const result = await listPlugins();

    expect(result.plugins).toStrictEqual([
      expect.objectContaining({ name: "Copy", category: "instrument" }),
    ]);
  });
});
