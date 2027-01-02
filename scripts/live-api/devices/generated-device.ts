// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  AMXD_META_FROZEN,
  AMXD_META_GENERATED,
  buildAmxd,
} from "../../build-and-release/helpers/release-package/device-freeze/amxd-container.ts";
import {
  buildFrozenBody,
  FLAG_MAIN_PATCHER,
  frozenFileType,
} from "../../build-and-release/helpers/release-package/device-freeze/frozen-body.ts";

/** A patcher box or patch cord, as the .amxd JSON spells it. */
export type Box = Record<string, unknown>;

/** The four-letter device type: `mmmm` a MIDI effect, `aaaa` an audio effect. */
export type DeviceType = "mmmm" | "aaaa";

/** Where a box sits: left, top, width, height. */
export type Rect = [number, number, number, number];

interface GeneratedDevice {
  type: DeviceType;
  boxes: Box[];
  lines: Box[];
  /** Without this a MIDI effect gets every note on channel 1. */
  isMpe?: boolean;
  /**
   * Files the boxes use by name, such as a picture. They go inside the .amxd,
   * as Max's Freeze button does, so the device still installs as one file.
   */
  frozen?: {
    /** The device's own file name. */
    fileName: string;
    files: { name: string; data: Buffer }[];
  };
}

/**
 * The date written into every device, in seconds since 1904. Fixed, so the same
 * source always builds the same bytes: an install compares them.
 */
export const DEVICE_DATE = 3_590_052_786;

/**
 * Build an .amxd whose whole patch comes from code, so there is nothing to
 * edit in Max.
 *
 * @param device - The device's type, boxes and cords
 * @returns The device file
 */
export function buildGeneratedDevice(device: GeneratedDevice): Buffer {
  const patcher = {
    fileversion: 1,
    appversion: MAX_VERSION,
    classnamespace: "box",
    rect: [100, 100, 800, 400],
    openrect: [0, 0, 0, 169],
    openinpresentation: 1,
    default_fontsize: 10,
    default_fontname: "Arial Bold",
    gridsize: [8, 8],
    boxes: device.boxes.map((box) => ({ box })),
    lines: device.lines,
    // An empty list beside embedded files would say there are none. Max's own
    // frozen devices list them here or leave it out.
    ...(device.frozen == null ? { dependency_cache: [] } : {}),
    latency: 0,
    is_mpe: device.isMpe === true ? 1 : 0,
    minimum_live_version: "12.2",
    minimum_max_version: "9",
    // Live crashes on a project block with fields missing.
    project: {
      version: 1,
      creationdate: DEVICE_DATE,
      modificationdate: DEVICE_DATE,
      viewrect: [0, 0, 300, 500],
      autoorganize: 1,
      hideprojectwindow: 1,
      showdependencies: 1,
      autolocalize: 0,
      contents: { patchers: {} },
      layout: {},
      searchpath: {},
      detailsvisible: 0,
      amxdtype: Buffer.from(device.type, "latin1").readUInt32BE(0),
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

  if (device.frozen == null) {
    return buildAmxd(AMXD_META_GENERATED, body, device.type);
  }

  const { fileName, files } = device.frozen;
  const entries = [{ name: fileName, data: body }, ...files].map(
    ({ name, data }, i) => ({
      name,
      type: frozenFileType(name),
      data,
      flag: i === 0 ? FLAG_MAIN_PATCHER : 0,
      mdat: DEVICE_DATE,
    }),
  );

  return buildAmxd(AMXD_META_FROZEN, buildFrozenBody(entries), device.type);
}

/** The Max version a generated patcher claims to be saved from. */
export const MAX_VERSION = {
  major: 9,
  minor: 1,
  revision: 5,
  architecture: "x64",
  modernui: 1,
};

/**
 * @param id - The box id cords refer to
 * @param text - The object and its arguments
 * @param numinlets - Inlet count
 * @param numoutlets - Outlet count
 * @param position - Where it sits in the patcher
 * @param outlettype - Outlet types, when any carry signal or a bang
 * @returns An object box
 */
export function newObject(
  id: string,
  text: string,
  numinlets: number,
  numoutlets: number,
  position: [number, number],
  outlettype: string[] = Array.from({ length: numoutlets }, () => ""),
): Box {
  const [x, y] = position;

  return {
    id,
    maxclass: "newobj",
    text,
    numinlets,
    numoutlets,
    outlettype,
    patching_rect: [x, y, 200, 22],
  };
}

/**
 * @param id - The box id
 * @param code - The JavaScript the box runs
 * @param position - Where it sits in the patcher
 * @returns A v8.codebox with one inlet and one outlet
 */
export function v8CodeBox(
  id: string,
  code: string,
  position: [number, number],
): Box {
  const [x, y] = position;

  return {
    id,
    maxclass: "v8.codebox",
    code,
    filename: "none",
    fontface: 0,
    fontname: "<Monospaced>",
    fontsize: 11,
    numinlets: 1,
    numoutlets: 1,
    outlettype: [""],
    patching_rect: [x, y, 400, 80],
    saved_object_attributes: { parameter_enable: 0 },
  };
}

/**
 * @param text - The device's name as shown on its face
 * @returns A comment shown in presentation mode
 */
export function deviceLabel(text: string): Box {
  return {
    id: "label",
    maxclass: "comment",
    text,
    numinlets: 1,
    numoutlets: 0,
    patching_rect: [20, 240, 200, 20],
    presentation: 1,
    presentation_rect: [8, 8, 160, 20],
  };
}

/**
 * The device's name in large left-aligned type, in the main device's font.
 *
 * @param lines - The name, one entry per line
 * @param presentation - Where it sits on the device face
 * @returns A comment shown in presentation mode
 */
export function deviceTitle(lines: string[], presentation: Rect): Box {
  return {
    id: "title",
    maxclass: "comment",
    text: lines.join("\n"),
    linecount: lines.length,
    fontface: 1,
    fontname: "Ableton Sans Bold",
    fontsize: 12,
    textjustification: 0,
    numinlets: 1,
    numoutlets: 0,
    patching_rect: [20, 240, presentation[2], presentation[3]],
    presentation: 1,
    presentation_linecount: lines.length,
    presentation_rect: presentation,
  };
}

/**
 * @param id - The box id
 * @param pic - The picture's file name; list the file in the device's `frozen`
 * @param position - Where it sits in the patcher
 * @param presentation - Where it sits on the device face
 * @returns An fpic box
 */
export function picture(
  id: string,
  pic: string,
  position: [number, number],
  presentation: Rect,
): Box {
  return {
    id,
    maxclass: "fpic",
    pic,
    autofit: 1,
    forceaspect: 1,
    numinlets: 1,
    numoutlets: 1,
    outlettype: ["jit_matrix"],
    patching_rect: [...position, presentation[2], presentation[3]],
    presentation: 1,
    presentation_rect: presentation,
  };
}

/**
 * A button on the device face. It is not a Live parameter, so a click adds no
 * undo step and nothing is saved with the Set.
 *
 * @param id - The box id
 * @param text - The words on it
 * @param annotation - What Live's Info View says about it
 * @param position - Where it sits in the patcher
 * @param presentation - Where it sits on the device face
 * @returns A textbutton box; its first outlet bangs on a click
 */
export function textButton(
  id: string,
  text: string,
  annotation: string,
  position: [number, number],
  presentation: Rect,
): Box {
  return {
    id,
    maxclass: "textbutton",
    text,
    annotation,
    parameter_enable: 0,
    numinlets: 1,
    numoutlets: 3,
    outlettype: ["", "", "int"],
    patching_rect: [...position, presentation[2], presentation[3]],
    presentation: 1,
    presentation_rect: presentation,
  };
}

/**
 * @param id - The box id
 * @param url - The page to open
 * @param position - Where it sits in the patcher
 * @returns A message box that opens the page in the web browser when banged
 */
export function launchBrowserMessage(
  id: string,
  url: string,
  position: [number, number],
): Box {
  return {
    id,
    maxclass: "message",
    text: `;\rmax launchbrowser ${url}`,
    linecount: 2,
    numinlets: 2,
    numoutlets: 1,
    outlettype: [""],
    patching_rect: [...position, 335, 35],
  };
}

/**
 * A saved on/off Live parameter, shown on the device face. A script reads it
 * by the box's varname, e.g. `patcher.getnamed(varname).getvalueof()`.
 *
 * @param varname - The box's id and varname
 * @param name - The parameter's name in Live
 * @param initial - Its value on a new device
 * @param position - Where it sits in the patcher
 * @param presentation - Where it sits on the device face
 * @returns A live.toggle box
 */
export function parameterToggle(
  varname: string,
  name: string,
  initial: boolean,
  position: [number, number],
  presentation: [number, number],
): Box {
  const [x, y] = position;
  const [px, py] = presentation;

  return {
    id: varname,
    maxclass: "live.toggle",
    varname,
    numinlets: 1,
    numoutlets: 1,
    outlettype: [""],
    parameter_enable: 1,
    patching_rect: [x, y, 15, 15],
    presentation: 1,
    presentation_rect: [px, py, 15, 15],
    saved_attribute_attributes: {
      valueof: {
        parameter_longname: name,
        parameter_shortname: name,
        parameter_type: 2,
        parameter_mmax: 1,
        parameter_enum: ["off", "on"],
        // Without an initial value, inserting the device adds an undo step.
        parameter_initial_enable: 1,
        parameter_initial: [initial ? 1 : 0],
      },
    },
  };
}

/**
 * @param id - The box id
 * @param text - The words
 * @param position - Where it sits in the patcher
 * @param presentation - Where it sits on the device face
 * @returns A comment shown in presentation mode
 */
export function presentationLabel(
  id: string,
  text: string,
  position: [number, number],
  presentation: [number, number],
): Box {
  const [x, y] = position;
  const [px, py] = presentation;

  return {
    id,
    maxclass: "comment",
    text,
    numinlets: 1,
    numoutlets: 0,
    patching_rect: [x, y, 80, 20],
    presentation: 1,
    presentation_rect: [px, py, 70, 20],
  };
}

/**
 * @param from - Source box id
 * @param to - Destination box id
 * @param outlet - Source outlet
 * @param inlet - Destination inlet
 * @returns A patch cord
 */
export function patchCord(
  from: string,
  to: string,
  outlet = 0,
  inlet = 0,
): Box {
  return { patchline: { source: [from, outlet], destination: [to, inlet] } };
}
