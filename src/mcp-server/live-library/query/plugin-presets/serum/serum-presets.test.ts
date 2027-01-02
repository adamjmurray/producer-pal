// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import zlib from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openFixtureDb } from "../../../tests/fixtures/open-fixture-db.ts";
import { decodeJuce, encodeJuce } from "../juce.ts";
import { cborValue, packCbor, serumCbor } from "./helpers/serum-cbor.ts";
import { headerSize, presetHeader, serumState } from "./helpers/serum-state.ts";
import { serumPresets } from "./serum-presets.ts";

vi.mock(import("node:os"), async (original) => ({
  ...(await original()),
  homedir: vi.fn(),
}));

const originalPlatform = process.platform;
const metadata = {
  product: "Serum2",
  productVersion: "2.0.24",
  vendor: "Xfer Records",
  url: "https://xferrecords.com/",
  version: 9,
  fileType: "SerumPreset",
  presetName: "Blue",
  presetAuthor: "Solo",
  presetDescription: "Bright saw",
  tags: ["Lead"],
};

// Array with a tagged string, a float, and a map containing binary data.
const oscillator = Buffer.from("83c16161fb3ff0000000000000a1616242feed", "hex");
const parts = new Map([
  ["fileType", cborValue("SerumPreset")],
  ["product", cborValue("Serum2")],
  ["Osc", oscillator],
  ["presetName", cborValue("Old")],
  ["scalars", Buffer.from("fa3f000000", "hex")],
]);

function xfer(header: object, body = packCbor(parts)) {
  const frame = zlib.zstdCompressSync(body);
  const hash = createHash("md5").update(frame).digest("hex");
  const text = Buffer.from(JSON.stringify({ ...header, hash }));
  const start = Buffer.alloc(17);
  const format = Buffer.alloc(8);

  start.write("XferJson");
  start.writeBigUInt64LE(BigInt(text.length), 9);
  format.writeUInt32LE(body.length);
  format.writeUInt32LE(2, 4);

  return Buffer.concat([start, text, format, frame]);
}

function snapshot(product = "Serum2", editor = true) {
  const field = (component: string) => encodeJuce(xfer({ product, component }));
  const controller = editor
    ? "<IEditController>" + field("controller") + "</IEditController>"
    : "";
  const xml = Buffer.from(
    "<State><IComponent>" +
      field("processor") +
      "</IComponent>" +
      controller +
      "<Extra>π</Extra></State>",
  );
  const head = Buffer.alloc(8);

  head.write("VC2!");
  head.writeUInt32LE(xml.length, 4);

  return Buffer.concat([head, xml, Buffer.alloc(1)]);
}

function readComponent(state: Buffer, tag: string) {
  const xml = state.subarray(8, -1).toString();
  const text = xml.split("<" + tag + ">")[1]?.split("<")[0] ?? "";
  const bytes = decodeJuce(text);
  const end = 17 + Number(bytes.readBigUInt64LE(9));
  const header = JSON.parse(bytes.toString("utf8", 17, end));
  const frame = bytes.subarray(end + 8);
  const body = zlib.zstdDecompressSync(frame);

  expect(bytes.toString("utf8", 0, 9)).toBe("XferJson\0");
  expect(header.hash).toBe(createHash("md5").update(frame).digest("hex"));
  expect(bytes.readUInt32LE(end)).toBe(body.length);
  expect(bytes.readUInt32LE(end + 4)).toBe(2);

  return { header, fields: serumCbor(body) };
}

describe("Serum instrument library", () => {
  let home: string;
  let library: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "serum-presets-"));
    vi.mocked(homedir).mockReturnValue(home);
    Object.defineProperty(process, "platform", { value: "darwin" });
    library = join(home, "Custom", "Presets", "Factory", "Lead");
    mkdirSync(library, { recursive: true });
    const prefs = join(home, "Library", "Preferences", "Serum2Prefs.json");

    mkdirSync(dirname(prefs), { recursive: true });
    writeFileSync(
      prefs,
      JSON.stringify({ "Serum Presets Path": join(home, "Custom") }),
    );
  });

  afterEach(() => {
    Object.defineProperty(process, "platform", { value: originalPlatform });
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
  });

  it("indexes the active library, skipping FX, bad headers and oversized files", async () => {
    const path = join(library, "A.serumpreset");
    const huge = join(library, "Huge.SerumPreset");
    const long = xfer(metadata);

    long.writeBigUInt64LE(1000000n, 9);
    writeFileSync(path, xfer(metadata));
    writeFileSync(
      join(library, "FX.SerumPreset"),
      xfer({ ...metadata, product: "Serum2FX" }),
    );
    writeFileSync(
      join(library, "Truncated.SerumPreset"),
      xfer(metadata).subarray(0, 17),
    );
    writeFileSync(join(library, "Invalid.SerumPreset"), Buffer.alloc(17));
    writeFileSync(join(library, "Long.SerumPreset"), long);
    writeFileSync(huge, "");
    truncateSync(huge, 20 * 1024 * 1024);

    const list = await serumPresets();

    expect(list).toStrictEqual([
      {
        key: path,
        load: expect.any(Function),
        name: "Blue",
        bank: "Factory/Lead",
        tags: ["Lead"],
        searchTerms: ["Solo", "Bright saw"],
      },
    ]);
    const selected = list[0]!;

    expect(await selected.load(snapshot())).toStrictEqual(
      serumState(snapshot(), xfer(metadata)),
    );
    rmSync(path);
    await expect(selected.load(snapshot())).rejects.toThrow("Cannot read");
  });

  it("merges the browser category and tags by preset hash", async () => {
    const system = join(home, "Custom", "System");
    const preset = xfer({ ...metadata, tags: ["Lead", "Arp"] });
    const { hash } = presetHeader(preset.subarray(17, 25 + headerSize(preset)));

    writeFileSync(join(library, "Blue.SerumPreset"), preset);
    mkdirSync(system);
    const db = openFixtureDb(join(system, "presets.db"));

    db.exec(`
      CREATE TABLE Presets (preset_id INTEGER, hash TEXT, category TEXT, file_ext TEXT);
      CREATE TABLE Presets_Tags (preset_id INTEGER, tag_id INTEGER);
      CREATE TABLE Tags (tag_id INTEGER, name TEXT);
      INSERT INTO Tags VALUES (1, 'Lead'), (2, 'S2'), (3, 'Ignore');
      INSERT INTO Presets_Tags VALUES (1, 1), (1, 2), (2, 3), (3, 3);
      INSERT INTO Presets VALUES (2, 'other', '', 'SerumPreset'),
        (4, NULL, 'Drum', 'SerumPreset'), (5, 'untagged', 'Bass', 'SerumPreset');
    `);
    db.prepare(
      "INSERT INTO Presets VALUES (1, ?, 'Synth', 'SerumPreset'), (3, ?, 'Bass', 'fxp')",
    ).run(hash, hash);
    db.close();

    expect(await serumPresets()).toStrictEqual([
      expect.objectContaining({
        name: "Blue",
        category: "Synth",
        tags: ["Lead", "Arp", "S2"],
        searchTerms: ["Solo", "Bright saw"],
      }),
    ]);
  });

  it("still indexes headers if the browser database is unreadable", async () => {
    const system = join(home, "Custom", "System");

    writeFileSync(join(library, "Blue.SerumPreset"), xfer(metadata));
    mkdirSync(system);
    writeFileSync(join(system, "presets.db"), "bad database");

    expect(await serumPresets()).toStrictEqual([
      expect.objectContaining({ name: "Blue", tags: ["Lead"] }),
    ]);
  });

  it("uses the Windows default if preferences are missing", async () => {
    Object.defineProperty(process, "platform", { value: "win32" });
    vi.stubEnv("APPDATA", home);
    expect(await serumPresets()).toStrictEqual([]);

    const path = join(home, "Documents", "Xfer", "Serum 2 Presets", "Presets");

    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "Blue.SerumPreset"), xfer(metadata));
    expect(await serumPresets()).toStrictEqual([
      expect.objectContaining({ name: "Blue", bank: "Presets" }),
    ]);
  });

  it("ignores relative paths in Windows preferences", async () => {
    Object.defineProperty(process, "platform", { value: "win32" });
    vi.stubEnv("APPDATA", undefined);
    const prefs = join(home, "AppData/Roaming/Xfer/Serum 2/Serum2Prefs.json");

    mkdirSync(dirname(prefs), { recursive: true });
    writeFileSync(prefs, JSON.stringify({ "Serum Presets Path": "." }));
    expect(await serumPresets()).toStrictEqual([]);
  });

  it("defers decompressing the body until selection", async () => {
    const damaged = xfer(metadata);

    damaged.writeUInt8(0, 25 + Number(damaged.readBigUInt64LE(9)));
    writeFileSync(join(library, "Bad.SerumPreset"), damaged);

    const list = await serumPresets();

    expect(list).toHaveLength(1);
    await expect(list[0]!.load(snapshot())).rejects.toThrow("Damaged");
  });
});

describe("Serum 2 VST3 state", () => {
  it("preserves other state and keeps binary values in the right components", () => {
    const input = snapshot();
    const output = serumState(input, xfer(metadata));
    const processor = readComponent(output, "IComponent");
    const controller = readComponent(output, "IEditController");

    expect(input).toStrictEqual(snapshot());
    expect(output.toString("utf8", 0, 4)).toBe("VC2!");
    expect(output.readUInt32LE(4)).toBe(output.length - 9);
    expect(output.at(-1)).toBe(0);
    expect(output.toString()).toContain("<Extra>π</Extra>");
    expect(processor.header.component).toBe("processor");
    expect(processor.fields.get("scalars")).toStrictEqual(parts.get("scalars"));
    expect(processor.fields.has("Osc")).toBe(false);
    expect(processor.fields.has("fileType")).toBe(false);
    expect(controller.header).toStrictEqual(
      expect.objectContaining({
        component: "controller",
        presetName: "Blue",
        presetAuthor: "Solo",
      }),
    );
    expect(controller.fields.get("Osc")).toStrictEqual(oscillator);
    expect(controller.fields.get("presetName")).toStrictEqual(
      Buffer.from("64426c7565", "hex"),
    );
    expect(controller.fields.get("presetHasBeenEdited")).toStrictEqual(
      Buffer.from([0xf4]),
    );
    expect(controller.fields.has("scalars")).toBe(false);
  });

  it("can replace the same state again without accumulating changes", () => {
    const preset = xfer(metadata);
    const output = serumState(snapshot(), preset);

    expect(serumState(output, preset)).toStrictEqual(output);
  });

  it("reports a missing codec on older versions of Max", () => {
    const saved = zlib.zstdDecompressSync;
    const input = snapshot();
    const preset = xfer(metadata);

    try {
      Object.defineProperty(zlib, "zstdDecompressSync", { value: undefined });
      expect(() => serumState(input, preset)).toThrow("Zstandard");
    } finally {
      Object.defineProperty(zlib, "zstdDecompressSync", { value: saved });
    }
  });

  it("rejects malformed or unrelated snapshots", () => {
    const preset = xfer(metadata);

    expect(() => serumState(Buffer.alloc(0), preset)).toThrow("Invalid Serum");
    expect(() => serumState(snapshot("Serum2FX"), preset)).toThrow("Expected");
    expect(() => serumState(snapshot("Serum2", false), preset)).toThrow(
      "Missing",
    );
  });

  it("checks format, size, and the instrument marker before conversion", () => {
    const preset = xfer(metadata);
    const end = 17 + Number(preset.readBigUInt64LE(9));

    preset.writeUInt32LE(1, end + 4);
    expect(() => serumState(snapshot(), preset)).toThrow("format");
    preset.writeUInt32LE(2, end + 4);
    preset.writeUInt32LE(1234, end);
    expect(() => serumState(snapshot(), preset)).toThrow("size");
    preset.writeUInt32LE(1, end);
    expect(() => serumState(snapshot(), preset)).toThrow(/larger than/);
    expect(() =>
      serumState(snapshot(), xfer(metadata, Buffer.from([0xa0]))),
    ).toThrow("instrument");
  });
});

describe("Serum CBOR", () => {
  it.each([
    "a0ff",
    "bf",
    "81",
    "a10000",
    "a2616100616100",
    "a161614200",
    "a16161" + "81".repeat(70),
  ])("rejects malformed or excessive data %s", (hex) => {
    expect(() => serumCbor(Buffer.from(hex, "hex"))).toThrow("Serum");
  });

  it("honors byte lengths for longer descriptions", () => {
    const values = new Map([
      ["name", cborValue("ā".repeat(20))],
      ["notes", cborValue("ā".repeat(200))],
    ]);

    expect(serumCbor(packCbor(values))).toStrictEqual(values);
    expect(() => cborValue("ā".repeat(65536))).toThrow("too large");
  });
});
