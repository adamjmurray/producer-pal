// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Max from "max-api";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parse } from "@plist/binary.parse";
import { serialize } from "@plist/binary.serialize";
import {
  pluginCatalog,
  presetPage,
} from "#src/shared/max/contracts/plugin-presets.ts";
import { decodeJuce, encodeJuce } from "../juce.ts";
import { auPresets } from "../au/au-presets.ts";
import { korgPresets } from "../korg/korg-presets.ts";
import { dunePresets } from "../dune/dune-presets.ts";
import { serumPresets } from "../serum/serum-presets.ts";
import { pluginPresetRoute } from "../plugin-preset-route.ts";
import { presetState } from "../preset-state.ts";
import { type PluginPreset } from "../types.ts";

vi.mock(import("../au/au-presets.ts"), () => ({ auPresets: vi.fn() }));
vi.mock(import("../serum/serum-presets.ts"), () => ({ serumPresets: vi.fn() }));
vi.mock(import("../korg/korg-presets.ts"), () => ({ korgPresets: vi.fn() }));
vi.mock(import("../dune/dune-presets.ts"), () => ({ dunePresets: vi.fn() }));

const loaded = "C74_AU:/Nexus 321";
const data = Uint8Array.of(1, 2, 3).buffer;
const state = {
  manufacturer: Buffer.from("reFX").readUInt32BE(),
  subtype: Buffer.from("NEXU").readUInt32BE(),
  name: "Original",
  data,
};
const block = encodeJuce(Buffer.from(serialize(state)));
const load = vi.fn(async () => Buffer.from("replacement"));
const patch: PluginPreset = {
  key: import.meta.filename,
  name: "BA Wide",
  bank: "Analog",
  load,
};
const dict = "ppal-preset-1-1";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("catalog-backed hosted presets", () => {
  it("keeps every duplicate name selectable without exposing files or touching the state during search", async () => {
    vi.mocked(auPresets).mockResolvedValueOnce([
      patch,
      patch,
      { ...patch, key: import.meta.filename + "\0private/b", bank: "Factory" },
      {
        ...patch,
        key: import.meta.filename + "\0z",
        name: "Lead",
        tags: ["BASS"],
      },
    ]);
    const search = { action: "search", loaded, search: "bAsS", offset: 0 };
    const answer = await pluginPresetRoute(search);

    if (answer === true) {
      throw new Error("missing results");
    }

    expect(new Set(answer.presets.map((p) => p.preset)).size).toBe(3);
    expect(await pluginPresetRoute(search)).toStrictEqual(answer);
    expect(auPresets).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(answer)).not.toContain("private");
    const preset = answer.presets[0]?.preset;

    expect(await pluginPresetRoute({ action: "check", loaded, preset })).toBe(
      true,
    );
    expect(load).not.toHaveBeenCalled();
    const write = vi.fn();

    const max = Max as unknown as Record<string, unknown>;

    Object.assign(max, {
      getDict: vi.fn().mockResolvedValue({ blob: block }),
      setDict: write,
    });
    const request = { action: "prepare", loaded, preset, dict };

    expect(await pluginPresetRoute(request)).toBe(true);
    expect(load).toHaveBeenCalledWith(Buffer.from(data));
    const result = write.mock.calls[0]?.[1] as { blob: string };

    expect(
      parse(Uint8Array.from(decodeJuce(result.blob)).buffer),
    ).toStrictEqual({
      ...state,
      data: Uint8Array.from(Buffer.from("replacement")).buffer,
    });
    await expect(
      pluginPresetRoute({ ...request, dict: "other" }),
    ).rejects.toThrow(/dict/);
    await expect(
      pluginPresetRoute({ ...request, preset: "/file" }),
    ).rejects.toThrow("Unknown preset");
    vi.mocked(Max.getDict)
      .mockResolvedValueOnce({ blob: "corrupt" })
      .mockResolvedValueOnce({});
    await expect(pluginPresetRoute(request)).rejects.toThrow("incompatible");
    await expect(pluginPresetRoute(request)).rejects.toThrow(
      "read the plug-in state",
    );
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("rejects replaced and deleted files during preflight and refreshes their ids", async () => {
    const root = mkdtempSync(join(tmpdir(), "ppal-presets-"));
    const key = join(root, "Bass.vital");
    const plugin = "C74_AU:/Vital 123";
    const search = { action: "search", loaded: plugin, search: "", offset: 0 };

    try {
      writeFileSync(key, "first");
      vi.mocked(auPresets).mockResolvedValue([{ ...patch, key }]);
      const page = await pluginPresetRoute(search);
      const preset = page !== true && page.presets[0]?.preset;

      writeFileSync(key, "replacement");
      const check = { action: "check", loaded: plugin, preset };

      await expect(pluginPresetRoute(check)).rejects.toThrow("presetSearch");
      const fresh = await pluginPresetRoute(search);
      const next = fresh !== true && fresh.presets[0]?.preset;

      expect(next).not.toBe(preset);
      rmSync(key);
      await expect(
        pluginPresetRoute({ ...check, preset: next }),
      ).rejects.toThrow("presetSearch");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("discards a prepared patch if the bank changes while loading", async () => {
    const root = mkdtempSync(join(tmpdir(), "ppal-bank-"));
    const file = join(root, "bank");
    const plugin = "C74_AU:/EZkeys 2 123";
    const write = vi.fn();
    const blob = encodeJuce(
      Buffer.from(
        serialize({
          manufacturer: Buffer.from("Toon").readUInt32BE(),
          subtype: Buffer.from("EZk2").readUInt32BE(),
          jucePluginState: data,
        }),
      ),
    );

    try {
      writeFileSync(file, "first");
      vi.mocked(auPresets).mockResolvedValueOnce([
        {
          ...patch,
          key: file + "\0Lead",
          load: async () => {
            writeFileSync(file, "replacement");

            return Buffer.from("stale");
          },
        },
      ]);
      Object.assign(Max, {
        getDict: vi.fn().mockResolvedValue({ blob }),
        setDict: write,
      });
      const page = await pluginPresetRoute({
        action: "search",
        loaded: plugin,
        search: "",
        offset: 0,
      });
      const preset = page !== true && page.presets[0]?.preset;

      await expect(
        pluginPresetRoute({ action: "prepare", loaded: plugin, preset, dict }),
      ).rejects.toThrow("presetSearch");
      expect(write).not.toHaveBeenCalled();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("rejects missing catalogs and retries failed scans", async () => {
    const search = {
      action: "search",
      loaded: "C74_VST3:/Serum2 124",
      search: "",
      offset: 0,
    };

    vi.mocked(serumPresets)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          ...patch,
          name: "Cloud",
          bank: "User",
          tags: ["Granular", "Mono"],
          category: "Soundscape",
          searchTerms: ["Someone", "Soft Saw"],
        },
      ]);
    await expect(pluginPresetRoute(search)).rejects.toThrow("No installed");
    expect(await pluginPresetRoute(search)).toStrictEqual(
      expect.objectContaining({ presetCount: 1 }),
    );
    await expect(
      pluginPresetRoute({ ...search, loaded: "C74_AU:/Serum2" }),
    ).rejects.toThrow("Unsupported");
    const query = {
      action: "search",
      loaded: "C74_VST3:/Serum2 94",
      search: "gRaNUlAR",
      offset: 0,
    };
    const page = await pluginPresetRoute(query);

    expect(page).toStrictEqual({
      presetCount: 1,
      presets: [
        {
          preset: expect.stringMatching(/^ppal:/),
          name: "Cloud",
          bank: "User",
          tags: ["Granular", "Mono"],
          category: "Soundscape",
        },
      ],
    });

    for (const term of ["scape", "sOmEoNe", "soft saw"]) {
      expect(await pluginPresetRoute({ ...query, search: term })).toStrictEqual(
        page,
      );
    }

    vi.mocked(korgPresets).mockResolvedValueOnce([patch]);
    expect(
      await pluginPresetRoute({
        ...search,
        loaded: "C74_AU:/multipoly native 123",
      }),
    ).toStrictEqual(expect.objectContaining({ presetCount: 1 }));
    vi.mocked(dunePresets).mockResolvedValueOnce([patch]);
    expect(
      await pluginPresetRoute({ ...search, loaded: "C74_AU:/DUNE 3 123" }),
    ).toStrictEqual(expect.objectContaining({ presetCount: 1 }));
  });

  it("keeps bass aliases directional and excludes 808 percussion and unrelated titles", () => {
    const names = [
      "REESE - Low",
      "PML TH3 BS - Drift",
      "Kick 808",
      "DR 808",
      "KIT - 808",
      "HV - Smack My Reese Up",
      "BS Pluck",
      "Deep Bass",
      "PML BS 808 Ether",
      "Dr. J",
      "SQUARE",
    ];
    const entries = names.map((name) => ({ name, preset: name }));
    const results = (q: string) =>
      presetPage(entries, q, 0).presets.map((e) => e.name);

    expect(results(" BaSS ")).toStrictEqual([
      "Deep Bass",
      "REESE - Low",
      "PML TH3 BS - Drift",
      "BS Pluck",
      "PML BS 808 Ether",
    ]);
    expect(results("808")).toStrictEqual([
      "Kick 808",
      "DR 808",
      "KIT - 808",
      "PML BS 808 Ether",
    ]);
    expect(results("reese")).toStrictEqual([
      "REESE - Low",
      "HV - Smack My Reese Up",
    ]);
    expect(results("ba")).toStrictEqual(["Deep Bass"]);
    expect(results("sequence")).toStrictEqual([]);
    expect(results("constructor")).toStrictEqual([]);
  });

  it.each([
    ["sequence", "SQ Open", ""],
    ["sequence", "Loop", "Seq"],
    ["vocal", "VO Sky", ""],
    ["vocal", "Chant", "Human Voices"],
    ["vocal", "Opera", "Vox Humana"],
    ["effects", "FX Hit", ""],
    ["effects", "Drop", "SFX"],
    ["synth", "SY New", ""],
    ["chord", "CH Jazz", ""],
    ["arpeggio", "AR Blue", ""],
    ["pad", "PML PD - Echo", ""],
    ["lead", "LD Bell", ""],
    ["pluck", "PML TH3 PL - Snow", ""],
    ["keys", "KY - Glass", ""],
  ])("expands %s to %s %s after direct and tag hits", (query, name, tag) => {
    const entries = [
      { name, preset: "alias", tags: tag ? [tag] : [] },
      { name: "Air", preset: "tag", tags: [query] },
      { name: query, preset: "direct", tags: [query] },
      { name: "Arp", preset: "unrelated", tags: ["ARP + BPM"] },
    ];

    expect(
      presetPage(entries, query, 0).presets.map((e) => e.preset),
    ).toStrictEqual(["direct", "tag", "alias"]);
  });

  it("keeps AU and VST3 state separate", async () => {
    expect(pluginCatalog("C74_AU:/Vital 111")).toBe("vital");
    expect(pluginCatalog("C74_AU:/Omnisphere 22")).toBe("omnisphere");
    expect(pluginCatalog("C74_AU:/EZkeys 2 33")).toBe("ezkeys");
    expect(pluginCatalog("C74_AU:/EZdrummer 3 55")).toBe("ezdrummer");
    expect(pluginCatalog("C74_AU:/Nexus FX 11")).toBeUndefined();
    expect(pluginCatalog("Serum2.vst3 -1")).toBe("serum");
    await expect(presetState("vital", patch, block)).rejects.toThrow("AU");
    expect(
      decodeJuce(await presetState("serum", patch, block)).toString(),
    ).toBe("replacement");
  });

  it("pages only matches, with consistent order across case and bank queries", () => {
    const entries = Array.from({ length: 70 }, (_, i) => ({
      preset: String(i),
      name: i % 2 ? "Cabasa" : "Flute",
      bank: "Brazil",
    }));
    const first = presetPage(entries, "Ba", 0);

    expect(first).toStrictEqual(
      expect.objectContaining({ presetCount: 35, nextPresetOffset: 32 }),
    );
    expect(
      presetPage(entries, "BA", 32).presets.map((item) => item.preset),
    ).toStrictEqual(["65", "67", "69"]);
    expect(presetPage(entries, "braz", 0).presetCount).toBe(70);
    expect(presetPage(entries, "", 64).nextPresetOffset).toBeUndefined();
  });

  it("recognizes exact bank labels without including mixed folders", () => {
    const entries = ["Factory/Arp", "Arp + BPM", "Factory/SFX"].map((bank) => ({
      name: "Cloud",
      bank,
      preset: bank,
    }));

    expect(presetPage(entries, "arpeggio", 0).presets).toStrictEqual([
      entries[0],
    ]);
    expect(presetPage(entries, "effects", 0).presets).toStrictEqual([
      entries[2],
    ]);
  });

  it("checks JUCE lengths and round trips arbitrary bytes", () => {
    for (let n = 0; n <= 256; n++) {
      const bytes = Buffer.from(Array.from({ length: n }, (_, i) => i));

      expect(decodeJuce(encodeJuce(bytes))).toStrictEqual(bytes);
    }

    expect(encodeJuce(Buffer.from([255]))).toBe("1.+C");
    expect(() => decodeJuce("8.bad")).toThrow("size");

    expect(() => decodeJuce("1.0!")).toThrow("encoding");
  });
});
