// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/** A patcher box or patch cord, as the .amxd JSON spells it. */
export type Box = Record<string, unknown>;

/** The four-letter device type: `mmmm` a MIDI effect, `aaaa` an audio effect. */
export type DeviceType = "mmmm" | "aaaa";

interface GeneratedDevice {
  type: DeviceType;
  boxes: Box[];
  lines: Box[];
  /** Without this a MIDI effect gets every note on channel 1. */
  isMpe?: boolean;
}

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
    dependency_cache: [],
    latency: 0,
    is_mpe: device.isMpe === true ? 1 : 0,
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

  return amxdFile(device.type, body);
}

/** Size of the .amxd file header, in bytes. */
export const HEADER_SIZE = 32;

/**
 * Wrap a patcher in the .amxd file header.
 *
 * @param typeCode - The four-letter device type code
 * @param body - The patcher JSON, null-terminated
 * @returns The device file
 */
export function amxdFile(typeCode: string, body: Buffer): Buffer {
  const header = Buffer.alloc(HEADER_SIZE);

  header.write("ampf", 0, "latin1");
  header.writeUInt32LE(4, 4);
  header.write(typeCode, 8, "latin1");
  header.write("meta", 12, "latin1");
  header.writeUInt32LE(4, 16);
  header.write("ptch", 24, "latin1");
  header.writeUInt32LE(body.length, 28);

  return Buffer.concat([header, body]);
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
 * @param width - Its width there; text past it wraps out of sight
 * @returns A comment shown in presentation mode
 */
export function deviceLabel(text: string, width = 160): Box {
  return {
    id: "label",
    maxclass: "comment",
    text,
    numinlets: 1,
    numoutlets: 0,
    patching_rect: [20, 240, 200, 20],
    presentation: 1,
    presentation_rect: [8, 8, width, 20],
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
