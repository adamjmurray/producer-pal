// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auPresets } from "../au-presets.ts";

let paths: { home: string; shared: string };
const support = "Library/Application Support";
const steam =
  support + "/Spectrasonics/STEAM/Omnisphere/Settings Library/Patches";
const empty = Buffer.alloc(0);

beforeEach(() => {
  const home = mkdtempSync(join(tmpdir(), "ppal-au-"));

  paths = { home, shared: join(home, "shared") };
});

afterEach(() => {
  rmSync(paths.home, { recursive: true, force: true });
});

function fixture(path: string, data: string | Buffer) {
  const file = join(paths.home, path);

  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);

  return file;
}

describe("AU preset discovery", () => {
  it.each(["nexus", "vital", "ezdrummer", "ezkeys", "omnisphere"] as const)(
    "returns an empty list when %s is absent",
    async (plugin) => {
      await expect(auPresets(plugin, paths)).resolves.toStrictEqual([]);
    },
  );

  it("refuses unknown instruments", async () => {
    await expect(auPresets("other" as "nexus")).rejects.toThrow("Unknown AU");
  });

  it("ignores relative library paths and malformed configuration", async () => {
    fixture("shared/reFX/nexus/settings.json", '{"library_folder":"."}');
    fixture(support + "/vital/Vital.config", "[]");
    fixture(support + "/vital/Vital.library", "broken");

    await expect(auPresets("nexus", paths)).resolves.toStrictEqual([]);
    await expect(auPresets("vital", paths)).resolves.toStrictEqual([]);
  });
});

describe("Nexus", () => {
  const chunk = Buffer.from("NEXUS4.5 Preset\0data");

  function fxp() {
    const bytes = Buffer.alloc(60 + chunk.length);

    bytes.write("CcnK");
    bytes.write("FPCh", 8);
    bytes.write("NEXU", 16);
    bytes.writeUInt32BE(chunk.length, 56);
    chunk.copy(bytes, 60);

    return bytes;
  }

  beforeEach(() => {
    fixture(
      "shared/reFX/nexus/settings.json",
      JSON.stringify({
        library_folder: join(paths.home, "Nexus Library"),
        user_folder: join(paths.home, "Config"),
      }),
    );
  });

  it("labels factory and user presets and returns only the program chunk", async () => {
    const user = fxp();

    user.writeUInt32BE(user.length - 8, 4);
    fixture("Nexus Library/Presets/Expansion/BA Analog.fxp", fxp());
    fixture("Config/User presets/Test.FXP", user);
    const [factory, custom] = await auPresets("nexus", paths);

    expect(factory).toStrictEqual(
      expect.objectContaining({
        name: "BA Analog",
        bank: "Expansion",
        tags: ["Bass"],
      }),
    );
    expect(custom).toStrictEqual(
      expect.objectContaining({ name: "Test", bank: "User presets" }),
    );
    await expect(factory!.load(empty)).resolves.toStrictEqual(chunk);
    await expect(custom!.load(empty)).resolves.toStrictEqual(chunk);
  });

  it("rejects truncated chunks, foreign FXP files and inconsistent sizes", async () => {
    fixture("Nexus Library/Presets/Bad.fxp", "short");
    const file = fixture("Nexus Library/Presets/Good.fxp", fxp());
    const [preset] = await auPresets("nexus", paths);

    expect(preset?.name).toBe("Good");
    writeFileSync(file, "short");
    await expect(preset!.load(empty)).rejects.toThrow("Invalid Nexus");

    for (const offset of [0, 4, 8, 16, 56, 60]) {
      const bytes = fxp();

      bytes[offset] = 1;
      writeFileSync(file, bytes);
      await expect(preset!.load(empty)).rejects.toThrow("Invalid Nexus");
    }
  });
});

describe("Vital", () => {
  const source = '{"preset_name":"Test","settings":{"osc_1_transpose":12}}';

  it("uses the configured library and metadata, preserving JSON with one NUL", async () => {
    const file = fixture("Synth/Custom/Presets/Test.vital", source + " \n\0\0");

    fixture(
      support + "/vital/Vital.config",
      JSON.stringify({ data_directory: join(paths.home, "Synth") }),
    );
    fixture(
      support + "/vital/Vital.library",
      JSON.stringify({
        style_cache: { [file]: "Pad" },
        author_cache: { [file]: "Artist" },
      }),
    );
    const [preset] = await auPresets("vital", paths);

    expect(preset).toStrictEqual(
      expect.objectContaining({
        name: "Test",
        bank: "Custom",
        tags: ["Pad", "Artist"],
      }),
    );
    await expect(preset!.load(empty)).resolves.toStrictEqual(
      Buffer.from(source + "\0"),
    );
  });

  it("loads from Music/Vital without a cache and rejects invalid presets", async () => {
    const file = fixture("Music/Vital/Sound.vital", source);
    const [preset] = await auPresets("vital", paths);

    expect(preset?.bank).toBe("Vital");
    await expect(preset!.load(empty)).resolves.toStrictEqual(
      Buffer.from(source + "\0"),
    );

    for (const bad of [
      "[]",
      "{}",
      '{"settings":[]}',
      "invalid",
      source + "\0more",
    ]) {
      writeFileSync(file, bad);
      await expect(preset!.load(empty)).rejects.toThrow(/Invalid Vital|JSON/);
    }
  });
});

describe("EZdrummer", () => {
  const config = "A & B/EZX3_TestRoom/ezd3presetconf";
  const old = Buffer.from("before\nSAMPLER {\nHQ {\nold\n}\n}\nafter\n\0");
  const body = [
    '"Mix" "Main Mix" {',
    "EZD3fp",
    "version 5",
    'EZX "EZX3_TestRoom"',
    "kit {",
    "nested {",
    "}",
    "}",
    'instbox 3 "Kick" {',
    "level 0.5",
    "}",
    "mixer {",
    "gain 1",
    "}",
    "}",
  ].join("\n");

  beforeEach(() => {
    const source = join(paths.home, "A & B").replaceAll("&", "&amp;");

    fixture(
      "shared/Toontrack/Preferences/com.toontrack.superior.auezdrummer.plist",
      "<key>SourcePath</key>\n<string>" + source + "</string>",
    );
  });

  it("keeps other state, strips kit metadata and rewrites instrument labels", async () => {
    fixture(
      config,
      [
        body,
        body.replace('"Mix" "Main Mix"', '"Alternate"'),
        body.replace("version 5", "version 6"),
        body.replace('"Mix" "Main Mix"', "invalid"),
      ].join("\n"),
    );
    fixture("A & B/EZX3_Corrupt/ezd3presetconf", Buffer.from([255]));
    fixture("A & B/Other/ezd3presetconf", body);
    const presets = await auPresets("ezdrummer", paths);

    expect(presets.map((p) => p.name)).toStrictEqual(["Main Mix", "Alternate"]);
    expect(presets[0]?.bank).toBe("Test Room");
    await expect(presets[0]!.load(old)).resolves.toStrictEqual(
      Buffer.from(
        [
          "before",
          "SAMPLER {",
          "HQ {",
          'soundlib "EZX3_TestRoom"',
          "mastervol 1",
          "mastervol2 1",
          "}",
          "instbox 3 {",
          "level 0.5",
          "}",
          "mixer {",
          "gain 1",
          "}",
          "}",
          "after",
          "\0",
        ].join("\n"),
      ),
    );
  });

  it("rejects missing blocks, incomplete presets and removed entries", async () => {
    const file = fixture(config, body);
    const [preset] = await auPresets("ezdrummer", paths);

    await expect(preset!.load(empty)).rejects.toThrow(
      "Invalid Toontrack state",
    );
    await expect(preset!.load(Buffer.from("SAMPLER {"))).rejects.toThrow(
      "Incomplete",
    );

    for (const bad of [
      body.slice(0, -1),
      body.replace("mixer", "other"),
      body.replace("instbox", "other"),
      "gone",
    ]) {
      writeFileSync(file, bad);
      await expect(preset!.load(old)).rejects.toThrow(/Toontrack|EZdrummer/);
    }
  });
});

describe("EZkeys 2", () => {
  const file = "Keys/EZK2-SessionGrand/Configs";
  const sampler = [
    '"Main" DEFAULT {',
    'soundlib "EZK2-SessionGrand"',
    "drums {",
    'sticks  "Drumsticks"',
    'kicktool "Felt"',
    "crmat 1",
    '"Piano" "Fazi"',
    "}",
    "mixer {",
    "gain 1",
    "}",
    "macros {",
    "}",
    "}",
  ].join("\n");
  const state = Buffer.from("SAMPLER {\nold\n}\nSongTrack 0 {\n}\n\0");

  function archive(text: string) {
    const header = Buffer.alloc(64);

    header.write("ttfs");
    header.writeUInt32LE(2, 16);
    header.writeUInt32LE(64, 20);
    header.write("kitconf", 28);
    header.writeUInt32LE(64, 36);
    header.writeUInt32LE(Buffer.byteLength(text), 40);
    header.write("samplerpresetconf", 44);

    return Buffer.concat([header, Buffer.from(text)]);
  }

  beforeEach(() => {
    fixture(
      "shared/Toontrack/Preferences/com.toontrack.ezkeys.plist",
      "<key>SoundPath</key><string>" + join(paths.home, "Keys") + "</string>",
    );
  });

  it("reads the TTFS directory and preserves the song track across both setup formats", async () => {
    const alternate = sampler
      .replace('"Main" DEFAULT', '"Alternate"')
      .replace(/drums \{[^}]*crmat 1/, "instrumentsetup {");

    fixture(
      file,
      archive(
        sampler + "\n" + alternate + '\ninvalid\nsoundlib "EZK2-SessionGrand"',
      ),
    );
    fixture("Keys/EZK-UPRIGHT/Configs", archive(sampler));
    const presets = await auPresets("ezkeys", paths);

    expect(presets.map((p) => p.name)).toStrictEqual(["Main", "Alternate"]);
    expect(presets[0]?.bank).toBe("EZkeys 2 Session Grand");

    for (const preset of presets) {
      await expect(preset.load(state)).resolves.toStrictEqual(
        Buffer.from(
          [
            "SAMPLER {",
            'soundlib "EZK2-SessionGrand" "EZkeys 2 Session Grand"',
            "instrumentsetup {",
            '"Piano" "Fazi"',
            "}",
            "mixer {",
            "gain 1",
            "}",
            "macros {",
            "}",
            "}",
            "SongTrack 0 {",
            "}",
            "\0",
          ].join("\n"),
        ),
      );
    }
  });

  it("refuses truncated archives and malformed instrument setups", async () => {
    fixture(file, "not TTFS");
    await expect(auPresets("ezkeys", paths)).resolves.toStrictEqual([]);
    fixture(file, archive(sampler).subarray(0, 65));
    await expect(auPresets("ezkeys", paths)).resolves.toStrictEqual([]);
    fixture(file, archive(sampler.replace("drums", "other")));
    const [preset] = await auPresets("ezkeys", paths);

    await expect(preset!.load(state)).rejects.toThrow("Invalid EZkeys");
  });
});

describe("Omnisphere", () => {
  const engine = "<SynthEngine>New</SynthEngine>";
  const patch = "<AmberPart>" + engine + "</AmberPart>";
  const part =
    "<SynthSubEngine><SynthEngine>Old</SynthEngine></SynthSubEngine>";
  const state = Buffer.from("before" + part + part + "after");
  const location = steam + "/Factory/Studio.db";

  function bank() {
    return [
      "<FileSystem>",
      '<DIR name="Synths &amp; Keys">',
      '<FILE name="First.prt_omn" offset="0" size="999999999"/>',
      '<FILE name="Missing.prt_omn" offset="9007199254740991" size="1"/>',
      '<FILE name="Past end.prt_omn" offset="99" size="20"/>',
      '<FILE name="Readme.txt" offset="0" size="4"/>',
      '<FILE name="Münch&#39;s.prt_omn" offset="4" size="' +
        patch.length +
        '"/>',
      "</DIR>",
      "</FileSystem>",
      "skip" + patch,
    ].join("\n");
  }

  it("reads byte offsets, decodes names and changes only part one", async () => {
    const file = fixture(location, bank());
    const presets = await auPresets("omnisphere", paths);

    expect(presets).toHaveLength(1);
    expect(presets[0]).toStrictEqual(
      expect.objectContaining({
        name: "Münch's",
        bank: "Studio",
        tags: ["Synths & Keys"],
      }),
    );
    await expect(presets[0]!.load(state)).resolves.toStrictEqual(
      Buffer.from(state.toString().replace("Old", "New")),
    );
    writeFileSync(file, "changed");
    await expect(presets[0]!.load(state)).rejects.toThrow("library changed");
  });

  it("loads loose patches using the older tag spelling", async () => {
    const spaced = "<SynthEngine >New</SynthEngine>";

    fixture(
      steam + "/Custom/Bass/Test.prt_omn",
      "<AmberPart >\n" + spaced + "\n </AmberPart>",
    );
    const [preset] = await auPresets("omnisphere", paths);

    expect(preset).toStrictEqual(
      expect.objectContaining({ name: "Test", bank: "Custom", tags: ["Bass"] }),
    );
    await expect(preset!.load(state)).resolves.toStrictEqual(
      Buffer.from(
        state.toString().replace("<SynthEngine>Old</SynthEngine>", spaced),
      ),
    );
  });

  it("skips unusable banks and refuses malformed states and patches", async () => {
    fixture(location, "invalid");
    fixture(
      steam + "/BadEncoding.db",
      Buffer.concat([
        Buffer.from("<FileSystem>\n"),
        Buffer.from([255]),
        Buffer.from("</FileSystem>\n"),
      ]),
    );
    fixture(steam + "/Other.txt", "ignored");
    fixture(
      steam + "/Unclosed.db",
      bank().replace("</DIR>", "").replace("&#39;", "&#9999999;"),
    );
    fixture(steam + "/Unopened.db", bank().replace("<DIR", "<BAD"));
    fixture(
      steam + "/Deep.db",
      bank().replace("<DIR", '<DIR name="A">\n'.repeat(16) + "<DIR"),
    );
    const file = fixture(steam + "/Test.prt_omn", patch);
    const presets = await auPresets("omnisphere", paths);

    expect(presets).toHaveLength(1);
    await expect(presets[0]!.load(empty)).rejects.toThrow("Omnisphere");
    await expect(presets[0]!.load(Buffer.from(engine))).rejects.toThrow(
      "Omnisphere",
    );

    for (const bad of [
      engine,
      patch.replace("</SynthEngine>", ""),
      patch.replace("New", engine),
      "invalid",
    ]) {
      writeFileSync(file, bad);
      await expect(presets[0]!.load(state)).rejects.toThrow("Omnisphere");
    }
  });
});
