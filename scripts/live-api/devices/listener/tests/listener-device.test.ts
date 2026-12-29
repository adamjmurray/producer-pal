// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { buildListenerDevice, KEEP_LAST_VARNAME } from "../listener-device.ts";

interface Box {
  id: string;
  maxclass: string;
  text?: string;
  code?: string;
  varname?: string;
  parameter_enable?: number;
  presentation?: number;
  saved_attribute_attributes?: { valueof: Record<string, unknown> };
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

  it("tells the gen~ where the song is without going through the script", () => {
    expect(box(patcher, "ramp").text).toBe("plugphasor~");
    expect(box(patcher, "sync").text).toBe("plugsync~");
    expect(box(patcher, "beats").text).toBe("prepend beats");
    expect(cords(patcher)).toStrictEqual(
      expect.arrayContaining([
        "ramp:0->dsp:2",
        "sync:6->beats:0",
        "beats:0->dsp:0",
      ]),
    );
    expect(cords(patcher)).not.toContain("beats:0->code:0");
  });

  it("embeds the DSP in the gen~ and the script in the v8.codebox", () => {
    const gen = box(patcher, "dsp").patcher;

    expect(gen?.classnamespace).toBe("dsp.gen");
    expect(gen && box(gen, "gcode").code).toBe("// dsp\n");
    expect(gen && cords(gen)).toStrictEqual([
      "gin1:0->gcode:0",
      "gin2:0->gcode:1",
      "gin3:0->gcode:2",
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

  it("has a saved Keep Last toggle on the device face, on by default", () => {
    const toggle = box(patcher, KEEP_LAST_VARNAME);

    expect(toggle).toStrictEqual(
      expect.objectContaining({
        maxclass: "live.toggle",
        varname: KEEP_LAST_VARNAME,
        parameter_enable: 1,
        presentation: 1,
      }),
    );
    expect(toggle.saved_attribute_attributes?.valueof).toStrictEqual(
      expect.objectContaining({
        parameter_longname: "Keep Last",
        parameter_initial_enable: 1,
        parameter_initial: [1],
      }),
    );
    expect(box(patcher, "keeplastlabel").text).toBe("Keep Last");
  });
});
