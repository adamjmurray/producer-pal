// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildMpeAdapterDevice,
  MPE_ADAPTER_FILE,
} from "./mpe-adapter-device.ts";
import { BEND_RANGE_NAME, mpeParamName } from "./mpe-param-boxes.ts";

const dir = join(
  import.meta.dirname,
  "../../../max-for-live-device/mpe-adapter",
);

interface Valueof {
  parameter_longname: string;
  parameter_shortname: string;
  parameter_type: number;
  parameter_mmin: number;
  parameter_mmax: number;
  parameter_initial: number[];
  parameter_initial_enable: number;
}

interface Box {
  id: string;
  code?: string;
  varname?: string;
  presentation?: number;
  saved_attribute_attributes?: { valueof: Valueof };
}

interface Patcher {
  is_mpe: number;
  boxes: { box: Box }[];
  lines: { patchline: { source: string[]; destination: string[] } }[];
}

function parse(file: Buffer): Patcher {
  return (
    JSON.parse(file.toString("utf8", 32).replace(/\0$/, "")) as {
      patcher: Patcher;
    }
  ).patcher;
}

const patcher = parse(buildMpeAdapterDevice("// code\n"));
const params = new Map(
  patcher.boxes
    .map(({ box }) => box)
    .filter((box) => box.saved_attribute_attributes != null)
    .map((box) => [
      box.saved_attribute_attributes?.valueof.parameter_longname,
      box,
    ]),
);

function param(name: string): Box & { valueof: Valueof } {
  const box = params.get(name);

  if (box?.saved_attribute_attributes == null) {
    throw new Error(name);
  }

  return { ...box, valueof: box.saved_attribute_attributes.valueof };
}

describe("buildMpeAdapterDevice", () => {
  it("writes an MPE MIDI effect with the code embedded", () => {
    const file = buildMpeAdapterDevice("// code\n");

    expect(file.toString("latin1", 0, 12)).toBe("ampf\u0004\0\0\0mmmm");
    expect(file.readUInt32LE(28)).toBe(file.length - 32);
    expect(patcher.is_mpe).toBe(1);
    expect(patcher.boxes.map((b) => b.box.code).filter(Boolean)).toStrictEqual([
      "// code\n",
    ]);
  });

  it("wires MIDI through the code and nothing else", () => {
    expect(
      patcher.lines.map(({ patchline: { source, destination } }) => [
        source[0],
        destination[0],
      ]),
    ).toStrictEqual([
      ["midiin", "code"],
      ["code", "midiout"],
    ]);
  });

  it("has a bend, pressure and slide param per pitch, plus Bend Range", () => {
    expect(params.size).toBe(128 * 3 + 1);

    for (const [name, box] of params) {
      const { valueof } = param(name ?? "");

      expect(valueof.parameter_shortname).toBe(name);
      expect(valueof.parameter_initial_enable).toBe(1);
      expect(box.varname).toBe(box.id);
    }
  });

  it("names params as Producer Pal names notes: flats, MIDI 60 as C3", () => {
    expect(mpeParamName(0, "bend")).toBe("C-2 Bend");
    expect(mpeParamName(60, "pressure")).toBe("C3 Pressure");
    expect(mpeParamName(61, "slide")).toBe("Db3 Slide");
    expect(mpeParamName(127, "bend")).toBe("G8 Bend");
    expect(param("E3 Bend").varname).toBe("bend64");
    expect(param("Db3 Slide").varname).toBe("slide61");
  });

  it("keeps the expression params hidden, at 0, in their ranges", () => {
    const ranges = (name: string) => {
      const { valueof, presentation } = param(name);

      return [
        valueof.parameter_type,
        valueof.parameter_mmin,
        valueof.parameter_mmax,
        valueof.parameter_initial[0],
        presentation,
      ];
    };

    expect(ranges("C-2 Bend")).toStrictEqual([0, -48, 48, 0, undefined]);
    expect(ranges("G8 Pressure")).toStrictEqual([0, 0, 1, 0, undefined]);
    expect(ranges("C3 Slide")).toStrictEqual([0, 0, 1, 0, undefined]);
  });

  it("shows Bend Range on the panel: whole semitones 1 to 48, default 48", () => {
    const { valueof, presentation, varname } = param(BEND_RANGE_NAME);

    expect(varname).toBe("bendrange");
    expect(presentation).toBe(1);
    expect([
      valueof.parameter_type,
      valueof.parameter_mmin,
      valueof.parameter_mmax,
      valueof.parameter_initial[0],
    ]).toStrictEqual([1, 1, 48, 48]);
  });

  it("matches the committed device (run npm run mpe-adapter:build)", () => {
    const code = readFileSync(join(dir, "adapter.js"), "utf8");
    const committed = readFileSync(join(dir, MPE_ADAPTER_FILE));

    expect(buildMpeAdapterDevice(code).equals(committed)).toBe(true);
  });
});
