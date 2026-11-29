// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { mpeParamBoxes } from "./mpe-param-boxes.ts";

/** The device's file name, which is also the name Live's browser shows. */
export const MPE_ADAPTER_FILE = "PPal MPE Adapter.amxd";

/** `mmmm`, a Max MIDI effect, as the project block spells it. */
const MIDI_EFFECT_TYPE = 0x6d6d6d6d;

type Box = Record<string, unknown>;

/**
 * Build the MPE adapter .amxd from its code. The whole patch is generated, so
 * there is nothing to edit in Max.
 *
 * @param code - adapter.js source, embedded in the device's v8.codebox
 * @returns The device file
 */
export function buildMpeAdapterDevice(code: string): Buffer {
  const patcher = {
    fileversion: 1,
    appversion: {
      major: 9,
      minor: 1,
      revision: 5,
      architecture: "x64",
      modernui: 1,
    },
    classnamespace: "box",
    rect: [100, 100, 800, 400],
    openrect: [0, 0, 0, 169],
    openinpresentation: 1,
    default_fontsize: 10,
    default_fontname: "Arial Bold",
    gridsize: [8, 8],
    boxes: boxes(code).map((box) => ({ box })),
    lines: [cord("midiin", "code"), cord("code", "midiout")],
    dependency_cache: [],
    latency: 0,
    // Without this Live sends every note on channel 1, and a bend hits them all.
    is_mpe: 1,
    minimum_live_version: "12.2",
    minimum_max_version: "9",
    // Live crashes on a project block with fields missing.
    project: {
      version: 1,
      creationdate: 3590052786,
      modificationdate: 3590052786,
      viewrect: [0, 0, 300, 500],
      autoorganize: 1,
      hideprojectwindow: 1,
      showdependencies: 1,
      autolocalize: 0,
      contents: { patchers: {} },
      layout: {},
      searchpath: {},
      detailsvisible: 0,
      amxdtype: MIDI_EFFECT_TYPE,
      readonly: 0,
      devpathtype: 0,
      devpath: ".",
      sortmode: 0,
      viewmode: 0,
      includepackages: 0,
    },
    autosave: 0,
    parameters: { parameterbanks: {}, inherited_shortname: 1 },
  };
  const body = Buffer.from(`${JSON.stringify({ patcher }, null, 2)}\n\0`);
  const header = Buffer.alloc(32);

  header.write("ampf", 0, "latin1");
  header.writeUInt32LE(4, 4);
  header.write("mmmm", 8, "latin1");
  header.write("meta", 12, "latin1");
  header.writeUInt32LE(4, 16);
  header.write("ptch", 24, "latin1");
  header.writeUInt32LE(body.length, 28);

  return Buffer.concat([header, body]);
}

function boxes(code: string): Box[] {
  return [
    object("midiin", "midiin", 1, 1, [20, 20]),
    {
      id: "code",
      maxclass: "v8.codebox",
      code,
      filename: "none",
      fontface: 0,
      fontname: "<Monospaced>",
      fontsize: 11,
      numinlets: 1,
      numoutlets: 1,
      outlettype: [""],
      patching_rect: [20, 60, 400, 80],
      saved_object_attributes: { parameter_enable: 0 },
    },
    object("midiout", "midiout", 1, 0, [20, 160]),
    {
      id: "label",
      maxclass: "comment",
      text: "Producer Pal MPE Adapter",
      numinlets: 1,
      numoutlets: 0,
      patching_rect: [20, 240, 200, 20],
      presentation: 1,
      presentation_rect: [8, 8, 160, 20],
    },
    ...mpeParamBoxes(),
  ];
}

function object(
  id: string,
  text: string,
  numinlets: number,
  numoutlets: number,
  [x, y]: [number, number],
): Box {
  return {
    id,
    maxclass: "newobj",
    text,
    numinlets,
    numoutlets,
    outlettype: Array.from({ length: numoutlets }, () => ""),
    patching_rect: [x, y, 200, 22],
  };
}

function cord(from: string, to: string): Box {
  return { patchline: { source: [from, 0], destination: [to, 0] } };
}
