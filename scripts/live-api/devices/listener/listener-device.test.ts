// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { buildListenerDevice } from "./listener-device.ts";

interface Box {
  id: string;
  maxclass: string;
  text?: string;
  code?: string;
  patcher?: Patcher;
}

interface Patcher {
  classnamespace: string;
  is_mpe?: number;
  project?: { amxdtype: number };
  boxes: { box: Box }[];
  lines: {
    patchline: { source: [string, number]; destination: [string, number] };
  }[];
}

const device = buildListenerDevice("// dsp\n", "// code\n");
const patcher = (
  JSON.parse(device.toString("utf8", 32).replace(/\0$/, "")) as {
    patcher: Patcher;
  }
).patcher;

function box(p: Patcher, id: string): Box {
  const found = p.boxes.find((b) => b.box.id === id)?.box;

  if (found == null) {
    throw new Error(id);
  }

  return found;
}

function cords(p: Patcher): string[] {
  return p.lines.map(
    ({ patchline: { source, destination } }) =>
      `${source.join(":")}->${destination.join(":")}`,
  );
}

describe("buildListenerDevice", () => {
  it("is a Max audio effect", () => {
    expect(device.toString("latin1", 0, 4)).toBe("ampf");
    expect(device.toString("latin1", 8, 12)).toBe("aaaa");
    expect(device.readUInt32LE(28)).toBe(device.length - 32);
    expect(patcher.project?.amxdtype).toBe(0x61616161);
    expect(patcher.is_mpe).toBe(0);
  });

  it("passes both channels through the gen~ that measures them", () => {
    expect(box(patcher, "in").text).toBe("plugin~");
    expect(box(patcher, "out").text).toBe("plugout~");
    expect(cords(patcher)).toStrictEqual(
      expect.arrayContaining([
        "in:0->dsp:0",
        "in:1->dsp:1",
        "dsp:0->out:0",
        "dsp:1->out:1",
      ]),
    );
  });

  it("embeds the DSP in the gen~ and the script in the v8.codebox", () => {
    const gen = box(patcher, "dsp").patcher;

    expect(gen?.classnamespace).toBe("dsp.gen");
    expect(gen && box(gen, "gcode").code).toBe("// dsp\n");
    expect(gen && cords(gen)).toStrictEqual([
      "gin1:0->gcode:0",
      "gin2:0->gcode:1",
      "gcode:0->gout1:0",
      "gcode:1->gout2:0",
    ]);
    expect(box(patcher, "code")).toStrictEqual(
      expect.objectContaining({
        maxclass: "v8.codebox",
        code: "// code\n",
      }),
    );
  });

  it("starts the script on load and feeds it the plug-in host bus", () => {
    expect(box(patcher, "thisdevice").text).toBe("live.thisdevice");
    expect(box(patcher, "req").text).toBe("r ppal-plugin-host-req");
    expect(cords(patcher)).toStrictEqual(
      expect.arrayContaining(["thisdevice:0->code:0", "req:0->code:0"]),
    );
  });
});
