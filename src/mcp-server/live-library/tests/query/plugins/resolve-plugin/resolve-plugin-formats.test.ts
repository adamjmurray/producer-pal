// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  buildPluginDb,
  type PluginSeed,
  useTempDir,
} from "../plugin-db-fixture.ts";
import { resolvePlugin } from "../../../../query/plugins/resolve-plugin.ts";
import { type BrowserPlugin } from "../../../../../rpc/remote-script/browser/browser-plugins.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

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

const DIR = "/Library/Audio/Plug-Ins";

const SEEDS: PluginSeed[] = [
  ["Everywhere", "Vst3 Co", 1, "device:vst3:audiofx:a", `${DIR}/VST3/E.vst3`],
  [
    "Kaivo",
    "Madrona Labs",
    1,
    "device:vst:instr:1?n=Kaivo",
    `${DIR}/VST/Kaivo.vst`,
  ],
  [
    "Oldie",
    "Old Co",
    1,
    "device:vst:audiofx:2?n=Oldie",
    `${DIR}/VST/Oldie.vst`,
  ],
  ["Dupe", "A Co", 1, "device:vst:audiofx:3", `${DIR}/VST/DupeA.vst`],
  ["Dupe", "B Co", 1, "device:vst:audiofx:4", `${DIR}/VST/DupeB.vst`],
  ["Anon", null, 1, "device:vst:audiofx:7", `${DIR}/VST/AnonA.vst`],
  ["Anon", null, 1, "device:vst:audiofx:8", `${DIR}/VST/AnonB.vst`],
  ["Shell One", "Waves", 1, "device:vst:audiofx:5", `${DIR}/VST/WaveShell.vst`],
  ["Shell Two", "Waves", 1, "device:vst:audiofx:6", `${DIR}/VST/WaveShell.vst`],
  ["Unsure", "Nobody", 1, "device:vst:", `${DIR}/VST/Unsure.vst`],
  ["Phase/Flip", "Slash Co", 1, "device:vst3:audiofx:9", `${DIR}/VST3/PF.vst3`],
  ["Mix: Bus", "Colon Co", 1, "device:vst3:audiofx:10", `${DIR}/VST3/MB.vst3`],
];

/**
 * A VST3 or VST2 in the browser's list.
 * @param name - Its name
 * @param vendor - Its vendor folder (a VST2 has none)
 * @param format - Its format
 * @returns The item
 */
function vst(
  name: string,
  vendor: string | null,
  format: "VST3" | "VST" = "VST3",
): BrowserPlugin {
  return { name, vendor, format };
}

/** An AU in the browser's list. */
function au(name: string, vendor: string | null = "Apple") {
  return { name, vendor, format: "AU" as const };
}

/**
 * Wrap AudioComponents entries in an Info.plist.
 *
 * @param components - [name, type] for each Audio Unit
 * @returns The plist text
 */
function plist(components: Array<[string, string]>): string {
  const entries = components
    .map(
      ([name, type]) => `<dict>
        <key>name</key><string>${name}</string>
        <key>type</key><string>${type}</string>
        <key>tags</key><array><string>Effects</string></array>
      </dict>`,
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>x</string>
  <key>AudioComponents</key><array>${entries}</array>
</dict></plist>`;
}

describe("resolvePlugin by format", () => {
  const tempDir = useTempDir("ppal-resolve-formats-");
  let dir: string;
  let auDir: string;
  let appDir: string;
  let db: string;

  /**
   * Put a `.component` bundle in the fake AU folder.
   *
   * @param bundle - Bundle name
   * @param info - Info.plist content
   */
  function addBundle(bundle: string, info: string | Buffer): void {
    const contents = join(auDir, `${bundle}.component`, "Contents");

    mkdirSync(contents, { recursive: true });
    writeFileSync(join(contents, "Info.plist"), info);
  }

  beforeAll(() => {
    dir = tempDir();
    auDir = join(dir, "Components");
    db = buildPluginDb(dir, SEEDS, true);
    addBundle(
      "CoreAudio",
      plist([
        ["Apple: AUDelay", "aufx"],
        ["Apple: AUMIDISynth", "aumu"],
        ["Apple: AUMIDIEffect", "aumi"],
        ["Apple: AUMixer", "aumf"],
        ["Everywhere", "aufx"],
        ["Kaivo", "aumu"],
        ["Dupe", "aufx"],
      ]),
    );
    addBundle("Serum2", plist([["Xfer Records: Serum 2 FX", "aufx"]]));
    addBundle("Binary", Buffer.from("bplist00\u0000"));
    addBundle("A-OtherCo", plist([["OtherCo: Reverb", "aumu"]]));
    addBundle("B-Acme", plist([["Acme: Reverb", "aufx"]]));
    addBundle("Acmetone", plist([["Acmetone: Flanger", "aufx"]]));
    addBundle("AcmeLabs", plist([["Acme Labs: Flanger", "aumu"]]));
    addBundle("Acme", plist([["Acme: Echo", "aufx"]]));
    addBundle("AcmeAudio", plist([["Acme Audio: Echo", "aufx"]]));
    addBundle("SoloCo", plist([["Solo Co: Solo", "aufx"]]));
    addBundle("ChorusA", plist([["Dup Co: Chorus", "aufx"]]));
    addBundle("ChorusB", plist([["Dup Co: Chorus", "aufx"]]));
    addBundle("Gainer", plist([["Gainer", "aufx"]]));
    addBundle("ZedGainer", plist([["Zed: Gainer", "aufx"]]));

    appDir = join(dir, "Applications");
    const appex = join(appDir, "Synth.app/Contents/PlugIns/Synth.appex");

    mkdirSync(join(appex, "Contents"), { recursive: true });
    writeFileSync(
      join(appex, "Contents", "Info.plist"),
      `<plist><dict><key>NSExtension</key><dict><key>NSExtensionAttributes</key><dict>
        <key>AudioComponents</key><array><dict>
          <key>name</key><string>Synth Co: Synth FX</string><key>type</key><string>aumf</string>
        </dict></array></dict></dict></dict></plist>`,
    );
  });

  beforeEach(() => {
    vi.mocked(dbPathMod.findLivePluginsDbPath).mockResolvedValue(db);
    vi.mocked(dbPathMod.findLiveFilesDbPath).mockResolvedValue(null);
    vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  /**
   * @param listed - What Live's browser lists
   */
  function browserLists(...listed: BrowserPlugin[]): void {
    vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue(listed);
  }

  describe("Audio Units", () => {
    it("takes the type from the bundle and the name without its vendor", async () => {
      browserLists(au("AUDelay"));

      await expect(
        resolvePlugin({ name: "audelay" }, [auDir]),
      ).resolves.toStrictEqual({
        name: "AUDelay",
        vendor: "Apple",
        category: "audiofx",
        format: "AU",
        file: join(auDir, "CoreAudio.component"),
        shared: false,
      });
    });

    it("still resolves when the plug-in database can't be read", async () => {
      vi.mocked(dbPathMod.findLivePluginsDbPath).mockResolvedValue(null);
      browserLists(au("AUDelay"));

      await expect(
        resolvePlugin({ name: "AUDelay" }, [auDir]),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "AU" }));
    });

    it("says the database can't be read when no AU has the name", async () => {
      vi.mocked(dbPathMod.findLivePluginsDbPath).mockResolvedValue(null);
      browserLists(au("AUDelay"));

      await expect(resolvePlugin({ name: "Serum 2" }, [auDir])).rejects.toThrow(
        "Can't read Live's plug-in database",
      );
    });

    it("reads aumu as an instrument and aumf as an effect", async () => {
      browserLists(au("AUMIDISynth"), au("AUMixer"));

      await expect(
        resolvePlugin({ name: "AUMIDISynth" }, [auDir]),
      ).resolves.toStrictEqual(
        expect.objectContaining({ category: "instrument", format: "AU" }),
      );
      await expect(
        resolvePlugin({ name: "AUMixer" }, [auDir]),
      ).resolves.toStrictEqual(
        expect.objectContaining({ category: "audiofx" }),
      );
    });

    it("picks one AU out of a bundle that holds several by its name", async () => {
      browserLists(au("Serum 2 FX", "Xfer Records"));

      await expect(
        resolvePlugin({ name: "Serum 2 FX" }, [auDir]),
      ).resolves.toStrictEqual(
        expect.objectContaining({
          name: "Serum 2 FX",
          vendor: "Xfer Records",
          file: join(auDir, "Serum2.component"),
        }),
      );
    });

    it("ignores an AU the browser doesn't list", async () => {
      await expect(resolvePlugin({ name: "AUDelay" }, [auDir])).rejects.toThrow(
        /^No plug-in named "AUDelay"$/,
      );
    });

    it("acts as if no AUs are installed when the remote script can't answer", async () => {
      vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue(null);

      await expect(resolvePlugin({ name: "AUDelay" }, [auDir])).rejects.toThrow(
        /^No plug-in named "AUDelay"$/,
      );
      await expect(
        resolvePlugin({ name: "Kaivo" }, [auDir]),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "VST" }));
    });

    it("says it can't tell the kind when no bundle names the AU", async () => {
      browserLists(au("Ghost"));

      await expect(
        resolvePlugin({ name: "Ghost" }, [auDir], [appDir]),
      ).rejects.toThrow(
        'Can\'t tell whether "Ghost" is an instrument or an audio effect',
      );
    });

    it("says an AUv3 can't be hosted", async () => {
      browserLists(au("Synth FX", "Synth Co"));

      await expect(
        resolvePlugin({ name: "Synth FX" }, [auDir], [appDir]),
      ).rejects.toThrow(
        '"Synth FX" is an AUv3 plug-in, and those can\'t be hosted',
      );
    });

    it("says it can't tell the kind when the bundle's plist is binary", async () => {
      const lonely = join(dir, "OnlyBinary");

      mkdirSync(join(lonely, "B.component", "Contents"), { recursive: true });
      writeFileSync(
        join(lonely, "B.component", "Contents", "Info.plist"),
        Buffer.from("bplist00"),
      );
      browserLists(au("AUDelay"));

      await expect(
        resolvePlugin({ name: "AUDelay" }, [lonely], [appDir]),
      ).rejects.toThrow("instrument or an audio effect");
    });

    it("says only instruments and effects can be hosted for other types", async () => {
      browserLists(au("AUMIDIEffect"));

      await expect(
        resolvePlugin({ name: "AUMIDIEffect" }, [auDir]),
      ).rejects.toThrow(
        '"AUMIDIEffect" is neither an instrument nor an audio effect, and only those can be hosted',
      );
    });

    it("names the vendors when several vendors have an AU of that name", async () => {
      browserLists(au("Dupe", "A Co"), au("Dupe", "B Co"));

      await expect(resolvePlugin({ name: "Dupe" }, [auDir])).rejects.toThrow(
        'More than one AU plug-in is named "Dupe" (vendors: A Co, B Co)',
      );
    });

    it("takes the vendor from the bundle when the browser has no vendor folder", async () => {
      browserLists(au("Serum 2 FX", null));

      await expect(
        resolvePlugin({ name: "Serum 2 FX" }, [auDir]),
      ).resolves.toStrictEqual(
        expect.objectContaining({ vendor: "Xfer Records" }),
      );
    });

    it("calls a missing vendor unknown when several AUs share a name", async () => {
      browserLists(au("Dupe", null), au("Dupe", "B Co"));

      await expect(resolvePlugin({ name: "Dupe" }, [auDir])).rejects.toThrow(
        "(vendors: unknown, B Co)",
      );
    });

    describe("when several vendors have a bundle of the name", () => {
      /**
       * @param name - The AU's name
       * @param vendor - The vendor folder Live's browser shows
       * @returns The bundle and kind picked
       */
      async function picked(name: string, vendor: string | null) {
        browserLists(au(name, vendor));

        const { file, category } = await resolvePlugin({ name }, [auDir]);

        return { file: basename(file), category };
      }

      it("takes the bundle of the vendor the browser shows", async () => {
        await expect(picked("Reverb", "OtherCo")).resolves.toStrictEqual({
          file: "A-OtherCo.component",
          category: "instrument",
        });
      });

      it("matches the browser's vendor loosely at a word boundary", async () => {
        await expect(picked("Reverb", "Acme Audio")).resolves.toStrictEqual({
          file: "B-Acme.component",
          category: "audiofx",
        });
        await expect(picked("Flanger", "Acme")).resolves.toStrictEqual({
          file: "AcmeLabs.component",
          category: "instrument",
        });
      });

      it("uses the only vendor there is, whatever the browser calls it", async () => {
        await expect(picked("Solo", "Whoever")).resolves.toStrictEqual({
          file: "SoloCo.component",
          category: "audiofx",
        });
      });

      it("counts a vendor with the same AU in two bundles once", async () => {
        await expect(picked("Chorus", "Elsewhere")).resolves.toStrictEqual({
          file: expect.stringMatching(/^Chorus[AB]\.component$/) as string,
          category: "audiofx",
        });
      });

      it("calls a bundle without a vendor unknown when the vendor can't pick", async () => {
        await expect(picked("Gainer", "Elsewhere")).rejects.toThrow(
          /^More than one AU plug-in is named "Gainer" \(vendors: (unknown, Zed|Zed, unknown)\)$/,
        );
      });

      it("refuses when no vendor matches", async () => {
        await expect(picked("Reverb", "Nobody")).rejects.toThrow(
          /^More than one AU plug-in is named "Reverb" \(vendors: (OtherCo, Acme|Acme, OtherCo)\)$/,
        );
      });

      it("refuses when the browser has no vendor", async () => {
        await expect(picked("Reverb", null)).rejects.toThrow(
          /^More than one AU plug-in is named "Reverb"/,
        );
      });

      it("refuses when several vendors match loosely", async () => {
        await expect(picked("Echo", "Acme Audio Group")).rejects.toThrow(
          /^More than one AU plug-in is named "Echo" \(vendors: (Acme, Acme Audio|Acme Audio, Acme)\)$/,
        );
      });
    });

    it("counts one AU installed in two folders once", async () => {
      browserLists(au("AUDelay"), au("AUDelay"));

      await expect(
        resolvePlugin({ name: "AUDelay" }, [auDir]),
      ).resolves.toStrictEqual(expect.objectContaining({ name: "AUDelay" }));
    });

    it("copes with folders that don't exist", async () => {
      browserLists(au("AUDelay"));

      await expect(
        resolvePlugin({ name: "AUDelay" }, [join(dir, "nowhere")]),
      ).rejects.toThrow("instrument or an audio effect");
    });

    it("suggests AU names too", async () => {
      browserLists(au("AUDelay"));

      await expect(resolvePlugin({ name: "delay" }, [auDir])).rejects.toThrow(
        'No plug-in named "delay". Similar plug-ins: AUDelay',
      );
    });
  });

  describe("format order", () => {
    it("prefers VST3 over AU and VST2, without asking the browser", async () => {
      browserLists(au("Everywhere"));

      await expect(
        resolvePlugin({ name: "Everywhere" }, [auDir]),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "VST3" }));
      expect(browserMod.listBrowserPlugins).not.toHaveBeenCalled();
    });

    it("prefers AU over VST2", async () => {
      browserLists(au("Kaivo", "Madrona Labs"));

      await expect(
        resolvePlugin({ name: "Kaivo" }, [auDir]),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "AU" }));
    });

    it("falls back to VST2 when there is no VST3 or AU", async () => {
      await expect(
        resolvePlugin({ name: "Kaivo" }, [auDir]),
      ).resolves.toStrictEqual({
        name: "Kaivo",
        vendor: "Madrona Labs",
        category: "instrument",
        format: "VST",
        file: `${DIR}/VST/Kaivo.vst`,
        shared: false,
      });
    });
  });

  describe("a browser path naming the format", () => {
    it("loads only that format, though a better one is installed", async () => {
      browserLists(au("Everywhere", "Vst3 Co"), vst("Everywhere", "Vst3 Co"));

      await expect(
        resolvePlugin({ name: "Plug-Ins/AU/Vst3 Co/Everywhere" }, [auDir]),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "AU" }));
      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/Vst3 Co/Everywhere" }, [auDir]),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "VST3" }));
    });

    it("loads a VST2 from a path with no vendor folder", async () => {
      browserLists(au("Kaivo", "Madrona Labs"), vst("Kaivo", null, "VST"));

      await expect(
        resolvePlugin({ name: "plug-ins/vst/Kaivo" }, [auDir]),
      ).resolves.toStrictEqual(
        expect.objectContaining({
          format: "VST",
          file: `${DIR}/VST/Kaivo.vst`,
        }),
      );
    });

    it("reads Live's AUv2 folder as AU", async () => {
      browserLists(au("Everywhere", "Vst3 Co"));

      await expect(
        resolvePlugin({ name: "Plug-Ins/AUv2/Vst3 Co/Everywhere" }, [auDir]),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "AU" }));
    });

    it("writes a '/' in the plug-in's name as ':'", async () => {
      browserLists(vst("Phase/Flip", "Slash Co"));

      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/Slash Co/Phase:Flip" }),
      ).resolves.toStrictEqual(expect.objectContaining({ name: "Phase/Flip" }));
    });

    it("keeps a ':' that is in the plug-in's name", async () => {
      browserLists(vst("Mix: Bus", "Colon Co"));

      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/Colon Co/Mix: Bus" }),
      ).resolves.toStrictEqual(expect.objectContaining({ name: "Mix: Bus" }));
    });

    it("reads VST2 as VST", async () => {
      browserLists(vst("Kaivo", null, "VST"));

      await expect(
        resolvePlugin({ name: "Plug-Ins/VST2/Kaivo" }, [auDir]),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "VST" }));
    });

    it("doesn't read a vendor that starts with AU as the format", async () => {
      await expect(
        resolvePlugin({ name: "Plug-Ins/Audio Damage/Dazzle" }),
      ).rejects.toThrow('Unknown plug-in format "Audio Damage"');
    });

    it("needs the vendor folder Live lists it under", async () => {
      browserLists(
        vst("Everywhere", "Vst3 Co"),
        vst("Kaivo", null, "VST"),
        au("Kaivo", "Madrona Labs"),
      );

      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/Wrong Co/Everywhere" }),
      ).rejects.toThrow(
        'No VST3 plug-in at "Plug-Ins/VST3/Wrong Co/Everywhere"; Live lists it at "Plug-Ins/VST3/Vst3 Co/Everywhere"',
      );
      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/Everywhere" }),
      ).rejects.toThrow('Live lists it at "Plug-Ins/VST3/Vst3 Co/Everywhere"');
      await expect(
        resolvePlugin({ name: "Plug-Ins/VST/Madrona Labs/Kaivo" }),
      ).rejects.toThrow(
        'No VST2 plug-in at "Plug-Ins/VST/Madrona Labs/Kaivo"; Live lists it at "Plug-Ins/VST/Kaivo"',
      );
      await expect(
        resolvePlugin({ name: "Plug-Ins/AU/Apple/Kaivo" }, [auDir]),
      ).rejects.toThrow('Live lists it at "Plug-Ins/AU/Madrona Labs/Kaivo"');
      await expect(
        resolvePlugin({ name: "plug-ins/vst3/vst3 co/everywhere" }),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "VST3" }));
    });

    it("checks no folder when Live's browser doesn't answer", async () => {
      vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue(null);

      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/Wrong Co/Everywhere" }),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "VST3" }));
    });

    it("never falls through to another format", async () => {
      browserLists(au("Kaivo", "Madrona Labs"));

      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/Madrona Labs/Kaivo" }, [auDir]),
      ).rejects.toThrow('No VST3 plug-in named "Kaivo"');
      await expect(
        resolvePlugin({ name: "Plug-Ins/VST/Vst3 Co/Everywhere" }, [auDir]),
      ).rejects.toThrow('No VST2 plug-in named "Everywhere"');
      await expect(
        resolvePlugin({ name: "Plug-Ins/AU/Old Co/Oldie" }, [auDir]),
      ).rejects.toThrow('No AU plug-in named "Oldie"');
    });

    it("offers similar names from that format only", async () => {
      browserLists(au("Kaivo", "Madrona Labs"));

      await expect(
        resolvePlugin({ name: "Plug-Ins/AU/Nobody/Kai" }, [auDir]),
      ).rejects.toThrow('No AU plug-in named "Kai". Similar plug-ins: Kaivo');
      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/Nobody/Kai" }, [auDir]),
      ).rejects.toThrow('No VST3 plug-in named "Kai"');
    });

    it("says a VST3 isn't in the database yet only when asked for that format", async () => {
      vi.mocked(browserMod.listBrowserPlugins).mockResolvedValue([
        { name: "Fresh", vendor: "New Co", format: "VST3" },
      ]);

      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/New Co/Fresh" }),
      ).rejects.toThrow("doesn't have it yet");
      await expect(
        resolvePlugin({ name: "Plug-Ins/AU/New Co/Fresh" }),
      ).rejects.toThrow('No AU plug-in named "Fresh"');
    });

    it("needs the database for a VST3 or VST2 only", async () => {
      vi.mocked(dbPathMod.findLivePluginsDbPath).mockResolvedValue(null);
      browserLists(au("AUDelay"));

      await expect(
        resolvePlugin({ name: "Plug-Ins/AU/Apple/AUDelay" }, [auDir]),
      ).resolves.toStrictEqual(expect.objectContaining({ format: "AU" }));
      await expect(
        resolvePlugin({ name: "Plug-Ins/AU/Apple/Nothing" }, [auDir]),
      ).rejects.toThrow('No AU plug-in named "Nothing"');
      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/Apple/Nothing" }, [auDir]),
      ).rejects.toThrow('No VST3 plug-in named "Nothing"');
      browserLists(vst("Everywhere", "Vst3 Co"));
      await expect(
        resolvePlugin({ name: "Plug-Ins/VST3/Vst3 Co/Everywhere" }, [auDir]),
      ).rejects.toThrow("Can't read Live's plug-in database");
    });

    it("refuses a format it doesn't know, or a path with no name", async () => {
      await expect(
        resolvePlugin({ name: "Plug-Ins/CLAP/Acme/Verb" }),
      ).rejects.toThrow(
        'Unknown plug-in format "CLAP" in "Plug-Ins/CLAP/Acme/Verb": use VST3, AU or VST (VST2)',
      );
      await expect(resolvePlugin({ name: "Plug-Ins/Verb" })).rejects.toThrow(
        'Unknown plug-in format "Verb"',
      );
      await expect(resolvePlugin({ name: "Plug-Ins/" })).rejects.toThrow(
        'Unknown plug-in format ""',
      );
      await expect(resolvePlugin({ name: "Plug-Ins/VST3" })).rejects.toThrow(
        'No plug-in name in "Plug-Ins/VST3"',
      );
    });

    it("treats a path into another section as an ordinary name", async () => {
      await expect(
        resolvePlugin({ name: "Max for Live/Everywhere" }),
      ).rejects.toThrow('No plug-in named "Max for Live/Everywhere"');
    });
  });

  describe("VST2", () => {
    it("reads an effect", async () => {
      await expect(resolvePlugin({ name: "Oldie" })).resolves.toStrictEqual(
        expect.objectContaining({ category: "audiofx", format: "VST" }),
      );
    });

    it("refuses a shell plug-in", async () => {
      await expect(resolvePlugin({ name: "Shell One" })).rejects.toThrow(
        '"Shell One" is a VST2 shell plug-in (it shares its file with other plug-ins), and those can\'t be hosted yet',
      );
    });

    it("names the vendors when several VST2 plug-ins share the name", async () => {
      await expect(resolvePlugin({ name: "Dupe" })).rejects.toThrow(
        'More than one VST2 plug-in is named "Dupe" (vendors: A Co, B Co)',
      );
    });

    it("calls a missing vendor unknown", async () => {
      await expect(resolvePlugin({ name: "Anon" })).rejects.toThrow(
        "(vendors: unknown)",
      );
    });

    it("refuses a plug-in whose kind Live doesn't say", async () => {
      await expect(resolvePlugin({ name: "Unsure" })).rejects.toThrow(
        "instrument or an audio effect",
      );
    });
  });
});
