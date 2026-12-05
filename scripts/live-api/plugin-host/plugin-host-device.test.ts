// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildPluginHostDevice,
  type DeviceType,
  extractTemplate,
  extractWrapperCode,
  templateDevice,
} from "./plugin-host-device.ts";

const dir = join(
  import.meta.dirname,
  "../../../max-for-live-device/plugin-host",
);
const CODE = "const SLOT_COUNT = 4;\n";

function amxd(patcher: string): Buffer {
  const body = Buffer.from(`{"patcher": ${patcher}}\0`);
  const header = Buffer.alloc(32);

  header.write("ampf", 0, "latin1");
  header.write("ptch", 24, "latin1");
  header.writeUInt32LE(body.length, 28);

  return Buffer.concat([header, body]);
}

function parse(file: Buffer): {
  patcher: {
    boxes: { box: Record<string, unknown> & { id: string; code?: string } }[];
    lines: {
      patchline: { source: [string, number]; destination: [string, number] };
    }[];
    project: unknown;
  };
} {
  return JSON.parse(file.toString("utf8", 32).replace(/\0$/, ""));
}

// 20.0 checks numbers keep their source text
const stale = amxd(`{
  "boxes": [
    { "box": { "id": "code", "maxclass": "v8.codebox", "code": "old" } },
    { "box": { "id": "slotdial999", "maxclass": "live.dial" } },
    { "box": { "id": "pluginname", "maxclass": "live.comment", "text": "old" } },
    { "box": { "id": "slotlist", "maxclass": "live.comment", "text": "old" } },
    { "box": { "id": "vst", "maxclass": "newobj", "presentation": 1, "presentation_rect": [4, 4, 220, 40] } },
    { "box": { "id": "vststate", "maxclass": "newobj", "text": "pattr vststate @parameter_enable 1 @thru 2" } },
    { "box": { "id": "vstmirror", "maxclass": "newobj", "text": "pattr vstmirror @bindto vst" } },
    { "box": { "id": "other", "maxclass": "newobj", "patching_rect": [20.0, 1.5] } }
  ],
  "lines": [
    { "patchline": { "source": ["slotdial999", 0], "destination": ["code", 0] } },
    { "patchline": { "source": ["openprep", 0], "destination": ["code", 0] } },
    { "patchline": { "source": ["other", 0], "destination": ["code", 0] } },
    { "patchline": { "source": ["vststate", 0], "destination": ["vstmirror", 0] } },
    { "patchline": { "source": ["vstmirror", 0], "destination": ["other", 0] } }
  ],
  "project": { "searchpath": {} }
}`);

// The stale device, rebuilt: its patcher, a box by id, and cords as "from>to"
function builtStale() {
  const { patcher } = parse(buildPluginHostDevice(stale, CODE));

  return {
    patcher,
    box: (id: string) => patcher.boxes.find((b) => b.box.id === id)?.box,
    cords: patcher.lines.map(
      (l) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`,
    ),
  };
}

describe("the committed templates", () => {
  it.each<[string, DeviceType]>([
    ["PPal Plug-in Effect.maxpat", "effect"],
    ["PPal Plug-in Instrument.maxpat", "instrument"],
  ])(
    "%s holds nothing the build makes (run npm run plugin-host:build -- --extract)",
    (file, type) => {
      const template = readFileSync(join(dir, file), "utf8");
      const code = readFileSync(join(dir, "wrapper.js"), "utf8");
      const built = buildPluginHostDevice(templateDevice(template, type), code);

      expect(extractTemplate(built)).toBe(template);
    },
  );
});

describe("extractTemplate", () => {
  it("drops the code and the generated boxes and cords, keeping the rest", () => {
    const template = extractTemplate(buildPluginHostDevice(stale, CODE));
    const { patcher } = JSON.parse(template) as ReturnType<typeof parse>;

    expect(patcher.boxes.map((b) => b.box.id)).toStrictEqual([
      "code",
      "vst",
      "vststate",
      "other",
    ]);
    expect(patcher.boxes[0]?.box.code).toBe("");
    expect(patcher.lines).toHaveLength(1);
    expect(patcher.project).toStrictEqual({ searchpath: {} });
    expect(template).toContain("20.0");
    expect(template.endsWith("}\n")).toBe(true);
  });
});

describe("templateDevice", () => {
  it.each<[DeviceType, string]>([
    ["effect", "aaaa"],
    ["instrument", "iiii"],
  ])("wraps a template as an %s device", (type, code) => {
    const template = extractTemplate(stale);
    const device = templateDevice(template, type);

    expect(device.toString("latin1", 0, 4)).toBe("ampf");
    expect(device.toString("latin1", 8, 16)).toBe(`${code}meta`);
    expect(extractTemplate(device)).toBe(template);
    expect(
      buildPluginHostDevice(device, CODE)
        .subarray(32)
        .equals(buildPluginHostDevice(stale, CODE).subarray(32)),
    ).toBe(true);
  });
});

describe("buildPluginHostDevice", () => {
  it("replaces the code and stale slot boxes, keeping everything else", () => {
    const built = buildPluginHostDevice(stale, CODE);
    const { patcher } = parse(built);
    const ids = patcher.boxes.map((b) => b.box.id);

    expect(patcher.boxes[0]?.box.code).toBe("const SLOT_COUNT = 128;\n");
    expect(ids).not.toContain("slotdial999");
    expect(ids).not.toContain("slotlist");
    expect(ids).toContain("slotdial128");
    expect(ids.filter((id) => id === "vstslots")).toHaveLength(1);
    // other>code, 3 per slot, slotroute>vst, the ready signal's 2, the panel's
    expect(patcher.lines).toHaveLength(1 + 128 * 3 + 1 + 2 + 4 + 16 * 2);
    expect(patcher.project).toStrictEqual({ searchpath: {} });
    expect(built.readUInt32LE(28)).toBe(built.length - 32);
    expect(built.toString()).toMatch(/\[\s+20\.0,\s+1\.5\s+\]/);
    expect(built.toString()).toContain('"parameter_longname": "Slot 001"');
    expect(buildPluginHostDevice(built, CODE).equals(built)).toBe(true);
  });

  it("tells the code when the device has loaded", () => {
    const { patcher, box, cords } = builtStale();

    expect(box("liveready")?.text).toBe("live.thisdevice");
    expect(box("livereadyprep")?.text).toBe("prepend liveready");
    expect(cords).toContain("liveready>livereadyprep");
    expect(cords).toContain("livereadyprep>code");
    expect(patcher.boxes.filter((b) => b.box.id === "liveready")).toHaveLength(
      1,
    );
  });

  it("owns the name, the Open button and its cords, and hides vst~", () => {
    const { patcher, box, cords } = builtStale();

    expect(box("pluginname")?.text).toBe("No plug-in loaded");
    expect(box("pluginname")?.presentation).toBe(1);
    expect(box("openeditor")).toStrictEqual(
      expect.objectContaining({
        maxclass: "live.text",
        mode: 0,
        parameter_enable: 0,
        text: "Open Plug-in",
        annotation_name: "Open Plug-in",
        annotation: "Opens the plug-in's own window.",
        presentation: 1,
      }),
    );
    expect(box("openprep")?.text).toBe("prepend openeditor");
    expect(patcher.boxes.filter((b) => b.box.id === "openprep")).toHaveLength(
      1,
    );
    expect(cords.filter((c) => c === "openprep>code")).toHaveLength(1);
    expect(cords).toContain("openeditor>openprep");
    expect(box("vst")).not.toHaveProperty("presentation");
    expect(box("vst")).not.toHaveProperty("presentation_rect");
  });

  it("adds a page of knobs, labels and a page menu that Live doesn't store or automate", () => {
    const { box, cords, patcher } = builtStale();
    const ids = patcher.boxes.map((b) => b.box.id);
    const valueof = (id: string) =>
      (box(id)?.saved_attribute_attributes as { valueof: unknown } | undefined)
        ?.valueof;

    expect(box("knob16")).toStrictEqual(
      expect.objectContaining({
        maxclass: "live.dial",
        parameter_enable: 1,
        active: 0,
        presentation: 1,
      }),
    );
    expect(box("knob17")).toBeUndefined();
    expect(box("knoblabel16")?.text).toBe("Slot 016");
    expect(box("knobname16")?.text).toBe("—");
    // Behind the whole cell, with the knob's Info View text.
    expect(box("knobhelp16")).toStrictEqual(
      expect.objectContaining({
        maxclass: "ubutton",
        hltcolor: [0, 0, 0, 0],
        presentation_rect: [452, 98, 64, 56],
        annotation: box("knob16")?.annotation,
      }),
    );
    // A later box sits behind an earlier one: in front, it would take the turns.
    expect(ids.indexOf("knobhelp16")).toBeGreaterThan(ids.indexOf("knob16"));
    expect(box("knobprep16")?.text).toBe("prepend knob 16");
    expect(valueof("knob16")).toStrictEqual(
      expect.objectContaining({ parameter_mmax: 1, parameter_invisible: 2 }),
    );
    expect(valueof("knobpage")).toStrictEqual(
      expect.objectContaining({
        parameter_invisible: 2,
        parameter_enum: [
          "Slots 1–16",
          "Slots 17–32",
          "Slots 33–48",
          "Slots 49–64",
          "Slots 65–80",
          "Slots 81–96",
          "Slots 97–112",
          "Slots 113–128",
        ],
      }),
    );
    expect(cords).toContain("knob16>knobprep16");
    expect(cords).toContain("knobprep16>code");
    expect(cords).toContain("knobpage>knobpageprep");
    expect(cords).toContain("knobpageprep>code");
  });

  it("lays the panel out 520 px wide: the button, the name, then the menu", () => {
    const { box } = builtStale();
    const rect = (id: string) => box(id)?.presentation_rect as number[];
    const right = (id: string) => (rect(id)[0] ?? 0) + (rect(id)[2] ?? 0);

    expect(rect("openeditor")).toStrictEqual([4, 4, 72, 16]);
    expect(rect("knobpage")).toStrictEqual([396, 4, 120, 16]);
    expect(rect("knob1")[0]).toBe(4 + (64 - 28) / 2);
    expect(right("knobname8")).toBe(516);
    expect(right("knobpage")).toBe(516);
    expect(rect("pluginname")).toStrictEqual([80, 4, 312, 16]);
  });

  it("gives every control Info View text, on the box and its parameter", () => {
    const { box } = builtStale();
    const valueof = (id: string) =>
      (box(id)?.saved_attribute_attributes as { valueof: unknown } | undefined)
        ?.valueof;

    expect(box("knobpage")).toStrictEqual(
      expect.objectContaining({
        annotation_name: "Knob Page",
        annotation: "Picks which parameters the knobs show.",
      }),
    );
    expect(valueof("knobpage")).toStrictEqual(
      expect.objectContaining({
        parameter_annotation_name: "Knob Page",
        parameter_info: box("knobpage")?.annotation,
      }),
    );

    for (const i of [1, 16]) {
      expect(box(`knob${i}`)).toStrictEqual(
        expect.objectContaining({ annotation_name: "Automation Slot" }),
      );
      expect(valueof(`knob${i}`)).toStrictEqual(
        expect.objectContaining({
          parameter_annotation_name: "Automation Slot",
          parameter_info: box("knob1")?.annotation,
        }),
      );
    }

    expect(box("knob1")?.annotation).toMatch(/Producer Pal assigns/);
    expect(box("pluginname")?.annotation_name).toBe("Plug-in");
    // The button isn't a parameter, so it has no parameter block.
    expect(box("openeditor")).not.toHaveProperty("saved_attribute_attributes");
  });

  // A bare 0/1 range or the default Int unit style snaps the dial to 0 or 1.
  it.each(["knob16", "slotdial4"])("gives %s a float range", (id) => {
    const text = buildPluginHostDevice(stale, CODE).toString("utf8");
    const start = text.indexOf(`"id": "${id}"`);
    const valueof = text.slice(start, text.indexOf("}", start));

    expect(start).toBeGreaterThan(-1);
    expect(valueof).toContain('"parameter_mmin": 0.0');
    expect(valueof).toContain('"parameter_mmax": 1.0');
    expect(valueof).toContain('"parameter_unitstyle": 1');
  });

  it("keeps the panel inside Live's 169 px device height", () => {
    const { patcher } = parse(buildPluginHostDevice(stale, CODE));
    const bottoms = patcher.boxes
      .map((b) => b.box.presentation_rect as number[] | undefined)
      .filter((r) => r != null)
      .map(([, y, , h]) => (y ?? 0) + (h ?? 0));

    expect(Math.max(...bottoms)).toBeLessThanOrEqual(169);
  });

  it("cuts vststate off from vst~", () => {
    const { patcher } = parse(buildPluginHostDevice(stale, CODE));
    const box = patcher.boxes.find((b) => b.box.id === "vststate")?.box;

    expect(box?.text).toBe("pattr vststate @parameter_enable 1");
    expect(
      patcher.lines.filter((l) => l.patchline.source[0] === "vststate"),
    ).toHaveLength(0);
  });

  it("sends the slot dials to vst~ through a speed limit and their prepends", () => {
    const { patcher } = parse(buildPluginHostDevice(stale, CODE));
    const box = (id: string) => patcher.boxes.find((b) => b.box.id === id)?.box;
    const cords = patcher.lines.map(
      ({ patchline: { source, destination } }) =>
        `${source[0]}:${source[1]}>${destination[0]}`,
    );

    expect(box("slotprep7")?.text).toBe("prepend ignore");
    expect(box("slotprep7")?.varname).toBe("slotprep7");
    expect(box("slotroute")?.text).toBe("route ignore");
    expect(box("slotlim7")?.text).toBe("speedlim 20");
    expect(cords).toContain("slotdial7:0>slotlim7");
    expect(cords).toContain("slotlim7:0>slotprep7");
    expect(cords).toContain("slotprep7:0>slotroute");
    expect(cords).toContain("slotroute:1>vst");
    expect(
      cords.filter((c) => c.startsWith("slotprep") && c.endsWith(">code")),
    ).toHaveLength(0);
  });

  it("drops vstmirror and its cords", () => {
    const { patcher } = parse(buildPluginHostDevice(stale, CODE));
    const ends = patcher.lines.flatMap((l) => [
      l.patchline.source[0],
      l.patchline.destination[0],
    ]);

    expect(patcher.boxes.map((b) => b.box.id)).not.toContain("vstmirror");
    expect(ends).not.toContain("vstmirror");
  });

  it("refuses wrapper code without one SLOT_COUNT line", () => {
    expect(() => buildPluginHostDevice(stale, "let x;")).toThrow("SLOT_COUNT");
  });

  it("refuses a file that isn't an .amxd patcher", () => {
    expect(() => buildPluginHostDevice(Buffer.alloc(40), CODE)).toThrow(
      "not an .amxd",
    );
  });
});

describe("extractWrapperCode", () => {
  it("reads the code box", () => {
    expect(extractWrapperCode(stale)).toBe("old");
  });

  it("refuses a device without a code box", () => {
    expect(() =>
      extractWrapperCode(amxd(`{ "boxes": [], "lines": [] }`)),
    ).toThrow("no v8.codebox");
  });
});
