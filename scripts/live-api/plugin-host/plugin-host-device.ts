// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { isPanelBox, panelBoxes, panelLines } from "./plugin-host-panel.ts";
import {
  FLOAT_RANGE,
  type Json,
  type Patchline,
  patchCord,
  RawJson,
} from "./plugin-host-patch.ts";

const SLOTS = 128;
// Keep in step with NAME_WIDTH in wrapper.js
const NAME_WIDTH = Math.max(2, String(SLOTS).length);
const COLUMNS = 8;
const HEADER_SIZE = 32;
const CODE_BOX = "v8.codebox";
const SLOT_BOX = /^slot(dial|lim|prep)\d+$/;
// Live sends a moving slot about 670 values a second (one per audio block).
// Passing at most one per this many ms keeps the plug-in's CPU down.
const SLOT_INTERVAL_MS = 20;
const SLOT_ROUTE = "slotroute";
// A pattr bound to vst~ re-reads the plug-in's whole state on every param
// change, which glitches the audio while automation moves. The slot list was
// the panel before the knobs.
const REMOVED_BOXES = new Set(["vstmirror", "slotlist"]);
// live.thisdevice bangs once the device has loaded and Live's API is up. The
// wrapper starts its observers and its adoption timer on that, as `liveready`.
const READY = "liveready";
const READY_PREP = "livereadyprep";

export type DeviceType = "effect" | "instrument";

const TYPE_CODES: Record<DeviceType, string> = {
  effect: "aaaa",
  instrument: "iiii",
};

interface Box {
  box: Json;
}

interface Patcher {
  patcher: {
    boxes: Box[];
    lines: Patchline[];
    parameters?: unknown;
  };
}

/**
 * Rebuild one plug-in host .amxd: put the wrapper code into its v8.codebox and
 * replace the automation-slot dials, their prepends and cords, the vstslots
 * pattr and the device panel, take vst~ out of the panel, cut vststate off
 * from vst~ and drop vstmirror and the old slot list. Never touches the
 * patcher's "project" block (one missing fields crashes Live). Running it twice
 * gives the same bytes.
 *
 * @param amxd - The device file
 * @param wrapperCode - wrapper.js source; its SLOT_COUNT is set to SLOTS
 * @returns The rebuilt device file
 */
export function buildPluginHostDevice(
  amxd: Buffer,
  wrapperCode: string,
): Buffer {
  const code = setSlotCount(wrapperCode);
  const json = readPatcher(amxd);
  const p = json.patcher;
  const boxes = handMadeBoxes(p);

  for (const b of boxes) {
    if (b.box.maxclass === CODE_BOX) {
      b.box.code = code;
    }

    if (b.box.id === "vst") {
      delete b.box.presentation;
      delete b.box.presentation_rect;
    }

    // Storage only: the wrapper restores it into vst~, which can't read the
    // stored form. A cord would also reset the plug-in on every restore.
    if (b.box.id === "vststate") {
      b.box.text = "pattr vststate @parameter_enable 1";
    }
  }

  p.boxes = [...boxes, ...ownedBoxes().map((box) => ({ box }))];
  p.lines = [...handMadeLines(p), ...ownedLines()];
  p.parameters ??= { parameterbanks: {}, inherited_shortname: 1 };

  const body = Buffer.from(`${patcherText(json)}\0`);
  const header = Buffer.from(amxd.subarray(0, HEADER_SIZE));

  header.writeUInt32LE(body.length, 28);

  return Buffer.concat([header, body]);
}

/**
 * Take a built device back to its template: the patch as made in Max, with the
 * wrapper code and everything the build generates removed. Only the template is
 * committed, so a change to wrapper.js or the generated boxes never touches it.
 *
 * @param amxd - A built device file
 * @returns The template: Max patcher JSON, as text
 */
export function extractTemplate(amxd: Buffer): string {
  const json = readPatcher(amxd);
  const p = json.patcher;

  p.boxes = handMadeBoxes(p);
  p.lines = handMadeLines(p);

  for (const b of p.boxes) {
    if (b.box.maxclass === CODE_BOX) {
      b.box.code = "";
    }
  }

  return patcherText(json);
}

/**
 * Wrap a template in an .amxd header, ready for {@link buildPluginHostDevice}.
 *
 * @param template - The template's patcher JSON
 * @param type - The device type
 * @returns An unbuilt device file
 */
export function templateDevice(template: string, type: DeviceType): Buffer {
  const body = Buffer.from(`${template}\0`);
  const header = Buffer.alloc(HEADER_SIZE);

  header.write("ampf", 0, "latin1");
  header.writeUInt32LE(4, 4);
  header.write(TYPE_CODES[type], 8, "latin1");
  header.write("meta", 12, "latin1");
  header.writeUInt32LE(4, 16);
  header.write("ptch", 24, "latin1");
  header.writeUInt32LE(body.length, 28);

  return Buffer.concat([header, body]);
}

/**
 * Read the code in a device's v8.codebox.
 *
 * @param amxd - The device file
 * @returns The wrapper code
 */
export function extractWrapperCode(amxd: Buffer): string {
  const box = readPatcher(amxd).patcher.boxes.find(
    (b) => b.box.maxclass === CODE_BOX,
  );

  if (typeof box?.box.code !== "string") {
    throw new Error("no v8.codebox");
  }

  return box.box.code;
}

// Numbers keep their source text, so 20.0 stays 20.0 when written back.
function readPatcher(amxd: Buffer): Patcher {
  const tag = amxd.toString("latin1", 24, 28);

  if (tag !== "ptch" || amxd.readUInt32LE(28) !== amxd.length - HEADER_SIZE) {
    throw new Error("not an .amxd patcher");
  }

  const text = amxd.toString("utf8", HEADER_SIZE).replace(/\0+$/, "");

  return RawJson.parse(text, (_key, value, context) =>
    typeof value === "number" ? RawJson.rawJSON(context.source) : value,
  ) as Patcher;
}

function patcherText(json: Patcher): string {
  return `${JSON.stringify(json, null, 2)}\n`;
}

function handMadeBoxes(p: Patcher["patcher"]): Box[] {
  return p.boxes.filter((b) => !isOurs(b.box.id) && !isRemoved(b.box.id));
}

function handMadeLines(p: Patcher["patcher"]): Patchline[] {
  return p.lines.filter((l) => !touchesOurs(l) && !feedsVst(l));
}

function setSlotCount(code: string): string {
  const pattern = /const SLOT_COUNT = \d+;/g;

  if (code.match(pattern)?.length !== 1) {
    throw new Error("wrapper.js needs one 'const SLOT_COUNT = <n>;' line");
  }

  return code.replaceAll(pattern, `const SLOT_COUNT = ${SLOTS};`);
}

// Includes dials and prepends left by a build with more slots.
function isOurs(id: unknown): boolean {
  return (
    typeof id === "string" &&
    (id === "vstslots" ||
      id === SLOT_ROUTE ||
      id === READY ||
      id === READY_PREP ||
      isPanelBox(id) ||
      SLOT_BOX.test(id))
  );
}

function isRemoved(id: unknown): boolean {
  return typeof id === "string" && REMOVED_BOXES.has(id);
}

function touchesOurs(line: Patchline): boolean {
  const ends = [line.patchline.source[0], line.patchline.destination[0]];

  return ends.some((id) => isOurs(id) || isRemoved(id));
}

function feedsVst(line: Patchline): boolean {
  return line.patchline.source[0] === "vststate";
}

function ownedBoxes(): Json[] {
  const slots = Array.from({ length: SLOTS }, (_, i) => i + 1);

  return [
    ...slots.map(dial),
    ...slots.map(speedlim),
    ...slots.map(prepend),
    slotRoute(),
    vstslots(),
    ...readyBoxes(),
    ...panelBoxes(SLOTS, NAME_WIDTH),
  ];
}

function ownedLines(): Patchline[] {
  const slotCords = Array.from({ length: SLOTS }, (_, i) => [
    patchCord(`slotdial${i + 1}`, `slotlim${i + 1}`),
    patchCord(`slotlim${i + 1}`, `slotprep${i + 1}`),
    patchCord(`slotprep${i + 1}`, SLOT_ROUTE),
  ]).flat();

  return [
    ...slotCords,
    patchCord(SLOT_ROUTE, "vst", 1),
    patchCord(READY, READY_PREP),
    patchCord(READY_PREP, "code"),
    ...panelLines(),
  ];
}

// Names are zero-padded so Live sorts them.
function dial(n: number): Json {
  const name = `Slot ${String(n).padStart(NAME_WIDTH, "0")}`;
  const { col, row } = grid(n);

  return {
    id: `slotdial${n}`,
    maxclass: "live.dial",
    numinlets: 1,
    numoutlets: 2,
    outlettype: ["", "float"],
    parameter_enable: 1,
    varname: `slotdial${n}`,
    patching_rect: [20 + col * 50, 360 + row * 60, 44, 48],
    saved_attribute_attributes: {
      valueof: {
        parameter_longname: name,
        parameter_shortname: name,
        ...FLOAT_RANGE,
      },
    },
  };
}

// Holds the latest value and sends it when the interval ends, so the last
// value of a move always arrives.
function speedlim(n: number): Json {
  const { col, row } = grid(n);

  return {
    id: `slotlim${n}`,
    maxclass: "newobj",
    text: `speedlim ${SLOT_INTERVAL_MS}`,
    numinlets: 2,
    numoutlets: 1,
    outlettype: [""],
    patching_rect: [450 + col * 100, 600 + row * 30, 90, 22],
  };
}

function prepend(n: number): Json {
  const { col, row } = grid(n);

  return {
    id: `slotprep${n}`,
    maxclass: "newobj",
    text: "prepend ignore",
    varname: `slotprep${n}`,
    numinlets: 1,
    numoutlets: 1,
    outlettype: [""],
    patching_rect: [450 + col * 100, 180 + row * 30, 90, 22],
  };
}

// Unmapped slots send "ignore"; everything else goes on to vst~. The wrapper
// sets each slot's prepend to its param index.
function slotRoute(): Json {
  return {
    id: SLOT_ROUTE,
    maxclass: "newobj",
    text: "route ignore",
    numinlets: 1,
    numoutlets: 2,
    outlettype: ["", ""],
    patching_rect: [450, 150, 90, 22],
  };
}

function readyBoxes(): Json[] {
  return [
    {
      id: READY,
      maxclass: "newobj",
      text: "live.thisdevice",
      numinlets: 1,
      numoutlets: 3,
      outlettype: ["bang", "int", "int"],
      patching_rect: [270, 300, 100, 22],
    },
    {
      id: READY_PREP,
      maxclass: "newobj",
      text: `prepend ${READY}`,
      numinlets: 1,
      numoutlets: 1,
      outlettype: [""],
      patching_rect: [270, 326, 110, 22],
    },
  ];
}

// Hidden blob parameter that saves the slot mapping with the Set
function vstslots(): Json {
  return {
    id: "vstslots",
    maxclass: "newobj",
    text: "pattr vstslots @parameter_enable 1",
    varname: "vstslots",
    numinlets: 1,
    numoutlets: 3,
    outlettype: ["", "", "bang"],
    patching_rect: [20, 320, 230, 22],
    saved_object_attributes: { parameter_enable: 1 },
    saved_attribute_attributes: {
      valueof: {
        parameter_longname: "ppal_slots",
        parameter_shortname: "ppal_slots",
        parameter_type: 3,
        parameter_invisible: 1,
      },
    },
  };
}

function grid(n: number): { col: number; row: number } {
  return { col: (n - 1) % COLUMNS, row: Math.floor((n - 1) / COLUMNS) };
}
