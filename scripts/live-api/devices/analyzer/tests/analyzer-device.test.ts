// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readFrozenDirectory } from "../../../../build-and-release/helpers/release-package/device-freeze/frozen-body-test-helpers.ts";
import { DEVICE_DATE, type Rect } from "../../generated-device.ts";
import {
  ANALYZER_DOCS_URL,
  buildAnalyzerDevice,
  KEEP_LAST_VARNAME,
  ANALYZER_FILE,
  LOGO_FILE,
} from "../analyzer-device.ts";

interface Box {
  id: string;
  maxclass: string;
  text?: string;
  code?: string;
  varname?: string;
  parameter_enable?: number;
  presentation?: number;
  presentation_rect?: Rect;
  pic?: string;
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

const repoRoot = join(import.meta.dirname, "../../../../..");
const logo = readFileSync(join(repoRoot, "max-for-live-device", LOGO_FILE));
const device = buildAnalyzerDevice("// dsp\n", "// code\n", logo);
const files = frozenFiles(device.subarray(32));
const patcher = (
  JSON.parse(
    files.get(ANALYZER_FILE)?.data.toString("utf8").replace(/\0$/, "") ?? "",
  ) as { patcher: Patcher }
).patcher;

interface FrozenFile {
  type: string | undefined;
  flag: number | undefined;
  mdat: number | undefined;
  data: Buffer;
}

// The files inside the device, in order, by name.
function frozenFiles(body: Buffer): Map<string, FrozenFile> {
  return new Map(
    readFrozenDirectory(body).map((fields) => {
      const offset = fields.of32?.readUInt32BE(0) ?? 0;
      const size = fields.sz32?.readUInt32BE(0) ?? 0;

      return [
        fields.fnam?.toString("latin1").replace(/\0+$/, "") ?? "",
        {
          type: fields.type?.toString("latin1"),
          flag: fields.flag?.readUInt32BE(0),
          mdat: fields.mdat?.readUInt32BE(0),
          data: body.subarray(offset, offset + size),
        },
      ];
    }),
  );
}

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

describe("buildAnalyzerDevice", () => {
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

  it("carries the logo inside the one file and shows it", () => {
    // Meta 7 and this magic mark a frozen device, which Max reads files from.
    expect(device.readUInt32LE(20)).toBe(7);
    expect(device.toString("latin1", 32, 36)).toBe("mx@c");
    expect([...files.keys()]).toStrictEqual([ANALYZER_FILE, LOGO_FILE]);
    // 0x11 is the flag Max puts on the main patcher.
    expect(files.get(ANALYZER_FILE)).toStrictEqual(
      expect.objectContaining({ type: "JSON", flag: 0x11 }),
    );
    expect(files.get(LOGO_FILE)).toStrictEqual(
      expect.objectContaining({ type: "svg ", flag: 0 }),
    );
    expect(patcher).not.toHaveProperty("dependency_cache");
    expect(files.get(LOGO_FILE)?.data.equals(logo)).toBe(true);
    expect(box(patcher, "logo")).toStrictEqual(
      expect.objectContaining({
        maxclass: "fpic",
        pic: LOGO_FILE,
        presentation: 1,
      }),
    );
  });

  it("dates its files with a fixed time, since an install compares bytes", () => {
    expect(DEVICE_DATE).toBe(3_590_052_786);
    expect([...files.values()].map(({ mdat }) => mdat)).toStrictEqual([
      DEVICE_DATE,
      DEVICE_DATE,
    ]);
  });

  it("shows its name over three lines", () => {
    const title = box(patcher, "title");

    expect(title.presentation).toBe(1);
    expect(title.text).toBe("Producer Pal\nAudio\nAnalyzer");
  });

  it("links to its docs with a button that is not a Live parameter", () => {
    expect(box(patcher, "docs")).toStrictEqual(
      expect.objectContaining({
        maxclass: "textbutton",
        parameter_enable: 0,
        presentation: 1,
      }),
    );
    expect(box(patcher, "opendocs")).toStrictEqual(
      expect.objectContaining({
        maxclass: "message",
        text: `;\rmax launchbrowser ${ANALYZER_DOCS_URL}`,
      }),
    );
    expect(cords(patcher)).toContain("docs:0->opendocs:0");
  });

  it("links to a docs heading that exists", () => {
    const { origin, pathname, hash } = new URL(ANALYZER_DOCS_URL);
    const page = readFileSync(join(repoRoot, `docs${pathname}.md`), "utf8");

    expect(origin).toBe("https://producer-pal.org");
    expect(page).toContain(`{${hash}}`);
  });

  it("keeps its face within Live's device height, with nothing overlapping", () => {
    const rects = patcher.boxes.flatMap(({ box: b }) =>
      b.presentation_rect == null ? [] : [b.presentation_rect],
    );

    expect(rects).toHaveLength(5);

    for (const [i, [x, y, w, h]] of rects.entries()) {
      expect(y + h).toBeLessThanOrEqual(169);

      for (const [x2, y2, w2, h2] of rects.slice(i + 1)) {
        const apart =
          x + w <= x2 || x2 + w2 <= x || y + h <= y2 || y2 + h2 <= y;

        expect(apart, `${x},${y} and ${x2},${y2}`).toBe(true);
      }
    }
  });

  it("is wide enough for Live's title bar to show the whole name", () => {
    const rightEdges = patcher.boxes.flatMap(({ box: b }) =>
      b.presentation_rect == null
        ? []
        : [b.presentation_rect[0] + b.presentation_rect[2]],
    );

    expect(Math.max(...rightEdges)).toBe(190);
  });
});
