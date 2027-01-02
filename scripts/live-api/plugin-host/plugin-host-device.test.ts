// Copyright (C) Producer Pal contributors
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

      const { boxes, lines } = parse(built).patcher;

      expect(boxes.find(({ box }) => box.id === "programs")?.box.text).toBe(
        "prepend pgmname",
      );
      expect(lines.map(({ patchline }) => patchline)).toStrictEqual(
        expect.arrayContaining([
          { source: ["vst", 5], destination: ["programs", 0] },
          { source: ["programs", 0], destination: ["code", 0] },
        ]),
      );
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
    // (Open, tabs and Map, then each knob's turns and clicks)
    expect(patcher.lines).toHaveLength(1 + 128 * 3 + 1 + 2 + 6 + 16 * 6);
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

  it("adds a Map toggle, a click cord per knob cell and hidden borders", () => {
    const { box, cords, patcher } = builtStale();
    const ids = patcher.boxes.map((b) => b.box.id);

    expect(box("mapmode")).toStrictEqual(
      expect.objectContaining({
        maxclass: "live.text",
        mode: 1,
        parameter_enable: 1,
        text: "Map",
        annotation_name: "Map Mode",
        presentation: 1,
      }),
    );
    // A Hidden parameter: without parameter mode the toggle never lit.
    expect(box("mapmode")?.saved_attribute_attributes).toStrictEqual({
      valueof: expect.objectContaining({
        parameter_enum: ["off", "on"],
        parameter_type: 2,
        parameter_invisible: 2,
      }),
    });
    expect(box("mapprep")?.text).toBe("prepend mapmode");
    expect(box("knobclickprep16")?.text).toBe("prepend knobclick 16");
    expect(cords).toContain("mapmode>mapprep");
    expect(cords).toContain("mapprep>code");
    expect(cords).toContain("knobhelp16>knobclickprep16");
    expect(cords).toContain("knobclickprep16>code");
    expect(box("knobarm16")).toStrictEqual(
      expect.objectContaining({
        maxclass: "panel",
        hidden: 1,
        ignoreclick: 1,
        bgcolor: [0, 0, 0, 0],
        // Down to the panel's bottom edge, past a two-line name.
        presentation_rect: [396, 98, 56, 71],
      }),
    );
    // In front of the knob, where it shows; it ignores the mouse.
    expect(ids.indexOf("knobarm16")).toBeLessThan(ids.indexOf("knob16"));
    expect(ids.filter((id) => id === "mapmode")).toHaveLength(1);
  });

  it("adds a hidden unmap button per knob cell", () => {
    const { box, cords, patcher } = builtStale();
    const ids = patcher.boxes.map((b) => b.box.id);

    expect(box("knobunmap16")).toStrictEqual(
      expect.objectContaining({ maxclass: "ubutton", hidden: 1 }),
    );
    expect(box("knobunmapx16")).toStrictEqual(
      expect.objectContaining({
        maxclass: "live.comment",
        hidden: 1,
        text: "×",
        presentation_rect: box("knobunmap16")?.presentation_rect,
      }),
    );
    expect(box("knobunmapprep16")?.text).toBe("prepend knobunmap 16");
    expect(cords).toContain("knobunmap16>knobunmapprep16");
    expect(cords).toContain("knobunmapprep16>code");
    // In front of the cell's click catcher, so it gets its own clicks.
    expect(ids.indexOf("knobunmap16")).toBeLessThan(ids.indexOf("knobhelp16"));
  });

  it("adds a page of knobs, labels and tabs that Live doesn't store or automate", () => {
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
        presentation_rect: [396, 98, 56, 67],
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
        parameter_enum: ["1", "17", "33", "49", "65", "81", "97", "113"],
      }),
    );
    expect(cords).toContain("knob16>knobprep16");
    expect(cords).toContain("knobprep16>code");
    expect(cords).toContain("knobpage>knobpageprep");
    expect(cords).toContain("knobpageprep>code");
  });

  it("lays the panel out 456 px wide, the button first and the tabs last", () => {
    const { box } = builtStale();
    const rect = (id: string) => box(id)?.presentation_rect as number[];
    const right = (id: string) => (rect(id)[0] ?? 0) + (rect(id)[2] ?? 0);

    expect(rect("openeditor")).toStrictEqual([4, 4, 72, 16]);
    expect(rect("knobpage")).toStrictEqual([244, 4, 208, 16]);
    expect(rect("knob1")[0]).toBe(4 + (56 - 28) / 2);
    expect(right("knobname8")).toBe(452);
    expect(right("knobpage")).toBe(452);
    expect(rect("mapmode")).toStrictEqual([80, 4, 32, 16]);
    // The name row fills the gap between the buttons and the tabs.
    expect(rect("pluginname")).toStrictEqual([116, 4, 124, 16]);
  });

  it("gives every control Info View text, on the box and its parameter", () => {
    const { box } = builtStale();
    const valueof = (id: string) =>
      (box(id)?.saved_attribute_attributes as { valueof: unknown } | undefined)
        ?.valueof;

    expect(box("knobpage")).toStrictEqual(
      expect.objectContaining({
        annotation_name: "Automation Slots",
        annotation:
          "Picks which 16 automation slots the knobs show. Each tab is named for its first slot.",
      }),
    );
    expect(valueof("knobpage")).toStrictEqual(
      expect.objectContaining({
        parameter_annotation_name: "Automation Slots",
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

    expect(box("knob1")?.annotation).toMatch(/by Producer Pal or with Map/);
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

describe("a device generated for one plug-in", () => {
  const code = "const SLOT_COUNT = 4;\nconst BAKED = null;\n";
  const baked = {
    load: { file: "Plug" },
    slots: [
      { name: "Cutoff", index: 7, value: 0.25, label: "Cut" },
      { name: "Resonance", index: 9 },
    ],
    pages: [{ name: "Filter", first: 1, count: 2 }],
  };

  function built() {
    const { patcher } = parse(buildPluginHostDevice(stale, code, baked));

    return (id: string) => patcher.boxes.find((b) => b.box.id === id)?.box;
  }

  const valueof = (box: Record<string, unknown> | undefined) =>
    (
      box as {
        saved_attribute_attributes: { valueof: Record<string, unknown> };
      }
    ).saved_attribute_attributes.valueof;

  it("names a dial for each param and starts it at the param's value", () => {
    const box = built();

    expect(valueof(box("slotdial1"))).toStrictEqual(
      expect.objectContaining({
        parameter_longname: "Cutoff",
        parameter_initial: [0.25],
      }),
    );
    expect(valueof(box("slotdial2"))).not.toHaveProperty("parameter_initial");
    expect(box("slotdial3")).toBeUndefined();
  });

  it("bakes the plug-in into the code", () => {
    const text = String(built()("code")?.code);

    expect(text).toContain("const SLOT_COUNT = 2;");
    expect(text).toContain(
      `const BAKED = ${JSON.stringify({
        load: baked.load,
        slots: {
          "1": { index: 7, name: "Cutoff", label: "Cut" },
          "2": { index: 9, name: "Resonance" },
        },
        pages: baked.pages,
      })};`,
    );
  });

  it("bakes names with replacement patterns (`$$`, `$&`) as they are", () => {
    const names = ["Price $$ and $&", "Back $` tick $' quote"];
    const { patcher } = parse(
      buildPluginHostDevice(stale, code, {
        ...baked,
        slots: names.map((name, i) => ({ name, index: i })),
      }),
    );
    const text = String(
      patcher.boxes.find((b) => b.box.id === "code")?.box.code,
    );
    const line = text.split("\n").find((l) => l.startsWith("const BAKED = "));
    const data = JSON.parse(String(line).slice(14, -1)) as {
      slots: Record<string, { name: string }>;
    };

    expect(Object.values(data.slots).map((s) => s.name)).toStrictEqual(names);
  });

  it("pages its knobs with a menu, in wider cells", () => {
    const box = built();

    expect(box("knobpage")?.maxclass).toBe("live.menu");
    expect(valueof(box("knobpage")).parameter_enum).toStrictEqual(["Filter"]);
    expect(box("knobpage")?.presentation_rect).toStrictEqual([396, 4, 120, 16]);
    expect(box("knobhelp16")?.presentation_rect).toStrictEqual([
      452, 98, 64, 56,
    ]);
    // Its slots are fixed: no Map toggle.
    expect(box("mapmode")).toBeUndefined();
    expect(box("knobarm1")).toBeUndefined();
    expect(box("knobclickprep1")).toBeUndefined();
    expect(box("knobunmap1")).toBeUndefined();
  });

  it("names the default pages for their slots", () => {
    const { patcher } = parse(
      buildPluginHostDevice(stale, code, { ...baked, pages: undefined }),
    );
    const menu = patcher.boxes.find((b) => b.box.id === "knobpage")?.box;

    expect(valueof(menu).parameter_enum).toStrictEqual(["Slots 1–2"]);
  });

  it("needs the code's BAKED line", () => {
    expect(() => buildPluginHostDevice(stale, CODE, baked)).toThrow(
      "wrapper.js needs one 'const BAKED = null;' line",
    );
  });
});
